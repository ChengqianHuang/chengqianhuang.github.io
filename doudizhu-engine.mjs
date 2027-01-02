// 斗地主 / Doudizhu — pure rules. No DOM, no canvas, deterministic per seed.
//
// 三人一副牌（54 张），每人 17 张，留 3 张底牌。叫分定地主（1/2/3 分，全不叫重发），
// 地主拿底牌共 20 张先出。两家农民合作，先出完手牌的一方获胜。
// 每个炸弹 / 火箭让本局倍数翻倍；春天（农民一张没出）与反春（地主只出过一手）再翻倍。
// 积分：农民 ±底分×倍数，地主 ±2×底分×倍数，多局累计。
//
// 牌的表示：id 0..51 为 3..2 四花色（suit = id/13，rank = 3 + id%13），
// 52 小王（rank 16），53 大王（rank 17）。顺子、连对、飞机只允许 3..A（rank ≤ 14）连排。

export const HAND_SIZE = 17;
export const BOTTOM_SIZE = 3;
export const SEATS = 3;
export const RANK_TWO = 15;
export const RANK_JOKER_S = 16;
export const RANK_JOKER_B = 17;
export const RANK_MAX_STRAIGHT = 14; // 顺子类最大到 A
export const DECK_SIZE = 54;

export const SUIT_LABEL = ['♠', '♥', '♣', '♦'];
export const RANK_LABEL = {
  3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '王', 17: 'JOKER',
};

export function rankOf(id) {
  if (id === 52) return RANK_JOKER_S;
  if (id === 53) return RANK_JOKER_B;
  return 3 + (id % 13);
}

export function suitOf(id) {
  return id < 52 ? Math.floor(id / 13) : 4;
}

export function labelOf(id) {
  const rank = rankOf(id);
  const rankText = RANK_LABEL[rank] || String(rank);
  if (rank >= 16) return rank === 17 ? '大王' : '小王';
  return `${SUIT_LABEL[suitOf(id)]}${rankText}`;
}

export function isJoker(id) { return id >= 52; }

const mulberry = seed => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

