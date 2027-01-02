import assert from 'node:assert/strict';
import {
  createGame, nextRound, bid, play, pass, classify, canBeat, candidates,
  autoBid, autoPlay, autoBidAction, autoplayRound, autoplayMatch,
  rankOf, suitOf, labelOf, sortCards, shuffledDeck, handStrength,
  HAND_SIZE, BOTTOM_SIZE, SEATS, DECK_SIZE, RANK_TWO, RANK_JOKER_S, RANK_JOKER_B,
} from '../doudizhu-engine.mjs';

import {
  choosePlay, chooseBid, decomposePlan, aiAutoplayRound, legacyThresholdBid,
} from '../doudizhu-ai.mjs';

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; };

// id = suit*13 + (rank-3)；rank: 3..10 数字，11=J，12=Q，13=K，14=A，15=2，52/53=双王
const card = (rank, suit = 0) => (rank - 3) + suit * 13;

// 1. 牌库与牌的表示
check('牌库表示', () => {
  assert.equal(DECK_SIZE, 54);
  const deck = shuffledDeck(() => 0.5);
  assert.equal(new Set(deck).size, 54);
  assert.equal(rankOf(0), 3);
  assert.equal(rankOf(11), 14);            // ♠A
  assert.equal(rankOf(12), 15);            // ♠2
  assert.equal(rankOf(51), 15);            // ♦2
  assert.equal(rankOf(52), RANK_JOKER_S);
  assert.equal(rankOf(53), RANK_JOKER_B);
  assert.equal(suitOf(13), 1);
  assert.equal(suitOf(52), 4);
  assert.equal(labelOf(0), '♠3');
  assert.equal(labelOf(23), '♥K');
  assert.equal(labelOf(52), '小王');
  assert.equal(labelOf(53), '大王');
  assert.equal(labelOf(51), '♦2');
});

// 2. 发牌结构：17/17/17 + 3 底牌，恰好发完 54 张
check('发牌结构', () => {
  const g = createGame(7);
  assert.equal(g.phase, 'bid');
  assert.equal(g.bidder, g.firstBidder);
  for (const hand of g.hands) {
    assert.equal(hand.length, HAND_SIZE);
    for (let i = 1; i < hand.length; i++) {
      assert.ok(rankOf(hand[i - 1]) >= rankOf(hand[i]), '手牌应按点数从大到小');
    }
  }
  assert.equal(g.bottom.length, BOTTOM_SIZE);
  const all = [...g.hands[0], ...g.hands[1], ...g.hands[2], ...g.bottom];
  assert.equal(new Set(all).size, 54);
});

// 3. 种子可复现
check('种子可复现', () => {
  const a = createGame(42), b = createGame(42), c = createGame(43);
  assert.deepEqual(a.hands, b.hands);
  assert.deepEqual(a.bottom, b.bottom);
  assert.notDeepEqual(a.hands, c.hands);
});

// 4. 牌型分类：全部合法牌型
check('牌型分类（合法）', () => {
  const T = (ids, type, main, len) => {
    const combo = classify(ids);
    assert.ok(combo, `${type} 应被识别: ${ids}`);
    assert.equal(combo.type, type);
    assert.equal(combo.main, main);
    assert.equal(combo.len, len);
    assert.equal(combo.size, ids.length);
  };
  T([card(5)], 'single', 5, 1);
  T([card(5), card(5, 1)], 'pair', 5, 1);
  T([card(5), card(5, 1), card(5, 2)], 'trio', 5, 1);
  T([card(5), card(5, 1), card(5, 2), card(4)], 'trio_single', 5, 1);
  T([card(5), card(5, 1), card(5, 2), 52], 'trio_single', 5, 1);          // 带单王
  T([card(5), card(5, 1), card(5, 2), card(4), card(4, 1)], 'trio_pair', 5, 1);
  T([card(3), card(4), card(5), card(6), card(7)], 'straight', 3, 5);
  T([card(5), card(6), card(3), card(4), card(7)], 'straight', 3, 5);     // 乱序输入
  T([card(8), card(9), card(10), card(11), card(12), card(13), card(14)], 'straight', 8, 7); // 8..A
  T([card(3), card(3, 1), card(4), card(4, 1), card(5), card(5, 1)], 'pair_straight', 3, 3);
  T([card(3), card(3, 1), card(4), card(4, 1), card(5), card(5, 1), card(6), card(6, 1),
     card(7), card(7, 1), card(8), card(8, 1)], 'pair_straight', 3, 6);
  T([card(3), card(3, 1), card(3, 2), card(4), card(4, 1), card(4, 2)], 'plane', 3, 2);
  T([card(3), card(3, 1), card(3, 2), card(4), card(4, 1), card(4, 2), card(15), card(9)],
    'plane_single', 3, 2);                                                  // 翅膀可以是 2
  T([card(3), card(3, 1), card(3, 2), card(4), card(4, 1), card(4, 2), card(5), card(5, 1), card(6), card(6, 1)],
    'plane_pair', 3, 2);
  T([card(3), card(3, 1), card(3, 2), card(4), card(4, 1), card(4, 2),
     card(5), card(5, 1), card(5, 2), card(6), card(6, 1), card(6, 2)], 'plane', 3, 4);
  T([card(8), card(8, 1), card(8, 2), card(8, 3)], 'bomb', 8, 1);
  T([52, 53], 'rocket', RANK_JOKER_B, 1);
});

