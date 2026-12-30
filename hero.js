import { drawPelican } from './pelican-sprite.js';

// Home hero: the pelican rides the waterfront road while the sky drifts by.
// One canvas, integer pixel scale, one static frame when motion is reduced.
export function initHero(root) {
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const sprite = document.createElement('canvas');
  sprite.width = 66;
  sprite.height = 54;
  const pelican = sprite.getContext('2d');

  const SPEED = 26; // road pixels per second
  let dark = false, width = 0, height = 0;
  let raf = 0, prev = 0, clock = 0, spin = 0, offset = 0;
  let onScreen = true;

  let seed = 4217;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const clouds = Array.from({ length: 5 }, () => ({
    x: rand(), y: .06 + rand() * .28, size: .55 + rand() * .75, speed: .008 + rand() * .01
  }));
  const stars = Array.from({ length: 46 }, () => ({ x: rand(), y: rand() * .52, phase: rand() * 6.28 }));
  const glints = Array.from({ length: 40 }, () => ({ x: rand(), y: .6 + rand() * .16, phase: rand() * 6.28 }));
  const flies = Array.from({ length: 8 }, () => ({ x: rand(), y: .62 + rand() * .3, phase: rand() * 6.28 }));
  const gulls = Array.from({ length: 3 }, () => ({
    x: rand(), y: .12 + rand() * .2, phase: rand() * 6.28, speed: .02 + rand() * .015
  }));

  const tint = (day, night) => dark ? night : day;

  function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function disc(x, y, r, color) {
    for (let j = -r; j <= r; j++) {
      const dx = Math.floor(Math.sqrt(r * r - j * j));
      box(x - dx, y + j, dx * 2 + 1, 1, color);
    }
  }
  function measure() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return false;
    const scale = Math.max(2, Math.round(Math.min(bounds.width / 230, bounds.height / 105)));
    const w = Math.round(bounds.width / scale);
    const h = Math.round(bounds.height / scale);
    if (w === width && h === height) return false;
    width = canvas.width = w;
    height = canvas.height = h;
    ctx.imageSmoothingEnabled = false;
    return true;
  }

  function skyLayer() {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    const stops = dark
      ? ['#0c1119', '#102136', '#163753', '#2d566d']
      : ['#e5f3f7', '#bbdfeb', '#f9e6c8', '#ffd49e'];
    stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color));
    box(0, 0, width, height, gradient);
    const sunX = Math.round(width * .76), sunY = Math.round(height * .22);
    const radius = Math.max(4, Math.round(height * .075));
    if (dark) {
      for (const star of stars) {
        const twinkle = Math.sin(clock * 1.7 + star.phase);
        if (twinkle < -.2) continue;
        box(star.x * width, star.y * height, 1, 1, twinkle > .6 ? '#fff8d5' : '#8fa9bd');
      }
      disc(sunX, sunY, radius, '#ffe8ad');
      disc(sunX + Math.round(radius * .45), sunY - Math.round(radius * .3), Math.round(radius * .82), '#163753');
    } else {
      const halo = ctx.createRadialGradient(sunX, sunY, radius, sunX, sunY, radius * 4.2);
      halo.addColorStop(0, '#ffefa8a6');
      halo.addColorStop(1, '#ffefb600');
      box(0, 0, width, height, halo);
      disc(sunX, sunY, radius, '#ffd49e');
      disc(sunX, sunY, Math.max(2, radius - 2), '#ffe9b8');
    }
  }

  function cloudLayer() {
    const color = tint('#ffffff', '#1c3a52');
    for (const cloud of clouds) {
      const x = ((cloud.x + clock * cloud.speed) % 1.25) * width - width * .12;
      const y = cloud.y * height;
      const w = 30 * cloud.size, h = Math.max(3, 5 * cloud.size);
      box(x, y, w, h, color);
      box(x + w * .18, y - h, w * .52, h, color);
      box(x + w * .36, y - h * 1.9, w * .26, h, color);
    }
    if (dark) return;
    for (const gull of gulls) {
      const x = (1 - ((gull.x + clock * gull.speed) % 1.2)) * width - width * .1;
      const y = gull.y * height + Math.sin(clock * 1.3 + gull.phase) * 2;
      const flap = Math.sin(clock * 5 + gull.phase) > 0 ? 1 : 0;
      box(x, y, 1, 1, '#365e76');
      box(x - 1, y - flap, 1, 1, '#365e76');
      box(x + 1, y - flap, 1, 1, '#365e76');
      box(x - 2, y - 1 - flap, 1, 1, '#365e76');
      box(x + 2, y - 1 - flap, 1, 1, '#365e76');
    }
  }

  function waterLayer(horizon, road) {
    box(0, horizon, width, road - horizon, tint('#8dc2d0', '#163753'));
    box(0, horizon, width, 1, tint('#cfe6e7', '#2d566d'));
    for (const glint of glints) {
      const shimmer = Math.sin(clock * 2.3 + glint.phase);
      if (shimmer < .1) continue;
      const x = (((glint.x - clock * .02) % 1) + 1) % 1 * width;
      box(x, glint.y * height, shimmer > .7 ? 2 : 1, 1, tint('#ffffff', '#ffe8ad'));
    }
  }

  function roadLayer(road) {
    const post = tint('#576e76', '#3a5568');
    box(0, road, width, height - road, tint('#d9e2e0', '#111d2a'));
    box(0, road, width, 1, post);
    const dash = 14, gap = 12;
    const lane = road + Math.max(3, Math.round((height - road) * .45));
    for (let x = -(offset % (dash + gap)); x < width; x += dash + gap) {
      box(x, lane, dash, 1, tint('#f7f8f5', '#2d4a5c'));
    }
    for (let x = -(offset % 92); x < width + 92; x += 92) {
      const top = road - 26;
      box(x, top, 1, 26, post);
      box(x - 2, top - 1, 5, 2, post);
      if (dark) {
        box(x - 5, top - 2, 11, 9, '#ffc16b28');
        box(x - 3, top, 7, 5, '#ffc16b');
      } else {
        box(x - 1, top, 3, 2, '#fff1c3');
      }
    }
  }

  function riderLayer(road) {
    drawPelican(pelican, { spin, face: 1, moving: true, dark });
    ctx.drawImage(sprite, Math.round(width * .42 - 33), road - 51);
    if (!dark) return;
    for (const fly of flies) {
      const glow = Math.sin(clock * 1.9 + fly.phase);
      if (glow < 0) continue;
      const x = ((fly.x + Math.sin(clock * .7 + fly.phase) * .02) % 1) * width;
      const y = fly.y * height + Math.cos(clock * .9 + fly.phase) * 2;
      box(x, y, 1, 1, glow > .7 ? '#fff8d5' : '#ffc16b');
    }
  }

  function draw(dt) {
    clock += dt / 1000;
    offset += SPEED * dt / 1000;
    spin += (SPEED * dt / 1000) / 9.3;
    const horizon = Math.round(height * .58);
    const road = Math.round(height * .8);
    skyLayer();
    cloudLayer();
    waterLayer(horizon, road);
    roadLayer(road);
    riderLayer(road);
  }

  function frame(now) {
    const dt = Math.min(50, prev ? now - prev : 16);
    prev = now;
    draw(dt);
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (raf || reduce.matches) return;
    prev = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  function sync() {
    if (onScreen && !document.hidden) start();
    else stop();
  }
  function paint() {
    dark = document.documentElement.dataset.theme === 'dark';
    measure();
    draw(0);
  }

  paint();
  document.addEventListener('themechange', paint);
  document.addEventListener('visibilitychange', sync);
  reduce.addEventListener('change', sync);
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => { if (measure()) draw(0); }).observe(root);
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      onScreen = entries[entries.length - 1].isIntersecting;
      sync();
    }).observe(root);
  }
  sync();
}