export function shuffledDeck(rand) {
  const deck = [...Array(DECK_SIZE).keys()];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function sortCards(ids) {
  return [...ids].sort((a, b) => rankOf(b) - rankOf(a) || b - a);
}

export function createGame(seed = 1) {
  const game = {
    seed, rand: mulberry(seed),
    round: 1, dealAttempt: 1,
    phase: 'bid',              // bid | play | over
    firstBidder: 0,
    bidder: 0,                 // 当前叫分座位
    bidsTaken: 0, currentBid: 0, bidWinner: -1,
    landlord: -1,
    hands: [[], [], []],       // 各座位手牌（从大到小排序）
    bottom: [],
    turn: 0,                   // 当前出牌座位
    lastPlay: null,            // {seat, cards, combo}
    passCount: 0,
    playedCounts: [0, 0, 0],   // 各座位出过几手（春天判定用）
    bombCount: 0, rocketCount: 0,
    base: 0, multiplier: 1,
    scores: [0, 0, 0],         // 累计积分
    lastOutcome: null,         // 本局结算 {winnerSeat, landlord, base, mult, spring, deltas}
    events: [],
  };
  dealRound(game);
  return game;
}

function dealRound(game) {
  const deck = shuffledDeck(game.rand);
  game.hands = [
    sortCards(deck.slice(0, HAND_SIZE)),
    sortCards(deck.slice(HAND_SIZE, HAND_SIZE * 2)),
    sortCards(deck.slice(HAND_SIZE * 2, HAND_SIZE * 3)),
  ];
  game.bottom = sortCards(deck.slice(HAND_SIZE * 3));
  game.phase = 'bid';
  game.bidder = game.firstBidder;
  game.bidsTaken = 0;
  game.currentBid = 0;
  game.bidWinner = -1;
  game.landlord = -1;
  game.turn = game.firstBidder;
  game.lastPlay = null;
  game.passCount = 0;
  game.playedCounts = [0, 0, 0];
  game.bombCount = 0;
  game.rocketCount = 0;
  game.base = 0;
  game.multiplier = 1;
  game.lastOutcome = null;
  game.events.push({
    type: game.dealAttempt > 1 ? 'redeal' : 'deal',
    round: game.round, attempt: game.dealAttempt, firstBidder: game.firstBidder,
  });
}

export function nextRound(game) {
  if (game.phase !== 'over') throw new Error('本局尚未结束');
  game.round += 1;
  game.dealAttempt = 1;
  game.firstBidder = (game.firstBidder + 1) % SEATS;
  dealRound(game);
}

// ---------------- 叫分 ----------------

// 座位叫分：0 = 不叫，1..3 = 叫分。叫 3 立即结束；否则三人都表态后定地主。
export function bid(game, seat, value) {
  if (game.phase !== 'bid') throw new Error('当前不在叫分阶段');
  if (seat !== game.bidder) throw new Error(`轮到座位 ${game.bidder} 叫分`);
  if (!Number.isInteger(value) || value < 0 || value > 3) throw new Error('叫分只能是 0..3');
  if (value > 0 && value <= game.currentBid) throw new Error(`必须叫比 ${game.currentBid} 高的分`);

  if (value > 0) { game.currentBid = value; game.bidWinner = seat; }
  game.bidsTaken += 1;
  game.events.push({ type: 'bid', seat, value, round: game.round });

  if (value === 3 || game.bidsTaken >= SEATS) {
    if (game.bidWinner < 0) {
      // 全不叫：流局重发，首叫者不变，重新洗牌
      game.dealAttempt += 1;
      dealRound(game);
      return;
    }
    assignLandlord(game);
    return;
  }
  game.bidder = (seat + 1) % SEATS;
}

function assignLandlord(game) {
  game.landlord = game.bidWinner;
  game.base = game.currentBid;
  game.hands[game.landlord] = sortCards([...game.hands[game.landlord], ...game.bottom]);
  game.turn = game.landlord;
  game.phase = 'play';
  game.lastPlay = null;
  game.passCount = 0;
  game.events.push({
    type: 'landlord', seat: game.landlord, base: game.base,
    bottom: [...game.bottom], round: game.round,
  });
}

// ---------------- 牌型 ----------------

// combo = {type, main, len, size}
// len 语义：顺子为张数，连对为对数，飞机为三张组数，四带二为 1，其余为 1。
export function classify(ids) {
  const n = ids.length;
  if (!n) return null;
  const seen = new Set();
  for (const id of ids) {
    if (!Number.isInteger(id) || id < 0 || id >= DECK_SIZE) return null;
    if (seen.has(id)) return null;
    seen.add(id);
  }
  const counts = new Map();
  for (const id of ids) {
    const rank = rankOf(id);
    counts.set(rank, (counts.get(rank) || 0) + 1);
  }
  const distinct = [...counts.keys()].sort((a, b) => a - b);

  // 火箭
  if (n === 2 && distinct.length === 2 && distinct[0] === RANK_JOKER_S && distinct[1] === RANK_JOKER_B) {
    return { type: 'rocket', main: RANK_JOKER_B, len: 1, size: n };
  }
  // 炸弹
  if (n === 4 && distinct.length === 1) {
    return { type: 'bomb', main: distinct[0], len: 1, size: n };
  }
  if (n === 1) return { type: 'single', main: distinct[0], len: 1, size: n };
  if (n === 2 && distinct.length === 1) return { type: 'pair', main: distinct[0], len: 1, size: n };
  if (n === 3 && distinct.length === 1) return { type: 'trio', main: distinct[0], len: 1, size: n };
  // 三带一 / 三带二
  if (n === 4 && distinct.length === 2 && [...counts.values()].includes(3)) {
    const main = distinct.find(r => counts.get(r) === 3);
    return { type: 'trio_single', main, len: 1, size: n };
  }
  if (n === 5 && distinct.length === 2 && [...counts.values()].includes(3)) {
    const main = distinct.find(r => counts.get(r) === 3);
    return { type: 'trio_pair', main, len: 1, size: n };
  }
  // 顺子
  if (n >= 5 && isRun(distinct, counts, 1) && distinct.at(-1) <= RANK_MAX_STRAIGHT) {
    return { type: 'straight', main: distinct[0], len: n, size: n };
  }
  // 连对
  if (n >= 6 && n % 2 === 0 && isRun(distinct, counts, 2) && distinct.at(-1) <= RANK_MAX_STRAIGHT) {
    return { type: 'pair_straight', main: distinct[0], len: n / 2, size: n };
  }
  // 飞机（不带翅膀）
  if (n >= 6 && n % 3 === 0 && isRun(distinct, counts, 3) && distinct.at(-1) <= RANK_MAX_STRAIGHT) {
    return { type: 'plane', main: distinct[0], len: n / 3, size: n };
  }
  // 飞机带对 / 飞机带单：在三张连排里找主体，剩余部分做翅膀
  if (n >= 8) {
    const combo = classifyPlane(counts, n);
    if (combo) return combo;
  }
  // 四带两对 / 四带二单
  if (n === 8 && [...counts.values()].includes(4)) {
    const main = distinct.find(r => counts.get(r) === 4);
    const rest = [...counts.entries()].filter(([r]) => r !== main);
    if (rest.length === 2 && rest.every(([, c]) => c === 2)) {
      return { type: 'four_two_pair', main, len: 1, size: n };
    }
  }
  if (n === 6 && [...counts.values()].includes(4)) {
    const main = distinct.find(r => counts.get(r) === 4);
    const rest = [...counts.entries()].filter(([r]) => r !== main);
    if (rest.length === 1 && rest[0][1] === 2) return { type: 'four_two_single', main, len: 1, size: n };
    if (rest.length === 2 && rest.every(([, c]) => c === 1)) return { type: 'four_two_single', main, len: 1, size: n };
  }
  return null;
}

// counts 里 rank 全部恰好每张 count 张，且连续
function isRun(distinct, counts, count) {
  for (const rank of distinct) {
    if (counts.get(rank) !== count) return false;
  }
  return distinct.at(-1) - distinct[0] === distinct.length - 1;
}

// 飞机带翅膀：主体为 k≥2 组连续三张（rank ≤ A），翅膀为 k 张单牌或 k 个对子。
// 优先取更长的主体；同长度时取更小的主体。翅膀里可以出现任意牌（含双王）。
function classifyPlane(counts, n) {
  const trioRanks = [...counts.entries()].filter(([, c]) => c >= 3).map(([r]) => r).sort((a, b) => a - b);
  const runs = [];
  let start = -1, prev = -1;
  for (const rank of trioRanks) {
    if (rank <= RANK_MAX_STRAIGHT && rank === prev + 1) {
      prev = rank;
    } else {
      if (start >= 0) runs.push([start, prev]);
      start = prev = rank;
    }
  }
  if (start >= 0) runs.push([start, prev]);
  const candidates = [];
  for (const [lo, hi] of runs) {
    for (let a = lo; a <= hi; a++) {
      for (let b = a + 1; b <= hi; b++) {
        candidates.push([a, b]);
      }
    }
  }
  candidates.sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]) || x[0] - y[0]);
  for (const [lo, hi] of candidates) {
    const k = hi - lo + 1;
    if (n === k * 3 + k) {
      const rest = restCounts(counts, lo, hi, 3);
      if (planeWingsOk(rest, k, 1)) return { type: 'plane_single', main: lo, len: k, size: n };
    }
    if (n === k * 3 + k * 2) {
      const rest = restCounts(counts, lo, hi, 3);
      if (planeWingsOk(rest, k, 2)) return { type: 'plane_pair', main: lo, len: k, size: n };
    }
  }
  return null;
}

