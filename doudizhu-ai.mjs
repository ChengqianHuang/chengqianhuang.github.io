// 斗地主 AI / Doudizhu AI — 纯决策模块。无 DOM、不碰随机数，给定局面输出确定动作。
//
// 相比引擎里的基线 AI 多了四件事：
// 1. 手牌分解规划（decomposePlan）：先把炸弹/火箭整块留出来，再在有界搜索里挑顺子 / 连对 / 飞机 / 三张，
//    剩下的牌按翅膀、对子、单张归并，目标是「手数少 + 散的小单张少」。整局决策围绕这份计划走。
// 2. 跟牌看「结构代价」：拆散一个计划内组合、跨组合凑牌都要付出代价，所以能用计划里现成的整手压就不拆牌。
// 3. 时机判断：对手快跑完时宁肯顶大牌、该炸就炸；对手还早、自己跟牌代价大时留住实力。
// 4. 农民配合：不压队友；队友牌少时给小牌送他顺牌；坐在地主上家且地主手牌不多时顶高牌拦他。
//
// 决策不读取或推进 game.rand，同一局面任何调用顺序结果一致。

import {
  classify, rankOf, sortCards, RANK_TWO, RANK_JOKER_B, RANK_MAX_STRAIGHT,
  play, pass, bid, handStrength, candidates,
} from './doudizhu-engine.mjs';

// 叫分胜率模型权重（scripts/calibrate_doudizhu_bid.mjs 在 8000 局随机指定地主模拟上标定，特征顺序见 FEATURE_KEYS）
const BID_MODEL = {"landlord":{"w":[0.0905,-0.24389,0.20806,-0.10921,0.28469,0.58828,0.09731,-0.05605,-0.02851],"mean":[0,8.24,0.096,0.0978,1.2831,0.636,1.2447,1.8424,0.5185],"std":[0,1.6603,0.2988,0.297,0.8903,0.6535,0.8962,1.1124,0.7008],"brier":0.2309},"farmer":{"w":[-0.07991,-0.30445,0.24035,0.04223,0.20234,0.32225,0.08473,-0.1245,0.011,-0.06172],"mean":[0,8.2285,0.0986,0.0951,1.2489,0.6244,1.2665,1.8493,0.5199,1.993],"std":[0,1.646,0.3043,0.2934,0.9014,0.6517,0.9036,1.1095,0.7042,0.8136],"brier":0.2351},"multRatio":1.6936,"games":8000};
const BID_FEATS = ['bias','hands','bombs','rocket','twos','jokers','aces','smallSingles','trios'];

const RANK_MIN = 3;
const RANK_MAX = 17;

// ---------------- 手牌分解规划 ----------------

const planCache = new Map();
const PLAN_CACHE_MAX = 5000;
const coreCache = new Map();
const CORE_CACHE_MAX = 8000;

function costOfCore(list) {
  let cost = list.length * 10;
  for (const d of list) {
    if (d.type === 'single') cost += d.main < RANK_TWO ? 4.5 : 1.5;
  }
  return cost;
}

// 剩余点数贪心收尾：三张 → 对子 → 单张
function greedyTail(counts) {
  const out = [];
  for (let r = RANK_MIN; r <= RANK_MAX; r++) {
    while (counts[r] >= 3) {
      out.push({ type: 'trio', main: r, len: 1, ranks: [r, r, r] });
      counts[r] -= 3;
    }
  }
  for (let r = RANK_MIN; r <= RANK_MAX; r++) {
    if (counts[r] === 2) { out.push({ type: 'pair', main: r, len: 1, ranks: [r, r] }); counts[r] = 0; }
  }
  for (let r = RANK_MIN; r <= RANK_MAX; r++) {
    if (counts[r] === 1) { out.push({ type: 'single', main: r, len: 1, ranks: [r] }); counts[r] = 0; }
  }
  return out;
}

