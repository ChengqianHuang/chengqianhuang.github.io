import { drawShenzhen } from './shenzhen.js';
import { drawPelican } from './pelican-sprite.js';

// The skyline is a static bitmap. Only the small rider canvas needs animation.
export function initHarbor(nav) {
  const sky = document.querySelector('.sky');
  const home = sky.querySelector('.sky-home');
  const stage = sky.querySelector('.sky-stage');
  const rider = document.querySelector('.rider');
  const sprite = rider.querySelector('canvas');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (!home.getContext('2d') || !stage.getContext('2d') || !sprite.getContext('2d')) return () => {};
  let dark, current = .5, target = .5, face = 1, spin = 0;
  let animation, prev = 0;

  // Both bitmaps keep their own size, so the reveal between them never repaints.
  const size = canvas => canvas.clientWidth + 'x' + canvas.clientHeight;
  let paintedHome = '', paintedStage = '';
  function harbor() {
    drawShenzhen(home, dark);
    drawShenzhen(stage, dark);
    paintedHome = size(home);
    paintedStage = size(stage);
  }
  function drawRider(moving) {
    drawPelican(sprite.getContext('2d'), { spin, face, moving, dark });
  }

  function frame(now) {
    const dt = Math.min(38, prev ? now - prev : 16);
    const diff = target - current;
    const stop = Math.abs(diff) < .0009 || reduce.matches;
    const step = stop ? diff : diff * (1 - Math.exp(-dt / 87));
    current += step;
    if (Math.abs(diff) > .01) face = Math.sign(diff);
    spin += Math.abs(step) * sky.clientWidth / (sprite.clientWidth * 9.3 / 66);
    if (stop && (target < .15 || target > .85)) face = target > .85 ? -1 : 1;
    rider.style.left = (current * 100) + '%';
    drawRider(!stop);
    prev = stop ? 0 : now;
    animation = stop ? null : requestAnimationFrame(frame);
  }

  // Track the label centre as the navigation shrinks or the viewport changes.
  let destination;
  function ride(tab) {
    destination = tab;
    const label = tab?.getBoundingClientRect();
    const bounds = sky.getBoundingClientRect();
    target = label ? (label.left + label.width / 2 - bounds.left) / bounds.width : .5;
    if (!animation) animation = requestAnimationFrame(frame);
  }

  function paint() {
    dark = document.documentElement.dataset.theme === 'dark';
    harbor();
    drawRider(false);
  }

  paint();
  document.addEventListener('themechange', paint);
  const align = () => ride(destination);
  nav.addEventListener('transitionend', event => {
    if (event.propertyName === 'font-size') align();
  });
  // The panorama animates its own height, so watch the viewport instead of the frame.
  let pending;
  function resize() {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      if (size(home) !== paintedHome || size(stage) !== paintedStage) harbor();
      align();
    });
  }
  window.addEventListener('resize', resize);
  return ride;
}