// 去掉主体（rank lo..hi 各 3 张）后的牌面计数
function restCounts(counts, lo, hi, take) {
  const rest = new Map(counts);
  for (let r = lo; r <= hi; r++) {
    const left = rest.get(r) - take;
    if (left > 0) rest.set(r, left); else rest.delete(r);
  }
  return rest;
}

function planeWingsOk(rest, k, wingSize) {
  const entries = [...rest.entries()];
  if (wingSize === 1) {
    if (entries.reduce((sum, [, c]) => sum + c, 0) !== k) return false;
    // 剩余三张不能混入主体区间外的三张组（会被优先当不带翅膀飞机，此处不会到达）
    return true;
  }
  return entries.every(([, c]) => c === 2) && entries.length === k;
}

export function canBeat(combo, last) {
  if (!last) return true;
  if (combo.type === 'rocket') return true;
  if (last.type === 'rocket') return false;
  if (combo.type === 'bomb') {
    return last.type !== 'bomb' || combo.main > last.main;
  }
  if (last.type === 'bomb') return false;
  return combo.type === last.type && combo.len === last.len && combo.main > last.main;
}

// ---------------- 出牌 ----------------

function takeCards(game, seat, ids) {
  const hand = game.hands[seat];
  for (const id of ids) {
    const at = hand.indexOf(id);
    if (at < 0) throw new Error(`座位 ${seat} 没有这张牌：${labelOf(id)}`);
    hand.splice(at, 1);
  }
}