function buildStructures(counts) {
  const list = [];
  // 顺子
  for (let lo = 3; lo <= RANK_MAX_STRAIGHT; lo++) {
    if (!counts[lo]) continue;
    const ranks = [];
    for (let r = lo; r <= RANK_MAX_STRAIGHT && counts[r]; r++) {
      ranks.push(r);
      if (ranks.length >= 5) list.push({ type: 'straight', main: lo, len: ranks.length, ranks: [...ranks] });
    }
  }
  // 连对
  for (let lo = 3; lo <= RANK_MAX_STRAIGHT; lo++) {
    if (counts[lo] < 2) continue;
    const ranks = [];
    for (let r = lo; r <= RANK_MAX_STRAIGHT && counts[r] >= 2; r++) {
      ranks.push(r, r);
      if (ranks.length >= 6) list.push({ type: 'pair_straight', main: lo, len: ranks.length / 2, ranks: [...ranks] });
    }
  }
  // 飞机主体（不带翅膀）
  for (let lo = 3; lo <= RANK_MAX_STRAIGHT - 1; lo++) {
    if (counts[lo] < 3) continue;
    const ranks = [];
    for (let r = lo; r <= RANK_MAX_STRAIGHT && counts[r] >= 3; r++) {
      ranks.push(r, r, r);
      if (ranks.length >= 6) list.push({ type: 'plane', main: lo, len: ranks.length / 3, ranks: [...ranks] });
    }
  }
  // 三张
  for (let r = RANK_MIN; r <= RANK_MAX; r++) {
    if (counts[r] >= 3) list.push({ type: 'trio', main: r, len: 1, ranks: [r, r, r] });
  }
  list.sort((a, b) => b.ranks.length - a.ranks.length || a.main - b.main || a.type.localeCompare(b.type));
  return list;
}

function fitsStructure(st, counts) {
  const need = new Map();
  for (const r of st.ranks) need.set(r, (need.get(r) || 0) + 1);
  for (const [r, n] of need) if (counts[r] < n) return false;
  return true;
}

function solveCore(baseCounts) {
  const sig = baseCounts.join(',');
  if (coreCache.has(sig)) return coreCache.get(sig);

  const structures = buildStructures(baseCounts);
  const LIMIT = 600;
  let nodes = 0;
  let best = greedyTail([...baseCounts]);
  let bestCost = costOfCore(best);
  const path = [];

  const dfs = counts => {
    if (nodes >= LIMIT) return;
    nodes++;
    const cand = path.concat(greedyTail([...counts]));
    const cost = costOfCore(cand);
    if (cost < bestCost) { bestCost = cost; best = cand; }
    for (let i = 0; i < structures.length; i++) {
      if (nodes >= LIMIT) return;
      const st = structures[i];
      if (!fitsStructure(st, counts)) continue;
      for (const r of st.ranks) counts[r] -= 1;
      path.push(st);
      dfs(counts);
      path.pop();
      for (const r of st.ranks) counts[r] += 1;
    }
  };
  if (structures.length) dfs([...baseCounts]);

  if (coreCache.size > CORE_CACHE_MAX) coreCache.clear();
  coreCache.set(sig, best);
  return best;
}

function groupRanksToHand(hand) {
  const groups = new Map();
  for (const id of hand) {
    const r = rankOf(id);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(id);
  }
  for (const ids of groups.values()) ids.sort((a, b) => a - b);
  return groups;
}