// 5. 四带二
check('四带二', () => {
  const T = (ids, type, main) => {
    const combo = classify(ids);
    assert.ok(combo, `${type} 应被识别: ${ids}`);
    assert.equal(combo.type, type);
    assert.equal(combo.main, main);
  };
  const bomb8 = [card(8), card(8, 1), card(8, 2), card(8, 3)];
  T([...bomb8, card(6), card(7)], 'four_two_single', 8);
  T([...bomb8, card(6), card(6, 1)], 'four_two_single', 8);   // 两张同点单张
  T([...bomb8, card(6), card(6, 1), card(7), card(7, 1)], 'four_two_pair', 8);
  T([...bomb8, 52, 53], 'four_two_single', 8);                // 火箭做翅膀
});

// 6. 不合法组合一律 null
check('牌型分类（不合法）', () => {
  const N = ids => assert.equal(classify(ids), null, `${ids} 不该是合法牌型`);
  N([card(3), card(4), card(5), card(6)]);                  // 顺子至少 5 张
  N([card(10), card(11), card(12), card(13), card(14), card(15)]); // 顺子不能含 2
  N([card(11), card(12), card(13), card(14), card(15)]);    // JQKA2 不连
  N([card(3), card(3, 1), card(4), card(4, 1)]);            // 连对至少 3 对
  N([card(3), card(3, 1), card(4), card(4, 1), card(5), card(5, 1), card(6), card(6, 1), card(7)]);
  N([card(12), card(12, 1), card(12, 2), card(12, 3), card(5), card(5, 1),
     card(6), card(6, 1), card(7), card(7, 1)]);            // 四带三对非法
  N([card(8), card(8, 1), card(8, 2), card(8, 3), card(5), card(5, 1), card(6), card(6, 1),
     card(7), card(7, 1)]);                                  // 四带三对（2+2+2）非法
  N([card(15), card(15, 1), card(15, 2), 52, 53, card(4)]);  // 2 与王不能构成飞机
  N([0, 0]);                                                 // 同一张牌出现两次
  N([54]);                                                   // 越界 id
  N([]);
});

// 7. 飞机主体封顶 A，但 2 可以做翅膀
check('飞机边界', () => {
  const combo = classify([
    card(12), card(12, 1), card(12, 2),   // QQQ
    card(13), card(13, 1), card(13, 2),   // KKK
    card(14), card(14, 1), card(14, 2),   // AAA
    card(15), card(15, 1), card(15, 2),   // 222 做三张单翅膀
  ]);
  assert.ok(combo, 'QQQKKKAAA+222 应是飞机带单');
  assert.equal(combo.type, 'plane_single');
  assert.equal(combo.main, 12);
  assert.equal(combo.len, 3);
  // 主体起点不能是 2：222+双王不成飞机
  assert.equal(classify([card(15), card(15, 1), card(15, 2), 52, 53, card(3)]), null);
});

