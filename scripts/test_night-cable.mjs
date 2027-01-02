import assert from 'node:assert/strict';
import {
  createGame, start, restart, step, attach, release, bestAnchor, isCandidate,
  attachDistance, ropeAngle, simulate, autopilot, score,
  HEIGHT, WATER_Y, ROPE_MAX, ROPE_MIN, START_X, START_Y, RELEASE_MIN, RELEASE_MAX, MAX_SPEED,
  GLIDE_GRAVITY, ropeLimit,
  RELEASE_COOLDOWN, METERS_PER_PIXEL,
} from '../night-cable-engine.mjs';

const DT = 1 / 120;
const run = (game, seconds, held) => {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) step(game, DT, typeof held === 'function' ? held(game) : held);
};

// 1. 同一种子完全可复现，不同种子生成不同的灯柱
{
  const a = createGame(42), b = createGame(42), c = createGame(43);
  assert.deepEqual(a.anchors.slice(0, 8), b.anchors.slice(0, 8), '同种子灯柱应一致');
  assert.notDeepEqual(a.anchors.slice(1, 8), c.anchors.slice(1, 8), '不同种子应生成不同灯柱');
  a.phase = 'running';
  run(a, 5, g => autopilot(g, { releaseAngle: .6 }));
  b.phase = 'running';
  run(b, 5, g => autopilot(g, { releaseAngle: .6 }));
  assert.deepEqual(a.player, b.player, '同输入下轨迹应可复现');
  assert.equal(a.meters, b.meters);
}

// 2. 灯柱按 x 单调铺开，间距不低于下限
{
  const g = createGame(9);
  for (let i = 1; i < g.anchors.length; i++) {
    assert.ok(g.anchors[i].x > g.anchors[i - 1].x, '灯柱应向右递增');
    assert.ok(g.anchors[i].x - g.anchors[i - 1].x >= 178, "灯柱间距不应小于 178");
    assert.ok(g.anchors[i].y > 60 && g.anchors[i].y < WATER_Y - 120, '灯柱高度应留在空中');
  }
  // 前方按需继续铺
  g.phase = 'running';
  const before = g.anchors.length;
  g.player.x = 5000;
  step(g, DT, false);
  assert.ok(g.anchors.length > before, '前进后应继续生成灯柱');
}

// 3. 射程、朝向与冷却
{
  const g = createGame(1);
  g.phase = 'running';
  const [a0, a1] = g.anchors;
  // 出生点刚好在第一根灯柱的射程内：开局按住就能挂上
  assert.ok(attachDistance(g, a0) !== null && attachDistance(g, a0) <= ROPE_MAX, '出生点应能挂上第一根');
  // 超出射程不可挂
  assert.equal(attachDistance(g, { index: 99, x: a0.x + ROPE_MAX + 40, y: a0.y }), null, '超出射程不该吸附');
  // 放到射程内
  g.player.x = a0.x - 100; g.player.y = a0.y + 150;
  const d = attachDistance(g, a0);
  assert.ok(d !== null && d <= ROPE_MAX, '射程内应可挂');
  // 太近不可挂
  g.player.x = a0.x; g.player.y = a0.y + ROPE_MIN - 20;
  assert.equal(attachDistance(g, a0), null, '贴脸不该挂上');
  // 身后的灯柱不可挂
  g.player.x = a0.x + 400; g.player.y = a0.y + 100;
  assert.equal(attachDistance(g, a0), null, '身后的灯柱不该挂');
  // 冷却期间不能挂回同一根
  g.player.x = a1.x - 120; g.player.y = a1.y + 140;
  assert.equal(isCandidate(g, a1), true, '冷却外应可挂');
  g.lastAnchor = a1.index; g.cooldown = RELEASE_COOLDOWN;
  assert.equal(isCandidate(g, a1), false, '冷却中不该挂回同一根');
  g.cooldown = 0;
  assert.equal(isCandidate(g, a1), true, '冷却结束后恢复');
  // 选最近的一根
  g.lastAnchor = -1;
  const pick = bestAnchor(g);
  assert.ok(pick && pick.anchor.x >= g.player.x - 26, '应选到前方射程内最近的一根');
  for (const other of g.anchors) {
    if (!isCandidate(g, other)) continue;
    assert.ok(Math.hypot(g.player.x - pick.anchor.x, g.player.y - pick.anchor.y) <=
      Math.hypot(g.player.x - other.x, g.player.y - other.y) + 1e-9, '应选最近的一根');
  }
}

