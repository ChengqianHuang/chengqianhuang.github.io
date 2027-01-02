// 叫分模型标定：从自弈模拟里统计「手牌特征 → 当庄胜率 / 当农民胜率」，拟合逻辑回归权重。
//
// 去偏做法：每局随机指定地主（不按牌力），随机给底分（1/2/3），其余座位为农民，全部用新 AI 出牌打完整局。
// 这样地主样本覆盖强弱所有手牌（避免「只有强牌才当庄」的选择偏差）。
// 地主模型标签 = 地主是否获胜（特征取该地主拿底牌前的 17 张）；
// 农民模型特征额外带地主底分，标签 = 农民方是否获胜。
//
// 用法：node scripts/calibrate_doudizhu_bid.mjs [--games 8000] [--seed 500000]
//       输出可写回 doudizhu-ai.mjs 的 BID_MODEL 常量 JSON。

import {
  createGame, play, pass, sortCards,
} from '../doudizhu-engine.mjs';
import { choosePlay, decomposePlan } from '../doudizhu-ai.mjs';

const args = process.argv.slice(2);
const argVal = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? Number(args[i + 1]) : def;
};
const GAMES = argVal('--games', 8000);
const SEED0 = argVal('--seed', 500000);
const JSON_OUT = (() => { const i = args.indexOf('--json'); return i >= 0 ? args[i + 1] : null; })();

// 特征顺序（权重数组与此严格对应）：
// [0]=1 截距, [1]=手数, [2]=炸弹组数, [3]=火箭, [4]=2 张数, [5]=王张数, [6]=A 张数, [7]=小单张数(<10), [8]=三张主体组数
export const LANDLORD_FEATS = ['bias', 'hands', 'bombs', 'rocket', 'twos', 'jokers', 'aces', 'smallSingles', 'trios'];
export const FARMER_FEATS = [...LANDLORD_FEATS, 'lordBase'];

function handFeatures(hand) {
  const plan = decomposePlan(hand);
  let bombs = 0, rocket = 0, trios = 0, smallSingles = 0;
  let twos = 0, jokers = 0, aces = 0;
  for (const id of hand) {
    const r = id >= 52 ? (id === 53 ? 17 : 16) : 3 + (id % 13);
    if (r === 15) twos++;
    if (r >= 16) jokers++;
    if (r === 14) aces++;
  }
  for (const u of plan.units) {
    if (u.combo.type === 'bomb') bombs++;
    if (u.combo.type === 'rocket') rocket++;
    if (u.combo.type.startsWith('trio')) trios++;
    if (u.combo.type === 'single' && u.combo.main < 10) smallSingles++;
  }
  return [1, plan.handCount, bombs, rocket, twos, jokers, aces, smallSingles, trios];
}

// 简单确定性 LCG 用于随机指定地主和底分（与 game.rand 独立）
function makeLcg(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const rand = makeLcg(SEED0 ^ 0x9e3779b9);

const landlordRows = [], landlordY = [];
const farmerRows = [], farmerY = [];
let multSum = 0, completed = 0;

function runOne(seed, lordSeat, base) {
  const g = createGame(seed);
  // 手动指定地主（不走叫分）：从 bidding 直接构造 play 阶段，手牌仍是拿底牌前的状态需先记录
  const handsBefore = g.hands.map(h => [...h]);
  g.landlord = lordSeat;
  g.base = base;
  g.hands[lordSeat] = sortCards([...g.hands[lordSeat], ...g.bottom]);
  g.phase = 'play';
  g.turn = lordSeat;
  let guard = 0;
  while (g.phase !== 'over') {
    if (++guard > 10000) throw new Error('对局超步数');
    const move = choosePlay(g, g.turn);
    if (move) play(g, g.turn, move.cards); else pass(g, g.turn);
  }
  return { landlordWon: g.lastOutcome.landlordWon, mult: g.lastOutcome.mult, handsBefore };
}

for (let i = 0; i < GAMES; i++) {
  const lordSeat = Math.floor(rand() * 3);
  const base = 1 + Math.floor(rand() * 3);
  const r = runOne(SEED0 + i, lordSeat, base);
  landlordRows.push(handFeatures(r.handsBefore[lordSeat]));
  landlordY.push(r.landlordWon ? 1 : 0);
  for (let s = 0; s < 3; s++) {
    if (s === lordSeat) continue;
    farmerRows.push([...handFeatures(r.handsBefore[s]), base]);
    farmerY.push(r.landlordWon ? 0 : 1);
  }
  multSum += r.mult;
  completed++;
}

function trainLogistic(rows, ys, l2 = 1e-4, epochs = 400, lr = 0.5) {
  const n = rows.length, d = rows[0].length;
  const mean = new Array(d).fill(0), std = new Array(d).fill(0);
  for (const r of rows) for (let j = 1; j < d; j++) mean[j] += r[j] / n;
  for (const r of rows) for (let j = 1; j < d; j++) std[j] += (r[j] - mean[j]) ** 2 / n;
  for (let j = 1; j < d; j++) std[j] = Math.sqrt(std[j]) || 1;
  const X = rows.map(r => r.map((v, j) => j === 0 ? 1 : (v - mean[j]) / std[j]));
  const w = new Array(d).fill(0);
  for (let ep = 0; ep < epochs; ep++) {
    const grad = new Array(d).fill(0);
    for (let i = 0; i < n; i++) {
      let z = 0;
      for (let j = 0; j < d; j++) z += w[j] * X[i][j];
      const p = 1 / (1 + Math.exp(-z));
      const err = p - ys[i];
      for (let j = 0; j < d; j++) grad[j] += err * X[i][j];
    }
    for (let j = 0; j < d; j++) {
      w[j] -= lr * (grad[j] / n + (j === 0 ? 0 : l2 * w[j]));
    }
  }
  const score = (r) => {
    let z = 0;
    for (let j = 0; j < d; j++) {
      const x = j === 0 ? 1 : (r[j] - mean[j]) / std[j];
      z += w[j] * x;
    }
    return 1 / (1 + Math.exp(-z));
  };
  let brier = 0;
  for (let i = 0; i < n; i++) brier += (score(rows[i]) - ys[i]) ** 2;
  return { w: w.map(x => Number(x.toFixed(5))), mean: mean.map(x => Number(x.toFixed(4))), std: std.map(x => Number(x.toFixed(4))), brier: Number((brier / n).toFixed(4)) };
}

const mL = trainLogistic(landlordRows, landlordY);
const mF = trainLogistic(farmerRows, farmerY);
const model = {
  landlord: { w: mL.w, mean: mL.mean, std: mL.std, brier: mL.brier },
  farmer: { w: mF.w, mean: mF.mean, std: mF.std, brier: mF.brier },
  multRatio: Number((multSum / completed).toFixed(4)),
  games: completed,
};

console.log(`训练 ${completed} 局，地主样本 ${landlordRows.length}、农民样本 ${farmerRows.length}`);
console.log('地主模型 Brier =', mL.brier, '农民模型 Brier =', mF.brier, '平均结算倍数 multRatio =', model.multRatio);
console.log('地主权重:', JSON.stringify(mL.w));
console.log('农民权重:', JSON.stringify(mF.w));
if (JSON_OUT) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(JSON_OUT, JSON.stringify(model, null, 2));
  console.log('模型 JSON 已写入', JSON_OUT);
} else {
  console.log('\nBID_MODEL JSON:');
  console.log(JSON.stringify(model, null, 2));
}
