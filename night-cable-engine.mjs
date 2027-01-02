// 夜缆 / Night Cable — pure rules. No DOM, no canvas, deterministic per seed.
//
// 按住：向最近的灯柱射出缆索并挂住，绕灯柱摆荡；够不着灯柱时在空中张帆滑翔。
// 松开：脱缆，自由落体。
// 挂上时长绳会被收短（灯柱能承受的上限由水位决定），避免荡到海里。
// 摆到前方、还在上升的那一段松手最赚（破风，额外 6% 速度并累加连破）。
// 掉进海里结束。距离和光点计分。
//
// 坐标系：世界单位，高 600。x 永远向右增大。

export const HEIGHT = 600;
export const WATER_Y = 505;
export const GRAVITY = 1500;
export const ROPE_MAX = 360;
export const ROPE_MIN = 70;
export const PUMP = 520;
// 破风窗口：绳子摆到前方这个角度区间、还在上升的时候松手
// （安全区实测 0.40–0.72，约 130–175ms；再早飞不到下一根，再晚荡回来）
export const RELEASE_MIN = .35;
export const RELEASE_MAX = .75;
export const MAX_SPEED = 1250;
export const REEL_SPEED = 2000;
export const GLIDE_GRAVITY = .34;
export const MILESTONE = 500;
export const PUMP_TOP = 900;
export const START_X = 140;
export const START_Y = 300;
export const START_VX = 330;
export const START_VY = -70;
export const RELEASE_COOLDOWN = .22;
export const METERS_PER_PIXEL = 1 / 20;

const mulberry = seed => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

export function anchorAt(index, rand) {
  // 第一根灯柱固定，之后给出与上一根的间距和高度：间距随距离拉长。
  if (index === 0) return { x: 300, y: 196 };
  const t = Math.min(1, index / 46);
  const gap = 196 + 104 * t + (rand() * 2 - 1) * (16 + 22 * t);
  const y = 150 + 50 * Math.sin(index * 1.7) + (rand() * 2 - 1) * 20 + 20 * t;
  return { gap: Math.max(165, Math.min(200, gap)), y: Math.min(232, y) };
}

export function createGame(seed = 1) {
  const game = {
    seed, rand: mulberry(seed),
    t: 0, phase: 'ready',
    player: { x: START_X, y: START_Y, vx: START_VX, vy: START_VY },
    rope: null, lastAnchor: -1, cooldown: 0,
    anchors: [], orbs: [], events: [],
    meters: 0, lights: 0, maxSpeed: 0,
    combo: 0, bestCombo: 0, milestone: MILESTONE,
  };
  grow(game, 2400);
  return game;
}

// 按需铺设前方灯柱与光点；同一 seed 永远生成同一张图。
function grow(game, untilX) {
  while (!game.anchors.length || game.anchors.at(-1).x < untilX) {
    const index = game.anchors.length;
    const previous = index ? game.anchors[index - 1].x : 0;
    const spec = anchorAt(index, game.rand);
    const anchor = { x: index === 0 ? spec.x : previous + spec.gap, y: spec.y, index };
    game.anchors.push(anchor);
    // 光点挂在这根灯柱前方的摆荡弧线上
    const count = 2 + Math.floor(game.rand() * 2);
    for (let i = 0; i < count; i++) {
      const along = .28 + .44 * (i / Math.max(1, count - 1));
      game.orbs.push({
        x: anchor.x + 120 + along * 150,
        y: anchor.y + 150 + 46 * Math.sin(i * 2.1 + index) + game.rand() * 24,
        alive: true,
      });
    }
  }
}

export function start(game, seed = game.seed) {
  const fresh = createGame(seed);
  Object.assign(game, fresh);
  game.phase = 'running';
}

export function restart(game, seed = game.seed) {
  start(game, seed);
}

// 一根灯柱能承受的缆长：摆到最低点也碰不到海面，挂上时如果垂得太低就把人拽回来。
export function ropeLimit(anchor) {
  return Math.max(ROPE_MIN, WATER_Y - 20 - anchor.y);
}

export function attachDistance(game, anchor) {
  const p = game.player;
  const d = Math.hypot(p.x - anchor.x, p.y - anchor.y);
  if (d > ROPE_MAX || d < ROPE_MIN) return null;
  if (anchor.x < p.x - 26) return null;
  return d;
}

// 能不能挂、挂在哪根，UI 高亮和实际落点用同一套判断。
export function isCandidate(game, anchor) {
  if (anchor.index === game.lastAnchor && game.cooldown > 0) return false;
  return attachDistance(game, anchor) !== null;
}

export function bestAnchor(game) {
  const p = game.player;
  let best = null, bestDistance = Infinity;
  for (const anchor of game.anchors) {
    if (anchor.x > p.x + ROPE_MAX) break;
    if (!isCandidate(game, anchor)) continue;
    const d = Math.hypot(p.x - anchor.x, p.y - anchor.y);
    if (d < bestDistance) { bestDistance = d; best = { anchor, distance: d }; }
  }
  return best;
}

export function attach(game) {
  const choice = bestAnchor(game);
  if (!choice) { game.events.push({ type: 'miss' }); return false; }
  const limit = ropeLimit(choice.anchor);
  const length = Math.min(choice.distance, limit);
  game.rope = { anchor: choice.anchor, length };
  game.events.push({
    type: 'attach', x: choice.anchor.x, y: choice.anchor.y,
    length, reeled: choice.distance - length,
  });
  return true;
}