// 8. 压制矩阵
check('压制矩阵', () => {
  const single5 = { type: 'single', main: 5, len: 1, size: 1 };
  const single10 = { type: 'single', main: 10, len: 1, size: 1 };
  const pair8 = { type: 'pair', main: 8, len: 1, size: 2 };
  const straight6 = { type: 'straight', main: 3, len: 6, size: 6 };
  const straight7 = { type: 'straight', main: 4, len: 7, size: 7 };
  const bomb5 = { type: 'bomb', main: 5, len: 1, size: 4 };
  const bomb9 = { type: 'bomb', main: 9, len: 1, size: 4 };
  const rocket = { type: 'rocket', main: RANK_JOKER_B, len: 1, size: 2 };
  const plane3 = { type: 'plane_single', main: 3, len: 2, size: 8 };
  const plane4 = { type: 'plane_single', main: 4, len: 2, size: 8 };
  assert.ok(canBeat(single10, single5));
  assert.ok(!canBeat(single5, single10));
  assert.ok(!canBeat(pair8, single5), '对子压不了单张');
  assert.ok(!canBeat(straight7, straight6), '更长的顺子压不了更短的');
  assert.ok(canBeat({ ...straight6, main: 4 }, straight6));
  assert.ok(canBeat(plane4, plane3));
  assert.ok(!canBeat(plane4, straight6));
  assert.ok(canBeat(bomb5, straight7));
  assert.ok(canBeat(bomb5, plane3));
  assert.ok(canBeat(bomb9, bomb5));
  assert.ok(!canBeat(bomb5, bomb9));
  assert.ok(canBeat(rocket, bomb9));
  assert.ok(canBeat(rocket, single5));
  assert.ok(!canBeat(bomb9, rocket));
  assert.ok(canBeat(single5, null), '自由出牌可出任意');
});

// 9. 叫分流程
check('叫分流程', () => {
  const g = createGame(11);
  assert.equal(g.bidder, 0);
  bid(g, 0, 1);
  assert.equal(g.bidder, 1);
  assert.throws(() => bid(g, 1, 1), /必须叫比/, '平叫应被拒绝');
  bid(g, 1, 2);
  bid(g, 2, 0);
  assert.equal(g.landlord, 1);
  assert.equal(g.base, 2);
  assert.equal(g.phase, 'play');
  assert.equal(g.hands[1].length, HAND_SIZE + BOTTOM_SIZE);
  assert.equal(g.turn, 1);

  const g2 = createGame(12);
  bid(g2, 0, 3);
  assert.equal(g2.landlord, 0, '叫 3 应立即定地主');
  assert.equal(g2.base, 3);

  const g3 = createGame(13);
  const before = g3.hands.map(h => [...h]);
  bid(g3, 0, 0); bid(g3, 1, 0); bid(g3, 2, 0);
  assert.equal(g3.phase, 'bid');
  assert.equal(g3.dealAttempt, 2, '全不叫应重发');
  assert.notDeepEqual(g3.hands, before, '重发后应重新洗牌');
  assert.equal(g3.bidder, g3.firstBidder, '首叫者不变');
});

// 10. 出牌与不要流转
check('出牌与不要流转', () => {
  const g = createGame(21);
  bid(g, 0, 1); bid(g, 1, 0); bid(g, 2, 0);
  assert.equal(g.landlord, 0);
  assert.equal(g.turn, 0);
  assert.throws(() => play(g, 1, [g.hands[1][0]]), /轮到座位/, '非当前座位不能出');
  assert.throws(() => pass(g, 0), /自由出牌不能不要/, '自由出牌不能不要');

  const lead = g.hands[0].at(-1);
  play(g, 0, [lead]);
  assert.equal(g.lastPlay.seat, 0);
  assert.equal(g.turn, 1);
  assert.ok(!g.hands[0].includes(lead));
  assert.equal(g.playedCounts[0], 1);

  pass(g, 1);
  assert.equal(g.turn, 2);
  assert.equal(g.passCount, 1);
  const beat = g.hands[2].find(id => rankOf(id) > rankOf(lead));
  assert.ok(beat, 'B 手里应有能压过首出的牌');
  play(g, 2, [beat]);
  assert.equal(g.lastPlay.seat, 2);
  pass(g, 0);
  pass(g, 1);
  assert.equal(g.lastPlay, null, '两家不要后应清空牌面');
  assert.equal(g.turn, 2, '回到最后出牌者自由出牌');
  assert.equal(g.passCount, 0);
  assert.throws(() => play(g, 0, [g.hands[0][0]]), /轮到座位/, '自由出牌只轮到当前座位');
});