export function play(game, seat, ids) {
  if (game.phase !== 'play') throw new Error('当前不在出牌阶段');
  if (seat !== game.turn) throw new Error(`轮到座位 ${game.turn} 出牌`);
  if (!Array.isArray(ids) || ids.length === 0) throw new Error('出牌不能为空');
  const combo = classify(ids);
  if (!combo) throw new Error('不是合法牌型');
  const hand = game.hands[seat];
  if (ids.length > hand.length) throw new Error('出牌张数超过手牌');
  for (const id of ids) if (!hand.includes(id)) throw new Error(`座位 ${seat} 没有这张牌：${labelOf(id)}`);
  if (game.lastPlay && !canBeat(combo, game.lastPlay.combo)) {
    throw new Error('管不上上家的牌');
  }

  takeCards(game, seat, ids);
  game.playedCounts[seat] += 1;
  if (combo.type === 'bomb') { game.bombCount += 1; game.multiplier *= 2; }
  if (combo.type === 'rocket') { game.rocketCount += 1; game.multiplier *= 2; }
  game.lastPlay = { seat, cards: sortCards(ids), combo };
  game.passCount = 0;
  game.events.push({ type: 'play', seat, cards: sortCards(ids), combo: { ...combo }, round: game.round });

  if (game.hands[seat].length === 0) {
    finishRound(game, seat);
    return;
  }
  game.turn = (seat + 1) % SEATS;
}

export function pass(game, seat) {
  if (game.phase !== 'play') throw new Error('当前不在出牌阶段');
  if (seat !== game.turn) throw new Error(`轮到座位 ${game.turn} 行动`);
  if (!game.lastPlay) throw new Error('自由出牌不能不要');
  if (game.lastPlay.seat === seat) throw new Error('上家刚被两家不要，该你重新出牌');
  game.passCount += 1;
  game.events.push({ type: 'pass', seat, round: game.round });
  if (game.passCount >= 2) {
    // 两家都不要：回到最后出牌者自由出牌
    game.turn = game.lastPlay.seat;
    game.lastPlay = null;
    game.passCount = 0;
  } else {
    game.turn = (seat + 1) % SEATS;
  }
}