// 把规划结果落成具体牌面（含翅膀、炸弹），保证不重不漏
export function decomposePlan(hand) {
  const key = sortCards(hand).join(',');
  if (planCache.has(key)) return planCache.get(key);

  const groups = groupRanksToHand(hand);
  const fixed = [];
  const counts = new Array(RANK_MAX + 1).fill(0);
  for (const [r, ids] of groups) counts[r] = ids.length;

  // 双王 / 炸弹整块保留（只从待分解计数里扣掉，groups 保持原样供后面统一取牌）
  if (groups.has(16) && groups.has(17)) {
    fixed.push({ type: 'rocket', main: RANK_JOKER_B, len: 1, ranks: [16, 17] });
    counts[16]--; counts[17]--;
  }
  for (let r = RANK_MIN; r <= RANK_MAX; r++) {
    if (counts[r] === 4) {
      fixed.push({ type: 'bomb', main: r, len: 1, ranks: [r, r, r, r] });
      counts[r] -= 4;
    }
  }

  const core = solveCore(counts).map(d => ({ ...d, ranks: [...d.ranks] }));

  // 翅膀从剩下的散牌里挑最小的：先飞机后三张
  const left = [...counts];
  for (const d of core) for (const r of d.ranks) left[r]--;
  const pickSmallLeft = maxRankWing => {
    for (let r = RANK_MIN; r <= RANK_MAX; r++) {
      if (left[r] > 0 && r <= maxRankWing) { left[r]--; return r; }
    }
    return null;
  };
  for (const d of core) {
    if (d.type === 'plane') {
      const need = d.len;
      const wings = [];
      for (let i = 0; i < need; i++) {
        const w = pickSmallLeft(15);
        if (w !== null) wings.push(w);
      }
      if (wings.length === need) { d.type = 'plane_single'; d.ranks.push(...wings); }
      else if (wings.length) {
        for (const w of wings) left[w]++;
      }
    }
  }
  for (const d of core) {
    if (d.type === 'trio') {
      const w = pickSmallLeft(12);
      if (w !== null) { d.type = 'trio_single'; d.ranks.push(w); }
    }
  }

  const tail = [];
  for (let r = RANK_MIN; r <= RANK_MAX; r++) {
    while (left[r] >= 2) { tail.push({ type: 'pair', main: r, len: 1, ranks: [r, r] }); left[r] -= 2; }
    if (left[r] === 1) { tail.push({ type: 'single', main: r, len: 1, ranks: [r] }); left[r] = 0; }
  }

  // 统一按 ranks 从未使用的牌里取；取不到或 classify 不合法时该组按单张兜底，最后补齐剩余未用牌。
  // 这样「并集 == 原手牌、互不相交」由构造保证。
  const used = new Set();
  const units = [];
  const emit = ids => {
    if (!ids.length) return;
    const combo = classify(ids);
    if (combo) units.push({ cards: sortCards(ids), combo });
    else for (const id of ids) units.push({ cards: [id], combo: classify([id]) });
  };

  for (const desc of [...fixed, ...core, ...tail]) {
    const ids = [];
    for (const r of desc.ranks) {
      const arr = groups.get(r) || [];
      const id = arr.find(x => !used.has(x));
      if (id !== undefined) { ids.push(id); used.add(id); }
    }
    emit(ids);
  }
  for (const id of hand) if (!used.has(id)) emit([id]);

  const result = { units, handCount: units.length };
  if (planCache.size > PLAN_CACHE_MAX) planCache.clear();
  planCache.set(key, result);
  return result;
}

// ---------------- 局面特征 ----------------

function countByRankHand(hand) {
  const c = new Array(RANK_MAX + 1).fill(0);
  for (const id of hand) c[rankOf(id)]++;
  return c;
}

// 小单张数量（点数 < 2 的单张）
function smallSinglesOf(hand) {
  const c = countByRankHand(hand);
  let n = 0;
  for (let r = RANK_MIN; r < RANK_TWO; r++) if (c[r] === 1) n++;
  return n;
}

function playEvents(game) {
  return game.events.filter(e => e.type === 'play');
}