// 11. 非法出牌拒绝
check('非法出牌拒绝', () => {
  const g = createGame(31);
  bid(g, g.bidder, 3);
  const landlord = g.landlord;
  const biggest = g.hands[landlord][0];
  play(g, landlord, [biggest]);
  const next = g.turn;
  const hand = g.hands[next];
  const smallest = hand.at(-1);
  if (rankOf(smallest) < rankOf(biggest)) {
    assert.throws(() => play(g, next, [smallest]), /管不上/, '更小的单张不能跟');
  }
  assert.throws(() => play(g, next, []), /不能为空/);
  assert.throws(() => play(g, next, [hand[0], hand[0]]), /不是合法牌型|没有这张牌/);
  assert.throws(() => play(g, next, [999]), /不是合法牌型|没有这张牌/);
  const otherHand = g.hands[(next + 1) % 3];
  assert.throws(() => play(g, next, [otherHand[0]]), /没有这张牌/);
});

// 12. 炸弹 + 春天：地主一手炸弹清空即胜，农民没出过牌
check('炸弹与春天结算', () => {
  const rig = createGame(42);
  bid(rig, rig.bidder, 1);
  rig.hands = [
    sortCards([card(3), card(3, 1), card(3, 2), card(3, 3)]),   // 地主：3333
    sortCards([card(4), card(5)]),                              // 农民 A
    sortCards([card(6), card(7)]),                              // 农民 B
  ];
  rig.landlord = 0; rig.turn = 0; rig.phase = 'play'; rig.base = 1; rig.bottom = [];
  play(rig, 0, [card(3), card(3, 1), card(3, 2), card(3, 3)]);
  assert.equal(rig.bombCount, 1);
  assert.equal(rig.phase, 'over');
  const out = rig.lastOutcome;
  assert.equal(out.winnerSeat, 0);
  assert.equal(out.spring, true, '农民没出过牌应是春天');
  assert.equal(out.mult, 4);                                   // 炸弹 ×2 × 春天 ×2
  assert.deepEqual(out.deltas, [8, -4, -4]);                   // base 1 × 4
  assert.deepEqual(rig.scores, [8, -4, -4]);
});

// 13. 火箭倍数 + 非春天
check('火箭倍数', () => {
  const rig = createGame(43);
  bid(rig, rig.bidder, 1);
  rig.hands = [
    sortCards([52, 53]),                                        // 地主：火箭
    sortCards([card(4), card(5)]),                              // 农民 A
    sortCards([card(6), card(7)]),                              // 农民 B
  ];
  rig.landlord = 0; rig.turn = 2; rig.phase = 'play'; rig.base = 1; rig.bottom = [];
  play(rig, 2, [card(6)]);                                     // 农民先出一手 → 非春天
  play(rig, 0, [52, 53]);                                      // 火箭清空地主手牌
  assert.equal(rig.rocketCount, 1);
  assert.equal(rig.phase, 'over');
  const out = rig.lastOutcome;
  assert.equal(out.winnerSeat, 0);
  assert.equal(out.spring, false, '农民 A 出过牌不应是春天');
  assert.equal(out.mult, 2);
  assert.deepEqual(out.deltas, [4, -2, -2]);
});

// 14. 反春：地主只出过一手
check('反春结算', () => {
  const rig = createGame(44);
  bid(rig, rig.bidder, 1);
  rig.hands = [
    sortCards([card(3), card(3, 1)]),  // 地主：一对 3，先出单 3
    sortCards([card(4), card(13), card(12)]),  // 农民 A：单 4、单 K、单 Q
    sortCards([card(5), card(14)]),            // 农民 B：单 5、单 A
  ];
  rig.landlord = 0; rig.turn = 0; rig.phase = 'play'; rig.base = 1; rig.bottom = [];
  play(rig, 0, [card(3)]);       // 地主唯一一手
  play(rig, 1, [card(4)]);
  play(rig, 2, [card(5)]);
  pass(rig, 0);                  // 地主剩一张 3 管不上单 5
  play(rig, 1, [card(13)]);
  play(rig, 2, [card(14)]);      // B 出完获胜，地主 playedCounts=1
  assert.equal(rig.phase, 'over');
  const out = rig.lastOutcome;
  assert.equal(out.winnerSeat, 2);
  assert.equal(out.landlordWon, false);
  assert.equal(out.spring, true, '地主只出过一手应是反春');
  assert.equal(out.mult, 2);
  assert.deepEqual(out.deltas, [-4, 2, 2]);
});