function finishRound(game, winnerSeat) {
  const landlord = game.landlord;
  const farmers = [0, 1, 2].filter(s => s !== landlord);
  const landlordWon = winnerSeat === landlord;
  let spring = false;
  if (landlordWon) {
    spring = farmers.every(s => game.playedCounts[s] === 0);
  } else {
    spring = game.playedCounts[landlord] === 1;
  }
  const mult = game.multiplier * (spring ? 2 : 1);
  const unit = game.base * mult;
  const deltas = [0, 0, 0];
  if (landlordWon) {
    deltas[landlord] = unit * 2;
    for (const s of farmers) deltas[s] = -unit;
  } else {
    deltas[landlord] = -unit * 2;
    for (const s of farmers) deltas[s] = unit;
  }
  for (let s = 0; s < SEATS; s++) game.scores[s] += deltas[s];
  game.lastOutcome = {
    winnerSeat, landlord, landlordWon, base: game.base,
    bombCount: game.bombCount, rocketCount: game.rocketCount,
    spring, mult, deltas,
    hands: game.hands.map(h => [...h]),
  };
  game.phase = 'over';
  game.events.push({
    type: 'finish', winner: winnerSeat, landlord, base: game.base, mult, spring,
    deltas: [...deltas], round: game.round,
  });
}

// ---------------- 牌型枚举（提示与电脑用）----------------

function byRankGroups(ids) {
  const groups = new Map();
  for (const id of ids) {
    const rank = rankOf(id);
    if (!groups.has(rank)) groups.set(rank, []);
    groups.get(rank).push(id);
  }
  return groups;
}

function pickWings(pool, k) {
  // 从小到大取 k 张单牌做翅膀；尽量不动 2 和王
  const cheap = pool.filter(id => rankOf(id) < RANK_TWO).sort((a, b) => rankOf(a) - rankOf(b));
  const dear = pool.filter(id => rankOf(id) >= RANK_TWO).sort((a, b) => rankOf(a) - rankOf(b));
  const rest = [...cheap, ...dear];
  return rest.length >= k ? sortCards(rest.slice(0, k)) : null;
}

// 枚举手牌能组成的花色主体（供自由出牌与跟牌使用）
function enumerateFollows(hand, last) {
  const groups = byRankGroups(hand);
  const moves = [];
  const pushMove = (body, wings, type, main, len) => {
    moves.push({ cards: sortCards([...body, ...wings]), combo: { type, main, len, size: body.length + wings.length } });
  };
  const ranks = [...groups.keys()].sort((a, b) => a - b);
  const singles = ranks.filter(r => groups.get(r).length === 1).map(r => groups.get(r)[0]);
  const pairs = ranks.filter(r => groups.get(r).length >= 2).map(r => groups.get(r)[0]);

  if (last) {
    const t = last.type;
    if (t === 'single' || t === 'pair' || t === 'trio') {
      const need = t === 'single' ? 1 : t === 'pair' ? 2 : 3;
      for (const r of ranks) {
        if (r > last.main && groups.get(r).length >= need) pushMove(groups.get(r).slice(0, need), [], t, r, 1);
      }
    } else if (t === 'trio_single' || t === 'trio_pair') {
      for (const r of ranks) {
        if (r <= last.main || groups.get(r).length < 3) continue;
        const body = groups.get(r).slice(0, 3);
        if (t === 'trio_single') {
          const wing = pickWings(hand.filter(id => !body.includes(id)), 1);
          if (wing) pushMove(body, wing, t, r, 1);
        } else {
          const wing = pickPairWing(hand.filter(id => !body.includes(id)));
          if (wing) pushMove(body, wing, t, r, 1);
        }
      }
    } else if (t === 'straight') {
      for (let lo = last.main + 1; lo + last.len - 1 <= RANK_MAX_STRAIGHT; lo++) {
        const body = [];
        let ok = true;
        for (let r = lo; r < lo + last.len; r++) {
          if (!groups.has(r)) { ok = false; break; }
          body.push(groups.get(r)[0]);
        }
        if (ok) pushMove(body, [], t, lo, last.len);
      }
    } else if (t === 'pair_straight') {
      for (let lo = last.main + 1; lo + last.len - 1 <= RANK_MAX_STRAIGHT; lo++) {
        const body = [];
        let ok = true;
        for (let r = lo; r < lo + last.len; r++) {
          if (!groups.has(r) || groups.get(r).length < 2) { ok = false; break; }
          body.push(...groups.get(r).slice(0, 2));
        }
        if (ok) pushMove(body, [], t, lo, last.len);
      }
    } else if (t === 'plane' || t === 'plane_single' || t === 'plane_pair') {
      for (let lo = last.main + 1; lo + last.len - 1 <= RANK_MAX_STRAIGHT; lo++) {
        const body = [];
        let ok = true;
        for (let r = lo; r < lo + last.len; r++) {
          if (!groups.has(r) || groups.get(r).length < 3) { ok = false; break; }
          body.push(...groups.get(r).slice(0, 3));
        }
        if (!ok) continue;
        const remain = hand.filter(id => !body.includes(id));
        if (t === 'plane') pushMove(body, [], t, lo, last.len);
        else if (t === 'plane_single') {
          const wings = pickWings(remain, last.len);
          if (wings) pushMove(body, wings, t, lo, last.len);
        } else {
          const wings = pickPairWings(remain, last.len);
          if (wings) pushMove(body, wings, t, lo, last.len);
        }
      }
    } else if (t === 'four_two_single' || t === 'four_two_pair') {
      for (const r of ranks) {
        if (r <= last.main || groups.get(r).length < 4) continue;
        const body = groups.get(r).slice(0, 4);
        const remain = hand.filter(id => !body.includes(id));
        const wings = t === 'four_two_single' ? pickWings(remain, 2) : pickPairWings(remain, 2);
        if (wings) pushMove(body, wings, t, r, 1);
      }
    }
    // 炸弹与火箭永远可作候选
    for (const r of ranks) {
      if (groups.get(r).length === 4) pushMove(groups.get(r), [], 'bomb', r, 1);
    }
    if (groups.has(RANK_JOKER_S) && groups.has(RANK_JOKER_B)) {
      pushMove([groups.get(RANK_JOKER_S)[0], groups.get(RANK_JOKER_B)[0]], [], 'rocket', RANK_JOKER_B, 1);
    }
    return moves.filter(m => canBeat(m.combo, last));
  }
  return [];
}

