// 夜缆 / Night Cable — 渲染、输入、界面、音效。
// 规则全部在 night-cable-engine.mjs；这一层只读状态、画图、把按键喂给引擎。

import {
  createGame, start, step, isCandidate,
  HEIGHT, WATER_Y, METERS_PER_PIXEL,
} from './night-cable-engine.mjs';

const canvas = document.getElementById('night-canvas');
const stage = document.getElementById('night-stage');
const ctx = canvas.getContext('2d', { alpha: false });
const overlay = document.getElementById('night-overlay');
const overlayTitle = document.getElementById('night-overlay-title');
const overlayText = document.getElementById('night-overlay-text');
const overlayHint = document.getElementById('night-overlay-hint');
const resultBox = document.getElementById('night-result');
const startButton = document.getElementById('night-start');
const pauseButton = document.getElementById('night-pause');
const fullscreenButton = document.getElementById('night-fullscreen');
const soundButton = document.getElementById('night-sound');
const distanceEl = document.getElementById('night-distance');
const lightsEl = document.getElementById('night-lights');
const speedEl = document.getElementById('night-speed');
const bestEl = document.getElementById('night-best');
const comboEl = document.getElementById('night-combo');
const comboStat = document.getElementById('night-stat-combo');
const statusEl = document.getElementById('night-status');
const holdHint = document.getElementById('night-hold-hint');
const machine = document.getElementById('night-machine');

const BEST_KEY = 'night-cable-best';
const FIXED = 1 / 120;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

let game = createGame(1);
let paused = false;
let held = false;
let acc = 0;
let last = 0;
let overlayMode = 'ready';     // ready | paused | over
let overAt = 0;
let shake = 0;
let toast = null;
let best = loadBest();
let soundOn = true;

const view = { scale: 1, w: 0, h: HEIGHT, cam: 0 };
const trail = [];
const particles = [];

const THEMES = {
  night: {
    sky: ['#030812', '#07162b', '#0d2b46', '#1c5068'],
    star: '#d6ecff', starDim: '#7fa6c9',
    moon: '#f6ebc9', moonHalo: '#ffe9b026',
    far: '#0c2036', farLit: '#1a3c58',
    near: '#06121f', nearLit: '#0d2438',
    window: ['#ffd88a', '#9be9ff', '#ffe6b0'],
    water: ['#0a2237', '#03101c'],
    glint: '#7fd8ea',
    rope: '#8ff4ff', ropeGlow: '#25c8ff', ropeHot: '#fff3c4', ropeHotGlow: '#ffd27a',
    anchor: '#ffc978', anchorIdle: '#2b4b63',
    orb: '#a8f6ff', orbGlow: '#38d5ff',
    body: '#fff4d2', bodyGlow: '#ffb45c',
    splash: '#9fe6f5',
    fog: '#0a1f33',
    horizonGlow: '#2b6c8c55',
  },
  dusk: {
    sky: ['#2b2f63', '#7a4d7d', '#e2775f', '#ffc283'],
    star: '#fff2e0', starDim: '#f3c7b0',
    moon: '#ffe3ad', moonHalo: '#ffd08a40',
    far: '#7a4f74', farLit: '#93587f',
    near: '#382a4d', nearLit: '#4a3459',
    window: ['#ffe1a0', '#ffb37a', '#fff0c9'],
    water: ['#4a3a66', '#1a1c39'],
    glint: '#ffc79a',
    rope: '#fff0c8', ropeGlow: '#ff9f6a', ropeHot: '#ffffff', ropeHotGlow: '#ffe6b0',
    anchor: '#ffd79a', anchorIdle: '#5a406b',
    orb: '#ffe9c1', orbGlow: '#ffab6c',
    body: '#fff8e8', bodyGlow: '#ff9d55',
    splash: '#ffd2a8',
    fog: '#3a2d55',
    horizonGlow: '#ffb36b66',
  },
};
let palette = THEMES.night;

function loadBest() {
  try {
    const raw = JSON.parse(localStorage.getItem(BEST_KEY) || 'null');
    if (raw && Number.isFinite(raw.meters)) return { meters: raw.meters, lights: raw.lights | 0 };
  } catch { /* 存储不可用就只在本页记 */ }
  return { meters: 0, lights: 0 };
}
function saveBest() {
  try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch { /* 忽略 */ }
}