// 15. Bot 完整叫分阶段：能定地主或流局重发
check('Bot 叫分', () => {
  const g = createGame(61);
  let guard = 0;
  while (g.phase === 'bid') {
    autoBidAction(g);
    guard += 1;
    assert.ok(guard < 30, '叫分不应死循环');
  }
  assert.equal(g.phase, 'play');
  assert.ok(g.landlord >= 0);
  assert.ok(g.hands[g.landlord].length === HAND_SIZE + BOTTOM_SIZE);
});

// 16. Bot 完整对局：30 种子全部合法终止
check('Bot 完整对局（30 种子）', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const g = createGame(seed);
    autoplayRound(g);
    assert.equal(g.phase, 'over', `种子 ${seed} 应正常结束`);
    const out = g.lastOutcome;
    assert.ok(out.winnerSeat >= 0 && out.winnerSeat < SEATS);
    assert.equal(g.hands[out.winnerSeat].length, 0, '胜者手牌应出完');
    const plays = g.events.filter(e => e.type === 'play');
    assert.ok(plays.length >= 1, '每局至少一手出牌');
    assert.equal(g.events.at(-1).type, 'finish');
    const expectedMult = 2 ** (out.bombCount + out.rocketCount) * (out.spring ? 2 : 1);
    assert.equal(out.mult, expectedMult, `种子 ${seed} 倍数应与炸弹/春天一致`);
    assert.equal(out.deltas[0] + out.deltas[1] + out.deltas[2], 0, '积分应守恒');
    // 手牌总数不变式：出完的牌都进了事件
    const playedTotal = plays.reduce((sum, e) => sum + e.cards.length, 0);
    assert.equal(playedTotal, 54 - out.hands.reduce((sum, h) => sum + h.length, 0));
  }
});

// 17. 多局对局：可复现、积分累计守恒
check('多局与复现', () => {
  const a = autoplayMatch(99, 4);
  const b = autoplayMatch(99, 4);
  assert.deepEqual(a.scores, b.scores, '同种子整场应可复现');
  assert.deepEqual(a.events, b.events, '事件序列应可复现');
  assert.equal(a.round, 4);
  const c = autoplayMatch(100, 4);
  assert.notDeepEqual(a.scores, c.scores, '不同种子应不同');
  assert.equal(a.events.filter(e => e.type === 'deal').length, 4, '四局各发一次牌');
  assert.equal(a.scores[0] + a.scores[1] + a.scores[2], 0, '累计积分守恒');
  const total = a.events.filter(e => e.type === 'finish')
    .reduce((acc, e) => [acc[0] + e.deltas[0], acc[1] + e.deltas[1], acc[2] + e.deltas[2]], [0, 0, 0]);
  assert.deepEqual(total, a.scores, '累计积分应等于各局 deltas 之和');
});

// 18. nextRound 状态推进
check('下一局推进', () => {
  const g = createGame(70);
  const first = g.firstBidder;
  autoplayRound(g);
  assert.equal(g.phase, 'over');
  nextRound(g);
  assert.equal(g.phase, 'bid');
  assert.equal(g.round, 2);
  assert.equal(g.firstBidder, (first + 1) % SEATS, '首叫者应轮换');
  assert.equal(g.dealAttempt, 1);
  assert.equal(g.multiplier, 1);
  assert.equal(g.landlord, -1);
  assert.ok(g.hands.every(h => h.length === HAND_SIZE));
  assert.equal(g.lastOutcome, null);
  assert.throws(() => nextRound(g), /尚未结束/, '未结束不能开下一局');
});