function pickPairWing(pool) {
  const pairs = [...byRankGroups(pool).entries()].filter(([, ids]) => ids.length >= 2).sort((a, b) => a[0] - b[0]);
  return pairs.length ? sortCards(pairs[0][1].slice(0, 2)) : null;
}

function pickPairWings(pool, k) {
  const pairs = [...byRankGroups(pool).entries()].filter(([, ids]) => ids.length >= 2).sort((a, b) => a[0] - b[0]);
  const wings = [];
  for (const [, ids] of pairs) {
    wings.push(...ids.slice(0, 2));
    if (wings.length >= k * 2) break;
  }
  return wings.length >= k * 2 ? sortCards(wings.slice(0, k * 2)) : null;
}

// 自由出牌候选：从手牌分解出发，按「先甩长牌、后出小牌」的顺序给出
export function leadCandidates(hand) {
  const groups = byRankGroups(hand);
  const ranks = [...groups.keys()].sort((a, b) => a - b);
  const moves = [];
  const push = (cards, type, main, len) => {
    const combo = { type, main, len, size: cards.length };
    if (classify(cards) && classify(cards).type === type) moves.push({ cards: sortCards(cards), combo });
  };

  // 炸弹、火箭只在没别的路时由 bot 决定；这里也列出来供提示
  for (const r of ranks) if (groups.get(r).length === 4) push(groups.get(r), 'bomb', r, 1);
  if (groups.has(RANK_JOKER_S) && groups.has(RANK_JOKER_B)) {
    push([groups.get(RANK_JOKER_S)[0], groups.get(RANK_JOKER_B)[0]], 'rocket', RANK_JOKER_B, 1);
  }

  // 顺子：每个起点、每个长度 ≥5
  for (let lo = 3; lo <= RANK_MAX_STRAIGHT; lo++) {
    let runEnd = lo;
    while (runEnd <= RANK_MAX_STRAIGHT && groups.has(runEnd)) runEnd++;
    for (let end = lo + 4; end < runEnd; end++) {
      const cards = [];
      for (let r = lo; r <= end; r++) cards.push(groups.get(r)[0]);
      push(cards, 'straight', lo, end - lo + 1);
    }
  }
  // 连对
  for (let lo = 3; lo <= RANK_MAX_STRAIGHT; lo++) {
    let runEnd = lo;
    while (runEnd <= RANK_MAX_STRAIGHT && groups.has(runEnd) && groups.get(runEnd).length >= 2) runEnd++;
    for (let end = lo + 2; end < runEnd; end++) {
      const cards = [];
      for (let r = lo; r <= end; r++) cards.push(...groups.get(r).slice(0, 2));
      push(cards, 'pair_straight', lo, end - lo + 1);
    }
  }
  // 飞机（含翅膀）
  for (let lo = 3; lo <= RANK_MAX_STRAIGHT - 1; lo++) {
    let runEnd = lo;
    while (runEnd <= RANK_MAX_STRAIGHT && groups.has(runEnd) && groups.get(runEnd).length >= 3) runEnd++;
    for (let end = lo + 1; end < runEnd; end++) {
      const k = end - lo + 1;
      const body = [];
      for (let r = lo; r <= end; r++) body.push(...groups.get(r).slice(0, 3));
      const remain = hand.filter(id => !body.includes(id));
      push(body, 'plane', lo, k);
      const wings = pickWings(remain, k);
      if (wings) push([...body, ...wings], 'plane_single', lo, k);
      const pairWings = pickPairWings(remain, k);
      if (pairWings) push([...body, ...pairWings], 'plane_pair', lo, k);
    }
  }
  // 三带一 / 三带二 / 三张
  for (const r of ranks) {
    if (groups.get(r).length >= 3) {
      const body = groups.get(r).slice(0, 3);
      push(body, 'trio', r, 1);
      const remain = hand.filter(id => !body.includes(id));
      const wing = pickWings(remain, 1);
      if (wing) push([...body, ...wing], 'trio_single', r, 1);
      const pairWing = pickPairWing(remain);
      if (pairWing) push([...body, ...pairWing], 'trio_pair', r, 1);
    }
  }
  // 对子、单张
  for (const r of ranks) {
    if (groups.get(r).length >= 2) push(groups.get(r).slice(0, 2), 'pair', r, 1);
    push(groups.get(r).slice(0, 1), 'single', r, 1);
  }
  return moves;
}

