// 叫分策略基准：单独检验「叫分」带来的净得分收益，与胜率分开看。
//
// 同一批种子：基线组三家全用引擎基线叫分（autoBid）；实验组把座位 p 的叫分换成待测策略
// （legacyThresholdBid 阈值版 或 chooseBid 模型期望得分版），另外两家保持基线叫分。
// 三家的出牌统一使用新 AI（choosePlay），这样得分差异只来自叫分。
// 对每个座位 p ∈ {0,1,2} 分别轮换，报告该座位平均每局净得分差与配对标准误（零均值差约为随机误差）。
//
// 用法：node scripts/bench_doudizhu_bid.mjs [每座位局数=500] [起始种子=1] [调参 JSON，可选]

import {
  createGame, play, pass, bid, autoBid,
} from '../doudizhu-engine.mjs';
import {
  choosePlay, chooseBid, legacyThresholdBid,
} from '../doudizhu-ai.mjs';

const N = Number(process.argv[2] || 500);
const START = Number(process.argv[3] || 1);

const BIDDERS = {
  base: (g, s) => autoBid(g, s),
  legacy: (g, s) => legacyThresholdBid(g, s),
  model: (g, s) => chooseBid(g, s),
};

function run(seed, bidderAt) {
  const g = createGame(seed);
  while (g.phase === 'bid') {
    const s = g.bidder;
    bid(g, s, BIDDERS[bidderAt[s]](g, s));
  }
  while (g.phase !== 'over') {
    const move = choosePlay(g, g.turn);
    if (move) play(g, g.turn, move.cards); else pass(g, g.turn);
  }
  return g.lastOutcome.deltas;
}

function mean(xs) { return xs.reduce((a, b) => a + b, 0) / xs.length; }
function se(xs) {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, xs.length - 1) / xs.length);
}

const baseScore = { 0: [], 1: [], 2: [] };
const diffs = { legacy: { 0: [], 1: [], 2: [] }, model: { 0: [], 1: [], 2: [] } };
const head2head = { 0: [], 1: [], 2: [] };

for (let seed = START; seed < START + N; seed++) {
  const b = run(seed, ['base', 'base', 'base']);
  for (let p = 0; p < 3; p++) {
    baseScore[p].push(b[p]);
    for (const T of ['legacy', 'model']) {
      const bidderAt = ['base', 'base', 'base'];
      bidderAt[p] = T;
      const s = run(seed, bidderAt)[p];
      diffs[T][p].push(s - b[p]);
      if (T === 'model') head2head[p].push(s);
    }
    const l = (() => { const bidderAt = ['base', 'base', 'base']; bidderAt[p] = 'legacy'; return run(seed, bidderAt)[p]; })();
    head2head[p][head2head[p].length - 1] -= l; // model - legacy 配对差
  }
}

console.log(`叫分策略基准（种子 ${START}..${START + N - 1}，每座位 ${N} 局，出牌统一新 AI，对手基线叫分）：`);
for (let p = 0; p < 3; p++) {
  const l = diffs.legacy[p], m = diffs.model[p];
  console.log(`座位 ${p}（基线均分 ${mean(baseScore[p]).toFixed(2)}）  阈值版 Δ ${mean(l).toFixed(3)} ±${se(l).toFixed(3)}   模型版 Δ ${mean(m).toFixed(3)} ±${se(m).toFixed(3)}`);
}
const allL = [0, 1, 2].flatMap(p => diffs.legacy[p]);
const allM = [0, 1, 2].flatMap(p => diffs.model[p]);
const allH = [0, 1, 2].flatMap(p => head2head[p]);
console.log('三座位合并：');
console.log(`  阈值版相对基线 Δ 平均净得分 = ${mean(allL).toFixed(3)} 分/局 (SE ${se(allL).toFixed(3)})`);
console.log(`  模型版相对基线 Δ 平均净得分 = ${mean(allM).toFixed(3)} 分/局 (SE ${se(allM).toFixed(3)})`);
console.log(`  模型版相对阈值版 配对 Δ     = ${mean(allH).toFixed(3)} 分/局 (SE ${se(allH).toFixed(3)})`);

// 整套 AI 对基线：一家用完整方案（叫分 + 出牌），两家全基线，衡量真实单方面的净收益
import { choosePlay as newPlay } from '../doudizhu-ai.mjs';
import { autoPlay as basePlay } from '../doudizhu-engine.mjs';

function runPackage(seed, seat, useModelBid) {
  const g = createGame(seed);
  while (g.phase === 'bid') {
    const s = g.bidder;
    const v = s === seat
      ? (useModelBid ? chooseBid(g, s) : legacyThresholdBid(g, s))
      : autoBid(g, s);
    bid(g, s, v);
  }
  while (g.phase !== 'over') {
    const s = g.turn;
    const m = s === seat ? newPlay(g, s) : basePlay(g, s);
    if (m) play(g, s, m.cards); else pass(g, s);
  }
  return g.lastOutcome.deltas[seat];
}

const pkgLegacy = [], pkgModel = [];
for (let seed = START; seed < START + N; seed++) {
  for (let p = 0; p < 3; p++) {
    pkgLegacy.push(runPackage(seed, p, false));
    pkgModel.push(runPackage(seed, p, true));
  }
}
const diffPkg = pkgModel.map((v, i) => v - pkgLegacy[i]);
console.log(`整套新 AI 对两个基线（每座位 ${N} 局，三座位轮换）：`);
console.log(`  阈值叫分 + 新出牌：平均净得分 = ${mean(pkgLegacy).toFixed(3)} 分/局`);
console.log(`  模型叫分 + 新出牌：平均净得分 = ${mean(pkgModel).toFixed(3)} 分/局`);
console.log(`  模型叫分带来的增量：${mean(diffPkg) >= 0 ? '+' : ''}${mean(diffPkg).toFixed(3)} 分/局 (SE ${se(diffPkg).toFixed(3)})`);