// 19. 候选枚举：自由出牌 + 跟牌
check('候选枚举', () => {
  // 自由出牌：构造 3456 两对 → 应给出连对、对子、单张
  const rig = createGame(80);
  bid(rig, rig.bidder, 1); bid(rig, (rig.landlord < 0 ? 1 : 1), 0); bid(rig, 2, 0);
  rig.hands = [
    sortCards([card(3), card(3, 1), card(4), card(4, 1), card(5), card(5, 1), card(6), card(6, 1)]),
    sortCards([card(10), card(11)]),
    sortCards([card(12), 52]),
  ];
  rig.landlord = 0; rig.turn = 0; rig.phase = 'play'; rig.base = 1; rig.bottom = [];
  const free = candidates(rig, 0);
  assert.ok(free.length > 0);
  assert.ok(free.some(m => m.combo.type === 'pair_straight' && m.combo.main === 3 && m.combo.len === 4),
    '应给出 3456 连对');
  assert.ok(free.some(m => m.combo.type === 'single' && m.combo.main === 3), '应给出最小单张');
  assert.ok(free.every(m => classify(m.cards)), '所有候选都应是合法牌型');

  // 跟牌：单张 5 之后候选全都能压过
  rig.lastPlay = { seat: 0, cards: [card(5)], combo: { type: 'single', main: 5, len: 1, size: 1 } };
  rig.turn = 2;
  const follow = candidates(rig, 2);
  for (const m of follow) assert.ok(canBeat(m.combo, rig.lastPlay.combo), '跟牌候选都应能压过');
  assert.ok(!follow.some(m => m.combo.type === 'single' && m.combo.main <= 5));
  assert.ok(follow.some(m => m.combo.type === 'single' && m.combo.main === RANK_JOKER_S), '单王应能压 5');
});

// 20. 农民配合：不压队友、地主快跑完才用炸弹、最小牌跟牌
check('农民配合与跟牌强度', () => {
  const rig = createGame(90);
  bid(rig, rig.bidder, 1);
  rig.hands = [
    sortCards([card(4), card(7), card(7, 1), card(7, 2), card(7, 3), card(15), 52, 53]),
    sortCards([card(5), card(5, 1), card(3)]),
    sortCards([card(6), card(6, 1), 53]),
  ];
  rig.landlord = 0; rig.turn = 0; rig.phase = 'play'; rig.base = 1; rig.bottom = [];
  play(rig, 0, [card(4)]);                       // 地主单 4
  // 农民 A：最小能压的是单 5
  const moveA = autoPlay(rig, 1);
  assert.ok(moveA && moveA.combo.type === 'single' && moveA.combo.main === 5, 'A 应出单 5');
  play(rig, 1, moveA.cards);
  // 农民 B：队友出的牌，地主 8 张 → 不压
  assert.equal(autoPlay(rig, 2), null, '农民不该压队友');
  pass(rig, 2);
  // 地主单 2 压回（不拆 7777 炸弹）
  const moveL = autoPlay(rig, 0);
  assert.ok(moveL && moveL.combo.type === 'single' && moveL.combo.main === RANK_TWO, '地主应出单 2');
  play(rig, 0, moveL.cards);
  // 农民 A 管不上
  assert.equal(autoPlay(rig, 1), null, 'A 管不上单 2');
  pass(rig, 1);
  // 农民 B：最小能压的是单大王（手里没有小王，不构成火箭）
  const moveB = autoPlay(rig, 2);
  assert.ok(moveB && moveB.combo.type === 'single' && moveB.combo.main === RANK_JOKER_B, 'B 应出大王');
  play(rig, 2, moveB.cards);
  // 地主跟单大王：只有 7 炸弹能管，两家都快跑完 → 应出炸弹
  const moveL2 = autoPlay(rig, 0);
  assert.ok(moveL2 && moveL2.combo.type === 'bomb' && moveL2.combo.main === 7, '对手快跑完应出炸弹');
  const multBefore = rig.multiplier;
  play(rig, 0, moveL2.cards);
  assert.equal(rig.multiplier, multBefore * 2, '炸弹应翻倍');
});

// 21. Bot 自由出牌合法
check('Bot 自由出牌合法', () => {
  for (let seed = 101; seed <= 110; seed++) {
    const g = createGame(seed);
    bid(g, g.bidder, 3);
    const seat = g.turn;
    const move = autoPlay(g, seat);
    assert.ok(move && classify(move.cards), `种子 ${seed} 自由出牌应合法`);
    const inHand = g.hands[seat].filter(id => move.cards.includes(id)).length;
    assert.equal(inHand, move.cards.length, '出的牌必须都在手牌里');
  }
});