// 外面还剩多少四张 / 火箭可能（用于估算对手炸弹风险）
function unseenBombRisk(game, seat) {
  const seen = new Set(game.hands[seat]);
  for (const e of playEvents(game)) for (const id of e.cards) seen.add(id);
  const unseenCounts = new Array(RANK_MAX + 1).fill(0);
  for (let id = 0; id < 54; id++) if (!seen.has(id)) unseenCounts[rankOf(id)]++;
  let risk = 0;
  for (let r = RANK_MIN; r <= RANK_MAX - 2; r++) if (unseenCounts[r] >= 4) risk++;
  return risk;
}

// ---------------- 叫分 ----------------

function bidFeats(hand) {
  const plan = decomposePlan(hand);
  let bombs = 0, rocket = 0, trios = 0, smallSingles = 0, twos = 0, jokers = 0, aces = 0;
  for (const id of hand) {
    const r = rankOf(id);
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

function logisticRow(model, row) {
  let z = 0;
  for (let j = 0; j < row.length; j++) {
    const x = j === 0 ? 1 : (row[j] - model.mean[j]) / model.std[j];
    z += model.w[j] * x;
  }
  return 1 / (1 + Math.exp(-z));
}

// 旧的阈值叫分（保留作基准对照）
export function legacyThresholdBid(game, seat) {
  const hand = game.hands[seat];
  const strength = handStrength(hand);
  const plan = decomposePlan(hand);
  const score = strength + (9 - plan.handCount) * 1.4;
  let want = score >= 16 ? 3 : score >= 10 ? 2 : score >= 5.5 ? 1 : 0;
  if (want <= game.currentBid) return 0;
  return want;
}

// 超参（scripts/bench_doudizhu_bid.mjs 在训练种子上扫描、独立验证种子确认）
const BID_KNOB = { outbidU: 0.35, evDiscount: 1.5 };

// 按期望净得分叫分：不是「抢得越高越好」，而是比较每个可叫分数成交的期望收益与不叫当农民的期望收益。
export function chooseBid(game, seat) {
  const knob = BID_KNOB;
  const hand = game.hands[seat];
  const f = bidFeats(hand);
  const pL = logisticRow(BID_MODEL.landlord, f);
  const M = BID_MODEL.multRatio;
  const pF = base => logisticRow(BID_MODEL.farmer, [...f, base]);

  const remAfterMe = Math.max(0, 3 - game.bidsTaken - 1); // 我之后还没表态的人数
  // 我 pass 时：若已有人叫过分，他直接以 currentBid 成交；若没人叫过，后面可能全不叫重发
  const passProbOfOther = 0.32;
  const allPassProb = game.currentBid > 0 ? 0 : Math.pow(passProbOfOther, remAfterMe);
  const bPass = Math.min(3, Math.max(game.currentBid, 2));
  const evIfPass = (1 - allPassProb) * bPass * M * (2 * pF(bPass) - 1);

  let bestValue = evIfPass, bestBid = 0;
  for (let n = Math.max(1, game.currentBid + 1); n <= 3; n++) {
    // n=3 立即成交；n<3 时后面的人可能抢更高的分，按每个剩余人数估成交概率
    const q = n === 3 || remAfterMe === 0 ? 1 : Math.pow(1 - knob.outbidU, remAfterMe * (3 - n));
    const evAsLord = 2 * n * M * (2 * pL - 1);
    const bOutbid = Math.min(3, Math.max(game.currentBid, n + 1));
    const evIfOutbid = bOutbid * M * (2 * pF(bOutbid) - 1);
    const evN = q * evAsLord * knob.evDiscount + (1 - q) * evIfOutbid;
    if (evN > bestValue) { bestValue = evN; bestBid = n; }
  }
  return bestBid;
}

// ---------------- 出牌 ----------------

const TYPE_BIAS = {
  straight: 0, pair_straight: 0.5, plane: 1, plane_single: 2, plane_pair: 3,
  trio_pair: 5, trio_single: 8, trio: 10, pair: 7, single: 12,
  four_two_single: 14, four_two_pair: 14, bomb: 40, rocket: 40,
};

const isBombCombo = type => type === 'bomb' || type === 'rocket';

// 自由出牌
function chooseLead(game, seat) {
  const hand = game.hands[seat];
  // 一手能出完直接出完
  if (classify(hand)) return { cards: sortCards(hand) };

  const plan = decomposePlan(hand);
  const landlord = game.landlord;
  const isFarmer = seat !== landlord;
  const teammate = isFarmer ? [0, 1, 2].find(s => s !== seat && s !== landlord) : -1;

  const opponents = isFarmer ? [landlord] : [0, 1, 2].filter(s => s !== seat);
  const minOpp = Math.min(...opponents.map(s => game.hands[s].length));

  const normal = plan.units.filter(u => !isBombCombo(u.combo.type));
  if (!normal.length) {
    const bombs = plan.units.slice().sort((a, b) => a.combo.main - b.combo.main);
    return { cards: bombs[0].cards };
  }

  const bombRisk = unseenBombRisk(game, seat);
  let best = null, bestScore = Infinity;
  for (const u of normal) {
    const after = hand.filter(id => !u.cards.includes(id));
    const smallLeft = smallSinglesOf(after);
    let score = (TYPE_BIAS[u.combo.type] ?? 15) + u.combo.main * 0.35 + smallLeft * 5;

    // 对手快跑完：避免出小单张小对子放他顺牌
    if (minOpp <= 2) {
      if (u.combo.type === 'single' && u.combo.main < 14) score += 30;
      if (u.combo.type === 'pair' && u.combo.main < 13) score += 18;
    } else if (minOpp <= 4) {
      if (u.combo.type === 'single' && u.combo.main < 10) score += 12;
    }

    if (isFarmer && teammate >= 0) {
      const myLeft = game.hands[seat].length, mateLeft = game.hands[teammate].length, lordLeft = game.hands[landlord].length;
      // 送队友：队友牌不多且比地主少时，多喂小牌
      if (mateLeft <= 6 && mateLeft < lordLeft) {
        if (u.combo.type === 'single' && u.combo.main <= 11) score -= 14;
        if (u.combo.type === 'pair' && u.combo.main <= 11) score -= 8;
        if (u.combo.type === 'single' && u.combo.main >= RANK_TWO) score += 8;
      }
      // 顶牌：我在地主上家（我出完就轮到地主）且地主手牌不多时，顶高牌
      if ((seat + 1) % 3 === landlord && lordLeft <= 8 && myLeft > 1) {
        if (u.combo.type === 'single' && u.combo.main >= 13) score -= 12;
      }
    }
    // 手里大牌多（控制强）时，小单张先走代价小；由 main 权重自然体现
    if (score < bestScore) { bestScore = score; best = u; }
  }
  void bombRisk;
  return { cards: best.cards };
}

// 跟牌：在能管上的牌里选「最不打乱计划」的一手
function chooseFollow(game, seat) {
  const hand = game.hands[seat];
  const last = game.lastPlay;
  const list = candidates(game, seat);
  if (!list.length) return null;

  const landlord = game.landlord;
  const isFarmer = seat !== landlord;
  const lastIsTeammate = isFarmer && last.seat !== landlord && last.seat !== seat;

  const normal = list.filter(m => !isBombCombo(m.combo.type)).sort((a, b) => a.combo.main - b.combo.main);
  const bombs = list.filter(m => isBombCombo(m.combo.type)).sort((a, b) =>
    (isBombCombo(a.combo.type) === isBombCombo(b.combo.type) ? a.combo.main - b.combo.main : isBombCombo(a.combo.type) ? 1 : -1));

  // 一手出完优先
  const finishMove = [...normal, ...bombs].find(m => m.cards.length === hand.length);
  if (finishMove) return finishMove;

  if (lastIsTeammate) {
    // 队友出的牌原则上让着；地主只剩两张、队友的牌又压不住时，用炸弹拦
    const lordLeft = game.hands[landlord].length;
    if (lordLeft <= 2 && bombs.length && game.hands[last.seat].length > 0) {
      // 队友已经出了牌：若队友手牌也少，可能队友自己能走，别炸
      if (game.hands[last.seat].length > 2) return bombs[0];
    }
    return null;
  }

  const plan = decomposePlan(hand);
  const lastCards = game.hands[last.seat].length;
  const lordLeft = game.hands[landlord].length;
  const threat = lastCards <= 4;
  // 农民位置：我是地主下家 → 我接完还有队友兜底；我是地主上家 → 我不顶就没人拦地主
  const iAmAfterLord = isFarmer && (landlord + 1) % 3 === seat && last.seat === landlord;
  const iAmBeforeLord = isFarmer && (landlord + 2) % 3 === seat && last.seat === landlord;
  const topHigh = iAmBeforeLord;

  let bestMove = null, bestCost = Infinity, bestHigh = false, bestDelta = Infinity;
  for (const m of normal) {
    const set = new Set(m.cards);
    let whole = 0, partial = 0;
    for (const u of plan.units) {
      let hit = 0;
      for (const id of u.cards) if (set.has(id)) hit++;
      if (hit === u.cards.length) whole++;
      else if (hit > 0) partial++;
    }
    const delta = -whole + partial;   // 负值 = 消化计划内整手，正值 = 拆散了组合
    const high = m.cards.some(id => rankOf(id) >= RANK_TWO);
    const mainTerm = topHigh ? -m.combo.main * 0.9 : m.combo.main * 0.5;
    const cost = delta * 14 + mainTerm + (m.combo.type === 'single' ? 1 : 0) + (high && !topHigh ? 4 : 0);
    if (cost < bestCost) { bestCost = cost; bestMove = m; bestHigh = high; bestDelta = delta; }
  }

  const minOpp = Math.min(...(isFarmer ? [landlord] : [0, 1, 2].filter(s => s !== seat)).map(s => game.hands[s].length));

  if (bestMove) {
    let ok;
    if (threat || iAmBeforeLord) {
      ok = bestDelta <= 3;   // 该顶的时候别犹豫，拆小结构也值
    } else if (iAmAfterLord) {
      ok = bestDelta <= 0 && (!bestHigh || lastCards <= 7);
    } else {
      ok = (bestDelta <= 0 && (!bestHigh || lastCards <= 10)) || (bestDelta <= 1 && !bestHigh && lastCards <= 8);
    }
    if (ok) return bestMove;
  }

  // 该动用炸弹/火箭吗
  if (bombs.length) {
    const urgent = lastCards <= 3 || minOpp <= 2 || (lordLeft <= 4 && last.seat === landlord);
    const goodShape = bestMove === null || bestDelta > 3;
    const leaveFew = hand.length - bombs[0].cards.length <= 5;
    if (urgent || (goodShape && (lastCards <= 8 || leaveFew))) return bombs[0];
  }
  return null;
}

export function choosePlay(game, seat) {
  if (game.phase !== 'play' || seat !== game.turn) throw new Error(`轮到座位 ${game.turn} 出牌`);
  if (!game.lastPlay) return chooseLead(game, seat);
  return chooseFollow(game, seat);
}

// ---------------- 动作封装 ----------------

export function chooseBidAction(game) {
  bid(game, game.bidder, chooseBid(game, game.bidder));
}

export function choosePlayAction(game) {
  const move = choosePlay(game, game.turn);
  if (move) play(game, game.turn, move.cards);
  else pass(game, game.turn);
}

export function aiAutoplayRound(game) {
  let guard = 0;
  while (game.phase !== 'over') {
    if (++guard > 10000) throw new Error('AI 对局超过 10000 步未结束');
    if (game.phase === 'bid') chooseBidAction(game);
    else choosePlayAction(game);
  }
  return game;
}