function mulberry32(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------- 天际线（静态程序生成，按视差平铺） ----------
function makeSkyline(seed, { minH, maxH, minW, maxW, density }) {
  const rand = mulberry32(seed);
  let x = 0;
  const items = [];
  for (let i = 0; i < 260; i++) {
    const w = minW + rand() * (maxW - minW);
    const h = minH + rand() * (maxH - minH);
    const win = [];
    const cols = Math.max(1, Math.floor(w / 8));
    const rows = Math.max(1, Math.floor(h / 10));
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (rand() < density) win.push([3 + c * 8, 4 + r * 10, rand()]);
      }
    }
    const style = rand();
    items.push({ x, w, h, win, spire: style > .82 ? 10 + rand() * 26 : 0, crown: style < .12 });
    x += w + 1 + rand() * 4;
  }
  return { items, span: x };
}

const far = makeSkyline(7, { minH: 44, maxH: 130, minW: 14, maxW: 42, density: .10 });
const near = makeSkyline(23, { minH: 62, maxH: 205, minW: 22, maxW: 66, density: .22 });

const stars = (() => {
  const rand = mulberry32(99);
  return Array.from({ length: 90 }, () => ({
    x: rand(), y: rand() * .62, r: .6 + rand() * 1.4, phase: rand() * 6.28, tw: .4 + rand() * 1.6,
  }));
})();