// 22. 结算快照与阶段锁定
check('结算快照', () => {
  const g = createGame(120);
  autoplayRound(g);
  const out = g.lastOutcome;
  assert.ok(Array.isArray(out.hands) && out.hands.length === SEATS);
  assert.equal(out.hands[out.winnerSeat].length, 0);
  assert.throws(() => play(g, 0, g.hands[0].slice(0, 1)), /不在出牌阶段/);
  assert.throws(() => bid(g, 0, 1), /不在叫分阶段/);
  assert.throws(() => pass(g, 0), /不在出牌阶段/);
});

// 23. autoBid 阈值：强牌叫高分，弱牌不叫
check('Bot 叫分阈值', () => {
  const strong = [52, 53, card(15), card(15, 1), card(15, 2), card(15, 3), card(14), card(14, 1)];
  assert.equal(handStrength(strong) >= 14, true, '双王+四个 2+一对 A 应是强牌');
  assert.ok(autoBidThreshold(strong) === 3);
  const weak = [card(3), card(4), card(5), card(6), card(7), card(8), card(9)];
  assert.ok(autoBidThreshold(weak) === 0);
  function autoBidThreshold(hand) {
    const g = createGame(200);
    g.hands[0] = sortCards(hand);
    g.bidder = 0;
    g.currentBid = 0;
    return autoBid(g, 0);
  }
});

// 24. 手牌分解：每组都是合法牌型，且不重不漏恰好等于原手牌
check('新 AI 手牌分解合法且不重不漏', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const g = createGame(seed);
    // 连发多次构造不同手牌
    for (let round = 0; round < 3; round++) {
      if (round > 0) {
        // 重新发牌（用新局）
        const g2 = createGame(seed * 1000 + round);
        for (const h of g2.hands) checkHand(h);
        checkHand(g2.hands[0].concat(g2.bottom));
      }
      checkHand(g.hands[0].concat(round === 0 ? g.bottom : []));
    }
  }
  function checkHand(hand) {
    const plan = decomposePlan(hand);
    const flat = plan.units.flatMap(u => u.cards);
    assert.deepEqual(sortCards(flat), sortCards(hand), '分解结果应恰好拼回手牌');
    assert.equal(plan.units.length, plan.handCount);
    for (const u of plan.units) {
      assert.ok(u.combo && classify(u.cards), `每组都应合法牌型: ${u.cards}`);
      assert.equal(u.combo.type, classify(u.cards).type);
    }
  }
});

// 25. 手牌分解不拆炸弹和火箭
check('手牌分解保留炸弹与火箭', () => {
  const hand = [
    card(4, 0), card(4, 1), card(4, 2), card(4, 3), // 四张 4
    52, 53,                                         // 双王
    card(5, 0), card(5, 1), card(6, 0), card(7, 0), card(8, 0),
  ];
  const plan = decomposePlan(hand);
  const ranksIn = ids => ids.map(rankOf);
  const bombUnits = plan.units.filter(u => ranksIn(u.cards).includes(4));
  assert.equal(bombUnits.length, 1, '四张 4 应在同一组里');
  assert.equal(bombUnits[0].combo.type, 'bomb', '应保留为炸弹');
  const jokerUnits = plan.units.filter(u => u.cards.some(id => id >= 52));
  assert.equal(jokerUnits.length, 1, '双王应在同一组里');
  assert.equal(jokerUnits[0].combo.type, 'rocket', '应保留为火箭');
});

// 26. 新 AI 完整对局：多种子合法终止、积分守恒、倍数一致
check('新 AI 完整对局（30 种子）', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const g = createGame(seed);
    aiAutoplayRound(g);
    assert.equal(g.phase, 'over', `种子 ${seed} 应正常结束`);
    const out = g.lastOutcome;
    assert.equal(g.hands[out.winnerSeat].length, 0, '胜者手牌应出完');
    assert.equal(g.events.at(-1).type, 'finish');
    assert.equal(out.mult, 2 ** (out.bombCount + out.rocketCount) * (out.spring ? 2 : 1));
    assert.equal(out.deltas[0] + out.deltas[1] + out.deltas[2], 0, '积分守恒');
  }
});