// 4. 挂上后缆索不能被拉长
{
  const g = createGame(5);
  g.phase = 'running';
  run(g, .05, g => autopilot(g, { releaseAngle: .6 }));
  assert.ok(g.rope, '起手应能挂上第一根');
  const length = g.rope.length;
  for (let i = 0; i < 600; i++) {
    step(g, DT, true);
    if (!g.rope) break;
    const d = Math.hypot(g.player.x - g.rope.anchor.x, g.player.y - g.rope.anchor.y);
    assert.ok(d <= length + .5, `缆长 ${length.toFixed(1)} 被拉到 ${d.toFixed(1)}`);
  }
}

// 5. 松缆：保留速度、记录冷却，破风窗口内松手有奖励
{
  // 把玩家摆到灯柱下方 angle 弧度处（角度按 ropeAngle 约定）
  const put = (g, angle, vy) => {
    const a = g.anchors[0], L = 220;
    g.rope = { anchor: a, length: L };
    g.player.x = a.x + Math.sin(angle) * L;
    g.player.y = a.y + Math.cos(angle) * L;
    g.player.vx = 380; g.player.vy = vy;
  };
  const g = createGame(3); g.phase = 'running';
  put(g, (RELEASE_MIN + RELEASE_MAX) / 2, -120);
  const before = { vx: g.player.vx, vy: g.player.vy };
  assert.equal(release(g), true);
  assert.equal(g.rope, null);
  assert.equal(g.lastAnchor, 0, '要记住刚脱开的灯柱');
  assert.equal(g.cooldown, RELEASE_COOLDOWN, '要进入冷却');
  assert.ok(Math.abs(g.player.vx - before.vx * 1.06) < 1e-6, '破风应给 6% 速度');
  assert.ok(Math.abs(g.player.vy - (before.vy * 1.06 - 26)) < 1e-6, '松缆应有轻微上抬');
  assert.equal(g.events.at(-1).perfect, true, '窗口内松手应标记破风');

  const early = createGame(3); early.phase = 'running';
  put(early, RELEASE_MIN - .15, -120); release(early);
  assert.equal(early.events.at(-1).perfect, false, '松早了不算破风');
  assert.ok(early.player.vx < 390, '非破风不该加速');

  const late = createGame(3); late.phase = 'running';
  put(late, RELEASE_MAX + .15, -120); release(late);
  assert.equal(late.events.at(-1).perfect, false, '松晚了不算破风');

  const falling = createGame(3); falling.phase = 'running';
  put(falling, (RELEASE_MIN + RELEASE_MAX) / 2, 120); release(falling);
  assert.equal(falling.events.at(-1).perfect, false, '正在往下荡时松不算破风');
}

// 6. 不操作就落海
{
  const g = createGame(11);
  g.phase = 'running';
  let t = 0;
  while (g.phase === 'running' && t < 5) { step(g, DT, false); t += DT; }
  assert.equal(g.phase, 'over', '不操作应落海');
  assert.ok(t < 1.2, `落海太快或太慢: ${t.toFixed(2)}s`);
  assert.equal(g.events.at(-1).type, 'splash');
  assert.ok(g.meters < 20, '落海前不该跑远');
}

// 7. 一直按住不动只会原地荡，不会前进
{
  const g = createGame(11);
  g.phase = 'running';
  let t = 0;
  while (t < 15) { step(g, DT, true); t += DT; }
  assert.equal(g.phase, 'running', '一直按住不该落海');
  assert.ok(g.meters < 40, `原地摆荡不该前进: ${g.meters}m`);
}

// 8. 松手太晚（荡回来才松）也应大幅缩短距离
{
  const good = simulate(4, 20, { policy: g => autopilot(g, { releaseAngle: .6 }) }).game;
  const late = simulate(4, 20, { policy: g => autopilot(g, { releaseAngle: 1.2 }) }).game;
  assert.ok(good.meters > late.meters * 2, `松手时机应拉开差距: 好 ${good.meters}m vs 晚 ${late.meters}m`);
}

// 9. Bot 能持续前进并吃到光点
{
  for (const seed of [1, 2, 3, 4, 5]) {
    const { game } = simulate(seed, 60, { policy: g => autopilot(g, { releaseAngle: .6 }) });
    assert.equal(game.phase, 'running', `seed ${seed} 应能撑过 60 秒`);
    assert.ok(game.meters > 800, `seed ${seed} 60 秒应超过 800 米，实际 ${game.meters}`);
    assert.ok(game.lights > 20, `seed ${seed} 应能吃到光点，实际 ${game.lights}`);
    assert.ok(game.maxSpeed <= MAX_SPEED + 1e-6, '速度应被限幅');
  }
}