function drawSky(t) {
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  g.addColorStop(0, palette.sky[0]);
  g.addColorStop(.5, palette.sky[1]);
  g.addColorStop(.82, palette.sky[2]);
  g.addColorStop(1, palette.sky[3]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, WATER_Y + 2);

  // 地平线附近的天光，让天际线不贴在纯黑上
  const haze = ctx.createLinearGradient(0, WATER_Y - 190, 0, WATER_Y);
  haze.addColorStop(0, 'transparent');
  haze.addColorStop(1, palette.horizonGlow);
  ctx.fillStyle = haze;
  ctx.fillRect(0, WATER_Y - 190, view.w, 190);

  for (const s of stars) {
    const a = .35 + .45 * Math.sin(t * s.tw + s.phase);
    if (a <= 0) continue;
    ctx.globalAlpha = a * .8;
    ctx.fillStyle = s.r > 1.4 ? palette.star : palette.starDim;
    ctx.fillRect(s.x * view.w, s.y * WATER_Y, s.r, s.r);
  }
  ctx.globalAlpha = 1;

  // 月亮 + 光晕
  const mx = view.w * .74, my = 96;
  const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 140);
  halo.addColorStop(0, palette.moonHalo);
  halo.addColorStop(1, 'transparent');
  ctx.fillStyle = halo;
  ctx.fillRect(mx - 150, my - 150, 300, 300);
  ctx.fillStyle = palette.moon;
  ctx.beginPath();
  ctx.arc(mx, my, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.sky[0];
  ctx.globalAlpha = .55;
  ctx.beginPath();
  ctx.arc(mx + 9, my - 7, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawSkyline(layer, factor, baseColor, litColor, windowAlpha, scaleH = 1) {
  const { items, span } = layer;
  const offset = (view.cam * factor) % span;
  const horizonY = WATER_Y;
  for (let pass = -1; pass <= 0; pass++) {
    for (const b of items) {
      let sx = b.x - offset + pass * span;
      if (sx > view.w + 40 || sx + b.w < -40) continue;
      const h = b.h * scaleH;
      ctx.fillStyle = baseColor;
      ctx.fillRect(sx, horizonY - h, b.w, h);
      if (b.spire) ctx.fillRect(sx + b.w / 2 - 1, horizonY - h - b.spire, 1.4, b.spire);
      if (b.crown) {
        ctx.fillStyle = litColor;
        ctx.fillRect(sx + 1, horizonY - h, b.w - 2, 2);
      }
      ctx.globalAlpha = windowAlpha;
      for (const [wx, wy, seed] of b.win) {
        if (wy > h) continue;
        ctx.fillStyle = palette.window[(seed * 3) | 0];
        ctx.fillRect(sx + wx, horizonY - h + wy, 3, 4);
      }
      ctx.globalAlpha = 1;
    }
  }
}

function drawWater(t) {
  const g = ctx.createLinearGradient(0, WATER_Y, 0, HEIGHT);
  g.addColorStop(0, palette.water[0]);
  g.addColorStop(1, palette.water[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, WATER_Y, view.w, HEIGHT - WATER_Y);

  // 地平线的雾带
  const fog = ctx.createLinearGradient(0, WATER_Y - 22, 0, WATER_Y + 26);
  fog.addColorStop(0, 'transparent');
  fog.addColorStop(.55, palette.fog);
  fog.addColorStop(1, 'transparent');
  ctx.globalAlpha = .5;
  ctx.fillStyle = fog;
  ctx.fillRect(0, WATER_Y - 22, view.w, 48);
  ctx.globalAlpha = 1;

  // 天际线灯光倒影：亮窗在正下方拖一条竖条
  {
    const { items, span } = near;
    const offset = (view.cam * .26) % span;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, WATER_Y, view.w, HEIGHT - WATER_Y); ctx.clip();
    for (let pass = -1; pass <= 0; pass++) {
      for (const b of items) {
        const sx = b.x - offset + pass * span;
        if (sx > view.w + 40 || sx + b.w < -40) continue;
        ctx.globalAlpha = .16;
        ctx.fillStyle = palette.water[1];
        ctx.fillRect(sx, WATER_Y, b.w, Math.min(72, b.h * .38));
        for (const [wx, wy, seed] of b.win) {
          if (seed < .55 || wy > b.h * .72) continue;
          const ry = WATER_Y + 5 + (b.h - wy) * .5;
          if (ry > HEIGHT - 6) continue;
          ctx.globalAlpha = .14 * (.6 + .4 * Math.sin(t * 2.4 + wx + b.x));
          ctx.fillStyle = palette.window[(seed * 3) | 0];
          ctx.fillRect(sx + wx, ry, 3, 12);
        }
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 水面碎光，横向移动
  ctx.globalAlpha = .5;
  ctx.fillStyle = palette.glint;
  for (let i = 0; i < 46; i++) {
    const seed = i * 97.13;
    const speed = .05 + (i % 7) * .012;
    const x = ((seed * 7.3 - view.cam * (.25 + (i % 5) * .04) * .4) % (view.w + 160) + view.w + 160) % (view.w + 160) - 80;
    const depth = (i % 9) / 9;
    const y = WATER_Y + 5 + depth * (HEIGHT - WATER_Y - 10);
    const len = 8 + (i % 5) * 9 * (.4 + depth);
    const flicker = .35 + .65 * Math.abs(Math.sin(t * (.6 + speed * 9) + i));
    ctx.globalAlpha = .10 + .35 * flicker * (.35 + depth * .65);
    ctx.fillRect(x, y, len, 1.4 + depth);
  }
  ctx.globalAlpha = 1;

  // 月亮的水中倒影
  const mx = view.w * .74;
  ctx.fillStyle = palette.moon;
  for (let i = 0; i < 12; i++) {
    const y = WATER_Y + 8 + i * 7;
    const w = 26 - i * 1.4 + Math.sin(t * 1.4 + i) * 5;
    ctx.globalAlpha = .16 - i * .01;
    ctx.fillRect(mx - w / 2 + Math.sin(t + i) * 4, y, w, 2);
  }
  ctx.globalAlpha = 1;
}

function drawAnchor(a, t) {
  const active = game.rope?.anchor === a;
  const candidate = game.phase === 'running' && !game.rope && isCandidate(game, a);
  const top = a.y;
  // 灯柱
  ctx.strokeStyle = active ? palette.anchor : palette.anchorIdle;
  ctx.globalAlpha = active ? .95 : .75;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(a.x, WATER_Y + 4);
  ctx.lineTo(a.x, top);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // 灯头
  const glow = ctx.createRadialGradient(a.x, top, 1, a.x, top, active ? 46 : 30);
  glow.addColorStop(0, active ? palette.anchor : palette.anchorIdle);
  glow.addColorStop(1, 'transparent');
  ctx.globalAlpha = active ? .8 : .35;
  ctx.fillStyle = glow;
  ctx.fillRect(a.x - 48, top - 48, 96, 96);
  ctx.globalAlpha = 1;
  ctx.fillStyle = active ? palette.anchor : palette.anchorIdle;
  ctx.beginPath();
  ctx.arc(a.x, top, 4.4, 0, Math.PI * 2);
  ctx.fill();

  if (candidate) {
    // 在射程内：呼吸圈提示可以挂
    const pulse = .5 + .5 * Math.sin(t * 5);
    ctx.strokeStyle = palette.anchor;
    ctx.globalAlpha = .35 + .45 * pulse;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(a.x, top, 13 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (active) {
    // 挂住时拉一条斜向的缆；速度进了破风区，缆索烧成白金色，提示现在松手。
    const p = game.player;
    const hot = game.perfectNow;
    const flicker = hot ? .75 + .25 * Math.sin(t * 22) : 1;
    ctx.strokeStyle = hot ? palette.ropeHotGlow : palette.ropeGlow;
    ctx.globalAlpha = (hot ? .42 : .22) * flicker;
    ctx.lineWidth = hot ? 10 : 6;
    ctx.beginPath(); ctx.moveTo(a.x, top); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.globalAlpha = hot ? 1 : .95;
    ctx.strokeStyle = hot ? palette.ropeHot : palette.rope;
    ctx.lineWidth = hot ? 2.8 : 1.8;
    ctx.beginPath(); ctx.moveTo(a.x, top); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawOrbs(t) {
  for (const orb of game.orbs) {
    if (!orb.alive) continue;
    const sx = orb.x - view.cam;
    if (sx < -40 || sx > view.w + 40) continue;
    const bob = Math.sin(t * 2.2 + orb.x * .02) * 4;
    const y = orb.y + bob;
    const g = ctx.createRadialGradient(orb.x, y, 0, orb.x, y, 22);
    g.addColorStop(0, palette.orb);
    g.addColorStop(.35, palette.orbGlow + '99');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(orb.x - 22, y - 22, 44, 44);
    ctx.fillStyle = palette.body;
    ctx.beginPath();
    ctx.arc(orb.x, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(t) {
  const p = game.player;
  if (trail.length > 1) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < trail.length; i++) {
      const k = i / trail.length;
      const pt = trail[i];
      ctx.globalAlpha = k * .28;
      ctx.fillStyle = palette.bodyGlow;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2 + k * 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  const flare = 1 + .06 * Math.sin(t * 9);
  if (game.rope && game.perfectNow) {
    // 破风区：玩家外面套一圈收放的环，和缆索同色
    const pulse = .5 + .5 * Math.sin(t * 16);
    ctx.strokeStyle = palette.ropeHot;
    ctx.globalAlpha = .55 + .35 * pulse;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 18 + pulse * 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const halo = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 52 * flare);
  halo.addColorStop(0, palette.bodyGlow + 'cc');
  halo.addColorStop(.45, palette.bodyGlow + '44');
  halo.addColorStop(1, 'transparent');
  ctx.fillStyle = halo;
  ctx.fillRect(p.x - 60, p.y - 60, 120, 120);
  ctx.fillStyle = palette.body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.bodyGlow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawEffects(dt) {
  if (!particles.length) return;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = particles.length - 1; i >= 0; i--) {
    const s = particles[i];
    s.life -= dt;
    if (s.life <= 0) { particles.splice(i, 1); continue; }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += (s.grav || 0) * dt;
    const k = s.life / s.max;
    if (s.text) {
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.fillStyle = s.color;
      ctx.font = '700 15px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(s.text, s.x, s.y);
      ctx.textAlign = 'left';
    } else if (s.ring) {
      ctx.globalAlpha = k * .7;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r0 + (1 - k) * s.grow, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.globalAlpha = k;
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function drawSpeedLines() {
  const p = game.player;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed < 430 || reduceMotion.matches) return;
  const k = Math.min(1, (speed - 430) / 420);
  ctx.globalAlpha = .16 * k;
  ctx.fillStyle = palette.glint;
  for (let i = 0; i < 14; i++) {
    const y = ((i * 173 + (game.t * 260) % 500) % 520) + 30;
    const x = ((i * 311 - game.t * 900 * k) % (view.w + 200) + view.w + 200) % (view.w + 200) - 100;
    ctx.fillRect(x, y, 40 + k * 90, 1.2);
  }
  ctx.globalAlpha = 1;
}

function draw(dt, t) {
  const p = game.player;
  // 镜头
  const targetCam = Math.max(-view.w * .06, p.x - view.w * .3);
  view.cam += (targetCam - view.cam) * Math.min(1, dt * 9);

  const shakeX = shake > .01 ? (Math.random() - .5) * shake : 0;
  const shakeY = shake > .01 ? (Math.random() - .5) * shake : 0;

  ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
  ctx.save();
  ctx.translate(shakeX, shakeY);

  drawSky(t);

  // 远景视差层（屏幕空间画，自己算偏移）
  ctx.save();
  ctx.translate(0, 0);
  drawSkyline(far, .12, palette.far, palette.farLit, .55, .8);
  drawSkyline(near, .26, palette.near, palette.nearLit, .8, 1);
  ctx.restore();

  drawWater(t);

  // 世界空间层
  ctx.save();
  ctx.translate(-view.cam, 0);
  for (const a of game.anchors) {
    if (a.x < view.cam - 60 || a.x > view.cam + view.w + 60) continue;
    drawAnchor(a, t);
  }
  drawOrbs(t);
  drawPlayer(t);
  drawEffects(dt);
  ctx.restore();

  drawSpeedLines();

  // 暗角
  const vg = ctx.createRadialGradient(view.w / 2, HEIGHT * .52, HEIGHT * .35, view.w / 2, HEIGHT * .52, view.w * .72);
  vg.addColorStop(0, 'transparent');
  vg.addColorStop(1, palette === THEMES.night ? '#01060dbb' : '#2a1a3a99');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, view.w, HEIGHT);

  ctx.restore();
  shake *= Math.pow(.0016, dt);

  if (toast) {
    toast.life -= dt;
    if (toast.life <= 0) {
      toast = null;
    } else {
      const k = toast.life / toast.max;
      ctx.globalAlpha = Math.min(1, k * 2.2);
      ctx.fillStyle = palette.ropeHot;
      ctx.font = '700 26px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(toast.text, view.w / 2, 120 - (1 - k) * 14);
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }
  }
}

// ---------- 状态与界面 ----------
function refreshPalette() {
  palette = document.documentElement.getAttribute('data-theme') === 'light' ? THEMES.dusk : THEMES.night;
}

function updateHud() {
  comboStat.hidden = game.combo < 1;
  comboEl.textContent = '×' + game.combo;
  distanceEl.textContent = String(game.meters);
  lightsEl.textContent = String(game.lights);
  speedEl.textContent = String(Math.round(Math.hypot(game.player.vx, game.player.vy) * METERS_PER_PIXEL * 3.6));
  bestEl.textContent = String(best.meters);
}

function setOverlay(mode) {
  overlayMode = mode;
  if (!mode) {
    overlay.hidden = true;
    pauseButton.disabled = false;
    return;
  }
  overlay.hidden = false;
  holdHint.hidden = true;
  if (mode === 'ready') {
    overlayTitle.textContent = '夜缆';
    overlayText.hidden = false;
    overlayText.textContent = '按住喷缆，白缆变亮时松手。';
    overlayHint.textContent = '空格 / 鼠标 / 屏幕 按住 · Esc 暂停';
    overlayHint.hidden = false;
    resultBox.hidden = true;
    startButton.textContent = '开始摆荡';
    pauseButton.disabled = true;
  } else if (mode === 'paused') {
    overlayTitle.textContent = '已暂停';
    overlayText.hidden = true;
    overlayHint.hidden = true;
    resultBox.hidden = true;
    startButton.textContent = '继续';
  } else {
    overlayTitle.textContent = '落海了';
    overlayText.hidden = true;
    overlayHint.hidden = true;
    resultBox.hidden = false;
    document.getElementById('night-result-distance').textContent = game.meters + ' 米';
    document.getElementById('night-result-lights').textContent = game.lights + ' 盏';
    document.getElementById('night-result-speed').textContent = Math.round(game.maxSpeed * METERS_PER_PIXEL * 3.6) + ' km/h';
    startButton.textContent = '再来一次';
    pauseButton.disabled = true;
  }
}

function begin() {
  start(game, game.seed);
  trail.length = 0;
  particles.length = 0;
  acc = 0;
  shake = 0;
  toast = null;
  held = false;
  paused = false;
  setOverlay(null);
  holdHint.hidden = false;
  updateHud();
  canvas.focus({ preventScroll: true });
  resumeAudio();
}

function pause() {
  if (game.phase !== 'running' || paused) return;
  paused = true;
  held = false;
  setOverlay('paused');
}

function resume() {
  if (game.phase !== 'running' || !paused) return;
  paused = false;
  last = 0;
  setOverlay(null);
}

function finish() {
  if (game.meters > best.meters) {
    best = { meters: game.meters, lights: game.lights };
    saveBest();
  }
  updateHud();
  setOverlay('over');
}

function press() {
  if (overlayMode === 'ready' || overlayMode === 'over') {
    begin();
    held = true;
    holdHint.hidden = true;
    sfx.attach();
    return;
  }
  if (overlayMode === 'paused') { resume(); return; }
  held = true;
  holdHint.hidden = true;
  sfx.attach();
}
function lift() {
  if (held) sfx.release();
  held = false;
}

// ---------- 输入 ----------
canvas.addEventListener('pointerdown', event => {
  if (event.button !== undefined && event.button > 0) return;
  event.preventDefault();
  canvas.setPointerCapture?.(event.pointerId);
  if (overlayMode) press(); else { held = true; holdHint.hidden = true; sfx.attach(); }
});
const up = () => { if (held) { held = false; sfx.release(); } };
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('lostpointercapture', up);

addEventListener('keydown', event => {
  if (event.repeat) return;
  if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyJ') {
    if (event.target instanceof HTMLElement && event.target.closest('button, a, input, select, textarea')) return;
    event.preventDefault();
    press();
  } else if (event.code === 'Escape' || event.code === 'KeyP') {
    if (event.code === 'Escape' && (document.fullscreenElement || machine.classList.contains('is-expanded'))) {
      if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); }
      else syncExpanded(false);
      return;
    }
    event.preventDefault();
    if (paused) resume(); else pause();
  } else if (event.code === 'KeyR') {
    if (overlayMode) begin();
  }
});
addEventListener('keyup', event => {
  if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyJ') { event.preventDefault(); lift(); }
});
addEventListener('blur', () => { held = false; if (game.phase === 'running') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && game.phase === 'running') pause(); });

startButton.addEventListener('click', () => {
  if (overlayMode === 'paused') resume(); else begin();
});
overlay.addEventListener('click', event => {
  if (event.target instanceof HTMLElement && event.target.closest('button')) return;
  if (overlayMode === 'paused') resume(); else if (overlayMode) begin();
});
pauseButton.addEventListener('click', () => { if (paused) resume(); else pause(); });

// 浏览器原生全屏和页面内放大共用一套样式；拒绝原生全屏（iOS Safari、无权限环境）时退回页面内放大。
function syncExpanded(on) {
  machine.classList.toggle('is-expanded', on);
  document.body.classList.toggle('night-expanded', on);
  fullscreenButton.textContent = on ? '收起' : '全屏';
  fullscreenButton.setAttribute('aria-pressed', String(on));
}
fullscreenButton.addEventListener('click', async () => {
  const on = document.fullscreenElement === machine || machine.classList.contains('is-expanded');
  if (on) {
    if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch { /* 已退出 */ } }
    syncExpanded(false);
    return;
  }
  try {
    if (machine.requestFullscreen && document.fullscreenEnabled) {
      await machine.requestFullscreen();
      syncExpanded(true);
      return;
    }
  } catch { /* 退回页面内放大 */ }
  syncExpanded(true);
});
document.addEventListener('fullscreenchange', () => syncExpanded(document.fullscreenElement === machine));

soundButton.addEventListener('click', () => {
  soundOn = !soundOn;
  soundButton.setAttribute('aria-pressed', String(soundOn));
  soundButton.textContent = soundOn ? '声音：开' : '声音：关';
  if (soundOn) resumeAudio();
});

document.addEventListener('themechange', refreshPalette);

// ---------- 音效（Web Audio 合成，无外部文件） ----------
let audio = null;
function resumeAudio() {
  if (!soundOn) return;
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { audio = null; }
}
function blip({ from, to, dur = .12, type = 'sine', gain = .05, delay = 0 }) {
  if (!soundOn) return;
  resumeAudio();
  if (!audio) return;
  const t0 = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + .012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + dur + .02);
}
const sfx = {
  attach() { blip({ from: 420, to: 860, dur: .09, type: 'triangle', gain: .045 }); },
  release() { blip({ from: 700, to: 300, dur: .10, type: 'triangle', gain: .035 }); },
  orb() { blip({ from: 1180, to: 1700, dur: .09, type: 'sine', gain: .05 }); },
  perfect(combo = 1) { const f = 820 + Math.min(combo, 8) * 90; blip({ from: f, to: f * 1.6, dur: .15, type: 'sine', gain: .055 }); blip({ from: f * 1.5, to: f * 2.3, dur: .18, type: 'sine', gain: .04, delay: .05 }); },
  splash() { blip({ from: 260, to: 60, dur: .35, type: 'sawtooth', gain: .06 }); },
  ui() { blip({ from: 520, to: 640, dur: .06, type: 'sine', gain: .035 }); },
  milestone() { blip({ from: 660, to: 990, dur: .12, type: 'sine', gain: .05 }); blip({ from: 990, to: 1320, dur: .14, type: 'sine', gain: .045, delay: .09 }); },
};

// ---------- 事件 → 反馈 ----------
function burst(x, y, color, count, speed, opts = {}) {
  if (reduceMotion.matches) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (.35 + Math.random() * .65);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: opts.grav ?? 220,
      life: .45 + Math.random() * .5, max: .95, size: 1.6 + Math.random() * 2.4, color,
    });
  }
}
function ring(x, y, color, r0 = 6, grow = 34) {
  if (reduceMotion.matches) return;
  particles.push({ x, y, vx: 0, vy: 0, life: .4, max: .4, ring: true, r0, grow, color });
}

function drainEvents() {
  for (const e of game.events) {
    if (e.type === 'attach') {
      ring(e.x, e.y, palette.anchor, 10, 46);
      sfx.attach();
    } else if (e.type === 'release') {
      burst(e.x, e.y, palette.bodyGlow, 8, 130);
      if (e.perfect) {
        sfx.perfect(e.combo || 1);
        ring(e.x, e.y, palette.body, 8, 40);
        if (!reduceMotion.matches) particles.push({ text: '破风', x: e.x, y: e.y - 18, vx: 0, vy: -52, life: .85, max: .85, color: palette.body });
        shake = Math.max(shake, 2.2);
      }
      else sfx.release();
    } else if (e.type === 'orb') {
      burst(e.x, e.y, palette.orb, 10, 170, { grav: 40 });
      sfx.orb();
    } else if (e.type === 'milestone') {
      toast = { text: e.value + ' 米', life: 1.5, max: 1.5 };
      sfx.milestone();
    } else if (e.type === 'splash') {
      burst(e.x, e.y, palette.splash, 26, 320, { grav: 520 });
      burst(e.x, e.y, palette.body, 10, 200, { grav: 400 });
      sfx.splash();
      shake = 7;
    }
  }
  game.events.length = 0;
}

// ---------- 尺寸 ----------
function resize() {
  const rect = stage.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  view.scale = canvas.height / HEIGHT;
  view.w = canvas.width / view.scale;
}
new ResizeObserver(resize).observe(stage);
addEventListener('resize', resize);

// ---------- 主循环 ----------
function frame(now) {
  const dt = last ? Math.min(.06, (now - last) / 1000) : 0;
  last = now;

  if (game.phase === 'running' && !paused) {
    acc += dt;
    let guard = 0;
    while (acc >= FIXED && guard++ < 8) {
      step(game, FIXED, held);
      acc -= FIXED;
    }
    if (game.events.length) drainEvents();
    const p = game.player;
    trail.push({ x: p.x, y: p.y });
    if (trail.length > 26) trail.shift();
    updateHud();
    if (game.phase === 'over') {
      finish();
    }
  }
  const t = now / 1000;
  draw(dt, t);
  requestAnimationFrame(frame);
}

refreshPalette();
resize();
setOverlay('ready');
updateHud();
requestAnimationFrame(frame);
statusEl.textContent = '夜缆已就绪。按住空格或屏幕喷缆，松开脱缆。';
