// 港区环线，scripts/test_racing.mjs --ghost-fixture 的示范圈。
// 从 6.9 秒起每隔 0.1 秒取一帧，映射到插图坐标 [x, y, 车头角度]。
// 只演示这段弯道的平面运动，游戏里的完整回放见 racing/src/ghost.mjs。
const poses = [
  [-227.8,324.7,0.7], [-187.3,325,0.4], [-148.1,325.1,0.1], [-110.2,324.9,-0.2],
  [-73.3,324.5,-0.6], [-37.2,323.8,-1.1], [-1.5,322.8,-1.6], [34,321.4,-2.3],
  [69.2,319.5,-3.2], [104.3,316.9,-4.5], [139.2,313.5,-6], [173.8,309.1,-7.9],
  [208.1,303.6,-10.1], [242.4,296.8,-12.5], [276.8,288.6,-14.8], [311.6,278.7,-17],
  [346.8,267.4,-19.3], [382.2,254.4,-21.8], [417.8,239.6,-24.3], [453.4,223.2,-26.9],
  [488.9,204.9,-29.5], [524.1,184.9,-31.8], [558.1,163.8,-34.3], [590.4,142,-37.3],
  [620.6,119.8,-40.3], [648.8,97.3,-43.1], [675,74.7,-45.1], [699.6,52,-46],
  [723,29.7,-45.3], [745.8,7.9,-43.9], [768.7,-13.3,-43], [791.4,-34.5,-43]
];

const markers = document.getElementById('samples');
for (const [x, y] of poses) {
  const dot = document.createElementNS(markers.namespaceURI, 'circle');
  dot.setAttribute('cx', x);
  dot.setAttribute('cy', y);
  dot.setAttribute('r', 4);
  markers.append(dot);
}

const cars = ['current', 'previous', 'earlier'].map(id => document.getElementById(id));
const smooth = document.getElementById('smooth');
const raw = document.getElementById('raw');
const scrub = document.getElementById('scrub');
const time = document.getElementById('time');
const play = document.getElementById('play');
const icon = document.getElementById('icon');
let interpolate = true;
let animation = null;

function draw() {
  const seconds = scrub.valueAsNumber;
  const ticks = Math.round(seconds * 100) - 690;
  const fraction = interpolate ? (ticks % 10) / 10 : 0;
  cars.forEach((car, index) => {
    const frame = Math.floor(ticks / 10) - index * 4;
    const next = poses[frame + 1];
    const [x, y, angle] = poses[frame].map((a, i) => a + fraction * (next[i] - a));
    car.setAttribute('transform', `translate(${x} ${y}) rotate(${angle})`);
  });
  time.value = seconds.toFixed(2) + ' s';
}

function selectMode(enabled) {
  interpolate = enabled;
  smooth.setAttribute('aria-pressed', String(enabled));
  raw.setAttribute('aria-pressed', String(!enabled));
  draw();
}

function pause() {
  cancelAnimationFrame(animation);
  animation = null;
  play.setAttribute('aria-label', '播放回放');
  icon.setAttribute('d', 'M6 4L20 12L6 20Z');
}

function start() {
  if (animation !== null) return pause();
  if (scrub.value === scrub.max) scrub.value = scrub.min;
  const from = scrub.valueAsNumber;
  const startAt = performance.now();
  play.setAttribute('aria-label', '暂停回放');
  icon.setAttribute('d', 'M5 4H10V20H5ZM14 4H19V20H14Z');
  function tick(now) {
    scrub.valueAsNumber = from + (now - startAt) / 2000;
    draw();
    if (scrub.value === scrub.max) pause();
    else animation = requestAnimationFrame(tick);
  }
  animation = requestAnimationFrame(tick);
}

smooth.addEventListener('click', () => selectMode(true));
raw.addEventListener('click', () => selectMode(false));
play.addEventListener('click', start);
scrub.addEventListener('input', () => {
  pause();
  draw();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
draw();