// 给定局面该座位所有合法动作（出牌候选 + 可不要时 null）。供提示按钮与电脑决策。
export function candidates(game, seat) {
  if (game.phase === 'bid') return [];
  if (game.phase !== 'play' || seat !== game.turn) return [];
  const hand = game.hands[seat];
  const list = game.lastPlay ? enumerateFollows(hand, game.lastPlay.combo) : leadCandidates(hand);
  const seen = new Set();
  const unique = [];
  for (const move of list) {
    const key = move.combo.type + ':' + move.combo.main + ':' + move.combo.len + ':' + move.cards.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(move);
  }
  unique.sort((a, b) => typeOrder(a.combo.type) - typeOrder(b.combo.type)
    || a.combo.main - b.combo.main || a.combo.len - b.combo.len || a.cards.length - b.cards.length);
  return unique;
}

function typeOrder(type) {
  const order = {
    straight: 0, pair_straight: 1, plane: 2, plane_single: 3, plane_pair: 4,
    trio_pair: 5, trio_single: 6, trio: 7, pair: 8, single: 9, bomb: 10, rocket: 11,
  };
  return order[type] ?? 99;
}

// ---------------- 电脑决策（纯函数，不使用 rand）----------------

export function handStrength(hand) {
  const groups = byRankGroups(hand);
  let score = 0;
  if (groups.has(RANK_JOKER_B)) score += 4;
  if (groups.has(RANK_JOKER_S)) score += 3;
  for (const [r, ids] of groups) {
    if (ids.length === 4) score += 5;
    if (r === RANK_TWO) score += 2 * Math.min(2, ids.length);
    if (r === 14) score += 1 * Math.min(2, ids.length);
    if (ids.length === 3) score += 1;
  }
  return score;
}