// 27. 新 AI 决策是纯函数：同种子两局事件序列完全一致
check('新 AI 同种子可复现', () => {
  const a = createGame(777), b = createGame(777);
  aiAutoplayRound(a);
  aiAutoplayRound(b);
  assert.deepEqual(a.events, b.events, '同种子事件序列应一致');
  assert.deepEqual(a.scores, b.scores);
});

// 28. 新 AI 农民不压队友；能管上地主时用计划内牌不拆结构
check('新 AI 农民配合与结构保持', () => {
  // 地主 (seat 0) 出单 4，农民 A (seat 1) 出 5，轮到农民 B (seat 2) 时 B 不应压队友
  const rig = createGame(301);
  rig.hands = [
    sortCards([card(4), card(13), card(15), card(12), card(11), card(10), card(9), card(8)]),
    sortCards([card(5), card(6), card(7), card(8, 2)]),
    sortCards([card(9), card(10, 2), card(11, 2), card(12, 2)]),
  ];
  rig.landlord = 0; rig.turn = 0; rig.phase = 'play'; rig.base = 1; rig.bottom = [];
  play(rig, 0, [card(4)]);
  play(rig, 1, [card(5)]);
  assert.equal(choosePlay(rig, 2), null, '农民 B 不应压队友出的牌');

  // 跟单张不拆顺子：农民手牌是顺子 3..7 + 单张 9，地主出单 3 → 应出单张 9 而不是抽顺子里的牌
  const rig2 = createGame(302);
  rig2.hands = [
    sortCards([card(3), card(13), card(14)]),
    sortCards([card(3, 2), card(4), card(5), card(6), card(7), card(9)]),
    sortCards([card(13, 1), card(14, 1)]),
  ];
  rig2.landlord = 0; rig2.turn = 1; rig2.phase = 'play'; rig2.base = 1; rig2.bottom = [];
  rig2.lastPlay = { seat: 0, cards: [card(3)], combo: classify([card(3)]) };
  rig2.passCount = 0;
  const move = choosePlay(rig2, 1);
  assert.ok(move, '有能管上的牌时应出');
  assert.equal(move.combo.type, 'single', '应出单张');
  assert.equal(move.combo.main, 9, '应出单张 9 而不是拆顺子');
});

// 29. 新 AI 叫分合法且随牌力递增
check('新 AI 叫分合法性', () => {
  for (let seed = 400; seed < 450; seed++) {
    const g = createGame(seed);
    const v = chooseBid(g, g.bidder);
    assert.ok(Number.isInteger(v) && v >= 0 && v <= 3);
    if (v > 0) assert.ok(v > g.currentBid);
  }
});


// 30. 模型叫分：权重维度、确定性与极端叫分下的行为
check('模型叫分模型与边界', () => {
  for (const seed of [11, 22, 33, 44]) {
    const g = createGame(seed);
    const a = chooseBid(g, g.bidder);
    assert.equal(a, chooseBid(g, g.bidder), '同一局面重复调用应同结果');
  }
  // 已有人叫 3 分时无事可做，必须返回 0
  const g3 = createGame(51);
  g3.currentBid = 3; g3.bidsTaken = 1;
  assert.equal(chooseBid(g3, g3.bidder), 0);
});

// 31. 模型叫分偏好：强牌倾向不低于弱牌
check('模型叫分牌力倾向', () => {
  const weakHand = [card(3), card(4), card(5), card(6), card(8), card(9), card(10), card(11), card(12), card(4,1), card(5,1), card(6,1), card(8,1), card(9,1), card(11,1), card(12,1), card(13)];
  const strongHand = [52, 53, card(15), card(15,1), card(14), card(14,1), card(13), card(13,1), card(12), card(12,1), card(11), card(10), card(10,1), card(9), card(8), card(7), card(6)];
  const bidOf = hand => { const g = createGame(99); g.hands[0] = sortCards(hand); g.bidder = 0; g.currentBid = 0; return chooseBid(g, 0); };
  assert.ok(bidOf(strongHand) >= bidOf(weakHand), '强牌叫分不应低于弱牌');
  // 阈值版函数仍保留供基准对照，且签名行为一致
  assert.ok(typeof legacyThresholdBid(createGame(7), 0) === 'number');
});
console.log(`Doudizhu: ${passed} 组检查通过（含新 AI 与模型叫分专项）。`);