export function inPerfectWindow(game) {
  if (!game.rope) return false;
  const angle = ropeAngle(game);
  return game.player.vy < 0 && angle >= RELEASE_MIN && angle <= RELEASE_MAX;
}

export function release(game) {
  if (!game.rope) return false;
  const { anchor } = game.rope;
  const p = game.player;
  const perfect = inPerfectWindow(game);
  if (perfect) {
    p.vx *= 1.06; p.vy *= 1.06;
    game.combo++;
    if (game.combo > game.bestCombo) game.bestCombo = game.combo;
  } else {
    game.combo = 0;
  }
  p.vy -= 26;
  game.lastAnchor = anchor.index;
  game.cooldown = RELEASE_COOLDOWN;
  game.rope = null;
  game.events.push({ type: 'release', x: p.x, y: p.y, perfect, combo: game.combo });
  return true;
}

export function ropeAngle(game) {
  if (!game.rope) return 0;
  const { anchor } = game.rope;
  // 0 = 正下方，正值向右摆
  return Math.atan2(game.player.x - anchor.x, game.player.y - anchor.y);
}

export function step(game, dt, held = false) {
  if (game.phase !== 'running') return;
  dt = Math.min(dt, .05);
  game.t += dt;
  if (game.cooldown > 0) game.cooldown = Math.max(0, game.cooldown - dt);
  const p = game.player;

  if (held && !game.rope) attach(game);
  else if (!held && game.rope) release(game);

  if (game.rope) {
    const { anchor, length } = game.rope;
    p.vy += GRAVITY * dt;
    // 挂住时按住不放：沿切线方向加一点推力，像荡秋千时蹬腿。
    // 速度越高推力越小，所以蹬不出原地转圈，只能越荡越稳。
    const ax = p.x - anchor.x, ay = p.y - anchor.y;
    const ad = Math.hypot(ax, ay) || 1;
    const headroom = Math.max(0, 1 - Math.hypot(p.vx, p.vy) / PUMP_TOP);
    p.vx += (ay / ad) * PUMP * headroom * dt;
    p.vy += (-ax / ad) * PUMP * headroom * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const dx = p.x - anchor.x, dy = p.y - anchor.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > length) {
      const nx = dx / d, ny = dy / d;
      // 收绳是拉回来而不是瞬移：每秒最多收 2000，收完之前绳子先绷着。
      const excess = d - length;
      const pull = Math.min(excess, REEL_SPEED * dt);
      p.x -= nx * pull;
      p.y -= ny * pull;
      const radial = p.vx * nx + p.vy * ny;
      if (radial > 0) { p.vx -= radial * nx; p.vy -= radial * ny; }
    }
  } else {
    // 空中还按着就张开翼帆滑翔，重力变小；松手才是自由落体
    p.vy += GRAVITY * (held ? GLIDE_GRAVITY : 1) * dt;
    // 空气阻力让无缆飞行有上限，不会越飞越快
    const drag = Math.exp(-.22 * dt);
    p.vx *= drag; p.vy *= drag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  let speed = Math.hypot(p.vx, p.vy);
  if (speed > MAX_SPEED) {
    const k = MAX_SPEED / speed;
    p.vx *= k; p.vy *= k;
    speed = MAX_SPEED;
  }
  if (speed > game.maxSpeed) game.maxSpeed = speed;

  for (const orb of game.orbs) {
    if (!orb.alive) continue;
    if (Math.abs(orb.x - p.x) < 26 && Math.abs(orb.y - p.y) < 26) {
      orb.alive = false;
      game.lights++;
      game.events.push({ type: 'orb', x: orb.x, y: orb.y });
    }
  }

  grow(game, p.x + 2600);

  if (p.y > WATER_Y) {
    p.y = WATER_Y;
    game.phase = 'over';
    game.events.push({ type: 'splash', x: p.x, y: WATER_Y });
  }
  game.meters = Math.max(0, Math.floor((p.x - START_X) * METERS_PER_PIXEL));
  if (game.meters >= game.milestone) {
    game.events.push({ type: 'milestone', value: game.milestone });
    game.milestone += MILESTONE;
  }
  // 松手时机进入窗口时给一帧信号，画面据此高亮缆索提示松手
  game.perfectNow = inPerfectWindow(game);
}

export function score(game) {
  return Math.max(0, Math.floor((game.player.x - START_X) * METERS_PER_PIXEL));
}

// 用于渲染的只读快照辅助
export function trailAnchor(game) { return game.rope?.anchor ?? null; }

// 一个参考自动玩家：在射程内挂缆，向前上方越过灯柱竖线后松手。
// 只用于回归测试证明关卡可通，不参与真实操作。
export function autopilot(game, { releaseAngle = .62 } = {}) {
  if (game.rope) {
    const angle = ropeAngle(game);
    return !(angle > releaseAngle && game.player.vy < 0);
  }
  return Boolean(bestAnchor(game));
}

export function simulate(seed, seconds, { dt = 1 / 120, policy = autopilot } = {}) {
  const game = createGame(seed);
  game.phase = 'running';
  const steps = Math.floor(seconds / dt);
  let maxMeters = 0;
  for (let i = 0; i < steps && game.phase === 'running'; i++) {
    const held = policy(game);
    step(game, dt, held);
    if (game.meters > maxMeters) maxMeters = game.meters;
  }
  return { game, maxMeters };
}
