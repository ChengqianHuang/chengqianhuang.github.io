// 斗地主 AI 基准：比较新 AI（doudizhu-ai.mjs）与引擎基线 AI（doudizhu-engine.mjs）。
//
// 做法：同一批种子、同一套叫分结果（地主身份一致），只改变出牌决策归属：
//   base          三方全用基线
//   new-landlord  地主用新 AI、两农民用基线   → 看地主胜率是否高于 base 的地主胜率
//   new-farmers   地主用基线、两农民用新 AI   → 看农民胜率是否高于 base 的农民胜率
// 四者使用完全相同的种子序列（配置内发牌相同、地主身份一致），结果可直接配对比较。
//
// 用法：node scripts/bench_doudizhu.mjs [种子数=200] [起始种子=1]

import {
  createGame, play, pass, bid, autoBid, autoPlay,
} from '../doudizhu-engine.mjs';
import { choosePlay, chooseBid } from '../doudizhu-ai.mjs';

const N = Number(process.argv[2] || 200);
const START = Number(process.argv[3] || 1);

function runGame(seed, mode) {
  const g = createGame(seed);
  // 叫分统一由基线完成，保证同种子下四种配置的 地主/底牌 完全一致
  while (g.phase === 'bid') {
    bid(g, g.bidder, autoBid(g, g.bidder));
  }
  const landlord = g.landlord;
  let guard = 0;
  let plays = 0;
  while (g.phase !== 'over') {
    if (++guard > 20000) throw new Error(`种子 ${seed} (${mode}) 对局超步数`);
    const seat = g.turn;
    const useNew =
      mode === 'new-all' ? true :
      mode === 'new-landlord' ? seat === landlord :
      mode === 'new-farmers' ? seat !== landlord : false;
    const move = useNew ? choosePlay(g, seat) : autoPlay(g, seat);
    if (move) { play(g, seat, move.cards); plays++; } else pass(g, seat);
  }
  return { landlordWon: g.lastOutcome.landlordWon, plays, landlord };
}

const modes = ['base', 'new-landlord', 'new-farmers', 'new-all'];
const stats = {};
for (const m of modes) stats[m] = { rounds: 0, landlordWins: 0, plays: 0, seconds: 0 };

// 新 AI 的叫分也测一轮（叫分也换新 AI）
function runSelfNew(seed) {
  const g = createGame(seed);
  while (g.phase === 'bid') bid(g, g.bidder, chooseBid(g, g.bidder));
  while (g.phase !== 'over') {
    const move = choosePlay(g, g.turn);
    if (move) play(g, g.turn, move.cards); else pass(g, g.turn);
  }
  return g.lastOutcome.landlordWon;
}
let selfNewLordWins = 0, selfNewT0 = performance.now();

for (let seed = START; seed < START + N; seed++) {
  const lordIds = {};
  for (const mode of modes) {
    const t0 = performance.now();
    const r = runGame(seed, mode);
    const dt = performance.now() - t0;
    const s = stats[mode];
    s.rounds++;
    if (r.landlordWon) s.landlordWins++;
    s.plays += r.plays;
    s.seconds += dt;
    lordIds[mode] = r.landlord;
  }
  // 校验各配置地主身份一致（同叫分结果）
  if (!Object.values(lordIds).every(x => x === lordIds.base)) throw new Error('地主身份不一致');
  if (runSelfNew(seed)) selfNewLordWins++;
}
const selfNewSeconds = (performance.now() - selfNewT0) / 1000;

const baseLordRate = stats.base.landlordWins / stats.base.rounds;
console.log(`斗地主 AI 基准（种子 ${START}..${START + N - 1} 共 ${N} 局，同种子配对，叫分一致）：`);
console.log('');
console.log('配置             地主胜率   农民胜率   平均手数   累计耗时');
for (const m of modes) {
  const s = stats[m];
  const lr = (s.landlordWins / s.rounds * 100).toFixed(1) + '%';
  const fr = ((1 - s.landlordWins / s.rounds) * 100).toFixed(1) + '%';
  console.log(`${m.padEnd(15)}  ${lr.padStart(7)}   ${fr.padStart(7)}   ${(s.plays / s.rounds).toFixed(1).padStart(6)}    ${(s.seconds / 1000).toFixed(2)}s`);
}
console.log(`${'new-self(含叫分)'.padEnd(14)}  ${(selfNewLordWins / N * 100).toFixed(1).padStart(7)}%   ${((1 - selfNewLordWins / N) * 100).toFixed(1).padStart(7)}%   ${'-'.padStart(6)}    ${selfNewSeconds.toFixed(2)}s`);
console.log('');
const nl = stats['new-landlord'].landlordWins / stats['new-landlord'].rounds - baseLordRate;
const nf = (1 - stats['new-farmers'].landlordWins / stats['new-farmers'].rounds) - (1 - baseLordRate);
console.log(`新 AI 当地主：胜率变化 ${(nl >= 0 ? '+' : '') + (nl * 100).toFixed(1)} 个百分点`);
console.log(`新 AI 当农民：胜率变化 ${(nf >= 0 ? '+' : '') + (nf * 100).toFixed(1)} 个百分点`);