export function autoBid(game, seat) {
  if (game.phase !== 'bid' || seat !== game.bidder) throw new Error(`轮到座位 ${game.bidder} 叫分`);
  const strength = handStrength(game.hands[seat]);
  let want = strength >= 14 ? 3 : strength >= 9 ? 2 : strength >= 5 ? 1 : 0;
  if (want <= game.currentBid) return 0;
  return want;
}

// 拆炸弹判定：这手牌用掉了手上某组四张的一部分，而本身不是炸弹。
function breaksBomb(hand, move) {
  if (move.combo.type === 'bomb' || move.combo.type === 'rocket') return false;
  const groups = byRankGroups(hand);
  for (const id of move.cards) {
    const ids = groups.get(rankOf(id));
    if (ids && ids.length === 4) return true;
  }
  return false;
}

// 跟牌时选最便宜的能管上的牌，优先不拆炸弹；炸弹/火箭只在对手快跑完或自己也快跑完时用。
export function autoPlay(game, seat) {
  if (game.phase !== 'play' || seat !== game.turn) throw new Error(`轮到座位 ${game.turn} 出牌`);
  const hand = game.hands[seat];
  const options = candidates(game, seat);
  if (!options.length) return null; // 只能不要

  if (game.lastPlay) {
    const lastSeat = game.lastPlay.seat;
    const teammate = seat !== game.landlord && lastSeat !== game.landlord && lastSeat !== seat;
    const normal = options.filter(m => m.combo.type !== 'bomb' && m.combo.type !== 'rocket');
    const bombs = options.filter(m => m.combo.type === 'bomb' || m.combo.type === 'rocket');

    if (teammate) {
      // 队友的牌原则上不压；地主快跑完时才用炸弹拦一下
      const threat = game.landlord >= 0 && game.hands[game.landlord].length <= 2;
      if (!threat || !bombs.length) return null;
      return bombs[0];
    }
    if (normal.length) {
      // 稳定排序：不拆炸弹的候选在前，组内维持「最便宜优先」
      const ordered = [...normal].sort((a, b) =>
        (breaksBomb(hand, a) ? 1 : 0) - (breaksBomb(hand, b) ? 1 : 0));
      return ordered[0];
    }
    // 只剩炸弹可管：对手手牌少或自己能顺手清场时才炸
    const opponents = [0, 1, 2].filter(s => s !== seat);
    const minOpp = Math.min(...opponents.map(s => game.hands[s].length));
    if (bombs.length && (minOpp <= 3 || hand.length <= 6)) return bombs[0];
    return null;
  }

  // 自由出牌：能一手出完直接出完；否则按 typeOrder 顺序出最便宜的一手（不拆炸弹优先）
  const finish = options.find(m => m.cards.length === hand.length);
  if (finish) return finish;
  const safe = options.filter(m => m.combo.type !== 'bomb' && m.combo.type !== 'rocket');
  if (safe.length) {
    const ordered = [...safe].sort((a, b) =>
      (breaksBomb(hand, a) ? 1 : 0) - (breaksBomb(hand, b) ? 1 : 0));
    return ordered[0];
  }
  return options[0];
}

export function autoBidAction(game) {
  return bid(game, game.bidder, autoBid(game, game.bidder));
}

export function autoPlayAction(game) {
  const move = autoPlay(game, game.turn);
  if (move) play(game, game.turn, move.cards);
  else pass(game, game.turn);
}

// 推进一整局到结束（供回归测试）。返回结束时的 game。
export function autoplayRound(game) {
  let guard = 0;
  while (game.phase !== 'over') {
    guard += 1;
    if (guard > 10000) throw new Error('对局超过 10000 步未结束');
    if (game.phase === 'bid') autoBidAction(game);
    else autoPlayAction(game);
  }
  return game;
}

// 推进多局（每局结束后开下一局），直到指定局数完成。返回累计积分。
export function autoplayMatch(seed, rounds = 3) {
  const game = createGame(seed);
  for (let i = 0; i < rounds; i++) {
    autoplayRound(game);
    if (i < rounds - 1) nextRound(game);
  }
  return game;
}