// 10. 速度上限与最高速度记录
{
  const g = createGame(2);
  g.phase = 'running';
  g.player.vx = 5000; g.player.vy = 5000;
  step(g, DT, false);
  const speed = Math.hypot(g.player.vx, g.player.vy);
  assert.ok(speed <= MAX_SPEED + 1e-6, `速度上限失效: ${speed}`);
  assert.ok(g.maxSpeed <= MAX_SPEED + 1e-6, '记录的最高速度也不该超过上限');
}

// 11. 结束之后引擎不再推进；重开完全复位
{
  const g = createGame(6);
  g.phase = 'running';
  while (g.phase === 'running') step(g, DT, false);
  const snapshot = JSON.stringify({ p: g.player, m: g.meters });
  step(g, DT, true);
  assert.equal(JSON.stringify({ p: g.player, m: g.meters }), snapshot, '结束后不应再动');

  restart(g, 6);
  assert.equal(g.phase, 'running');
  assert.equal(g.player.x, START_X);
  assert.equal(g.player.y, START_Y);
  assert.equal(g.meters, 0);
  assert.equal(g.lights, 0);
  assert.equal(g.rope, null);
  assert.equal(g.t, 0);
  assert.equal(g.events.length, 0);
  assert.equal(score(g), 0);
  start(g, 7);
  assert.equal(g.phase, 'running');
  assert.equal(g.seed, 7);
}

// 12. 光点碰到即计入，且不会重复计入
{
  const g = createGame(8);
  g.phase = 'running';
  const orb = g.orbs[0];
  g.player.x = orb.x; g.player.y = orb.y;
  const before = g.lights;
  step(g, DT, false);
  assert.equal(g.lights, before + 1, '碰到光点应计数');
  assert.ok(g.events.some(e => e.type === 'orb'), '应发出拾取事件');
  assert.equal(orb.alive, false);
  step(g, DT, false);
  assert.equal(g.lights, before + 1, '同一盏灯不该重复计数');
}

// 13. ropeAngle 方向：左下为负，右下为正
{
  const g = createGame(1);
  const anchor = { x: 300, y: 200, index: 0 };
  g.rope = { anchor, length: 200 };
  g.player.x = 200; g.player.y = 400;
  assert.ok(ropeAngle(g) < 0, '左侧应为负角');
  g.player.x = 400; g.player.y = 400;
  assert.ok(ropeAngle(g) > 0, '右侧应为正角');
  g.player.x = 300; g.player.y = 400;
  assert.ok(Math.abs(ropeAngle(g)) < 1e-9, '正下方为 0');
}

// 14. 步长变小不改变玩法结论
{
  const fast = simulate(4, 30, { dt: 1 / 60, policy: g => autopilot(g, { releaseAngle: .6 }) }).game;
  const fine = simulate(4, 30, { dt: 1 / 120, policy: g => autopilot(g, { releaseAngle: .6 }) }).game;
  const drift = Math.abs(fast.meters - fine.meters) / Math.max(1, fine.meters);
  assert.ok(drift < .2, `帧率不应左右成绩: 60Hz ${fast.meters}m vs 120Hz ${fine.meters}m`);
}

// 15. 米数换算与显示一致
{
  const g = createGame(1);
  g.phase = 'running';
  g.player.x = START_X + 20 * 100;
  g.rope = null;
  g.player.vy = -10000; g.player.vx = 0;
  step(g, 0.001, false);
  assert.ok(Math.abs(g.meters - 100) <= 1, `100 米换算不对: ${g.meters}`);
  assert.ok(Math.abs(METERS_PER_PIXEL - 1 / 20) < 1e-12);
  assert.ok(HEIGHT > WATER_Y, '水位应在画面内');
}

// 16. 破风连击：连续完美松缆累加，一次失手清零
{
  const g = createGame(3);
  g.phase = 'running';
  const put = (angle, vy) => {
    const a = g.anchors[0], L = 220;
    g.rope = { anchor: a, length: L };
    g.player.x = a.x + Math.sin(angle) * L;
    g.player.y = a.y + Math.cos(angle) * L;
    g.player.vx = 380; g.player.vy = vy;
  };
  const mid = (RELEASE_MIN + RELEASE_MAX) / 2;
  put(mid, -120); release(g); assert.equal(g.combo, 1, '第一次破风连破应为 1');
  put(mid, -120); release(g); put(mid, -120); release(g);
  assert.equal(g.combo, 3, '连续破风应累加');
  assert.equal(g.bestCombo, 3, '应记录最高连破');
  put(.1, -120); release(g);
  assert.equal(g.combo, 0, '一次失手应清零');
  assert.equal(g.bestCombo, 3, '最高连破不受清零影响');
  put(mid, -120); release(g); assert.equal(g.combo, 1);
}

// 17. 里程碑：跨过 500 / 1000 米各报一次，不重复
{
  const g = createGame(4);
  g.phase = 'running';
  g.player.x = START_X + 498 * 20;
  g.player.y = 200; g.rope = null;
  g.player.vy = -50; g.player.vx = 200;
  step(g, DT, false);
  assert.ok(g.meters < 500, '此时还没到 500 米');
  assert.ok(!g.events.some(e => e.type === 'milestone'), '不到 500 米不该触发');
  g.player.x = START_X + 501 * 20;
  step(g, DT, false);
  const hits = g.events.filter(e => e.type === 'milestone');
  assert.equal(hits.length, 1, '跨过 500 米应触发一次里程碑');
  assert.equal(hits[0].value, 500, '里程碑数值应为 500');
  g.events.length = 0;
  step(g, DT, false);
  assert.ok(!g.events.filter(e => e.type === 'milestone').length, '同一里程碑不该重复触发');
  g.events.length = 0;
  g.player.x = START_X + 1002 * 20;
  step(g, DT, false);
  assert.equal(g.events.filter(e => e.type === 'milestone')[0]?.value, 1000, '下一站应是 1000 米');
}

// 18. 破风信号：只有挂缆、在前方上升且落在窗口内才亮
{
  const g = createGame(5);
  g.phase = 'running';
  const a = g.anchors[0], L = 220;
  const place = (angle, vy, vx = 380) => {
    g.rope = { anchor: a, length: L };
    g.player.x = a.x + Math.sin(angle) * L;
    g.player.y = a.y + Math.cos(angle) * L;
    g.player.vx = vx; g.player.vy = vy;
  };
  const mid = (RELEASE_MIN + RELEASE_MAX) / 2;
  place(mid, -120); step(g, DT, true);
  assert.equal(g.perfectNow, true, '窗口内上升应点亮破风提示');
  // 往回摆：角度还是正的，但方向反了，不该亮
  place(mid, 120, -380); step(g, DT, true);
  assert.equal(g.perfectNow, false, '下摆途中不该亮');
  place(RELEASE_MAX + .2, -120); step(g, DT, true);
  assert.equal(g.perfectNow, false, '错过窗口应熄灭');
  place(RELEASE_MIN - .25, -120); step(g, DT, true);
  assert.equal(g.perfectNow, false, '还没到窗口不该亮');
}

// 19. 空中按住会滑翔：下落明显变慢
{
  const free = createGame(6); free.phase = 'running';
  const glide = createGame(6); glide.phase = 'running';
  fly: {
    // 放到第一根灯柱够不着的地方，避免自动挂缆
    for (const g of [free, glide]) { g.player.x = -500; g.player.y = 300; g.player.vx = 0; g.player.vy = 0; g.rope = null; g.lastAnchor = -1; }
  }
  for (let i = 0; i < 24; i++) { step(free, DT, false); step(glide, DT, true); }
  assert.ok(glide.player.y < free.player.y - 20, `滑翔应比自由落体慢: ${glide.player.y.toFixed(0)} vs ${free.player.y.toFixed(0)}`);
  assert.ok(GLIDE_GRAVITY < 1);
}

// 20. 挂缆上限：垂得太低会被收绳，摆到底也碰不到水面
{
  const g = createGame(7);
  g.phase = 'running';
  const a = g.anchors[0];
  const limit = ropeLimit(a);
  assert.ok(limit < ROPE_MAX, '灯柱上限应小于最大射程');
  // 把玩家放到灯柱正下方接近水面的位置，距离超过上限但仍在射程内
  g.player.x = a.x; g.player.y = WATER_Y - 6; g.player.vx = 0; g.player.vy = 0;
  g.lastAnchor = -1; g.cooldown = 0;
  assert.ok(attach(g), '应能挂上');
  assert.ok(g.rope.length <= limit + 1e-6, `缆长 ${g.rope.length} 应被收到上限 ${limit}`);
  assert.ok(g.events.at(-1).reeled > 0, '应记录收绳');
  // 收绳要几帧完成，之后距离不超过缆长
  for (let i = 0; i < 30; i++) step(g, DT, true);
  if (g.rope) {
    const d = Math.hypot(g.player.x - g.rope.anchor.x, g.player.y - g.rope.anchor.y);
    assert.ok(d <= g.rope.length + 1, `收绳后距离 ${d.toFixed(1)} 应回到缆长 ${g.rope.length.toFixed(1)}`);
    assert.ok(g.player.y < WATER_Y, '贴水挂缆后不该直接落海');
  }
}

console.log('Night Cable: 20 组规则检查通过（确定性、灯柱布局、射程与冷却、缆长约束、破风松缆、落海、原地摆荡、Bot 通关、限速、重开、光点、角度方向、帧率无关、换算、连破、里程碑、破风信号、滑翔、收绳上限）。');
