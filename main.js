import { initHarbor } from './harbor.js?v=3';
import { initHero } from './hero.js?v=1';
import { loadNews, showNews } from './collections.js?v=6';
import { loadNotes, showNotes } from './notes.js?v=10';

const nav = document.querySelector('.sections');
const tabs = [...nav.querySelectorAll('a')];
const hero = document.querySelector('.hero');
const brand = document.querySelector('.brand');
const ride = initHarbor(nav);
initHero(hero);
// 首页不滚动，向下的手势直接进入第一个内容栏目。
const SCROLL_TARGET = '#notes';
let active = null;
let hoverTimer;
let lock = 0;

// Start the catalog and gallery only when their section is actually visited.
const loaders = new Map([
  ['#notes', loadNotes],
  ['#ai-news', loadNews],
  ['#arcade', () => import('./games.js?v=4')],
  ['#pelican-preview', () => import('./pelican.js?v=1.1.6')],
]);

function clearHover() {
  clearTimeout(hoverTimer);
  tabs.forEach(tab => tab.classList.remove('target'));
}

function hover(tab) {
  clearHover();
  tab.classList.add('target');
  ride(tab);
}

function showSection() {
  if (location.hash === '#projects') {
    history.replaceState(history.state, '', '#notes/' + encodeURIComponent('Agent 开发'));
  }
  const hash = location.hash;
  let section = hash.split('?')[0];
  if (hash === '#post-list' || hash.startsWith('#note-') || hash.startsWith('#notes/')) {
    section = '#notes';
  }
  if (hash.startsWith('#ai-news/')) section = '#ai-news';
  if (hash.startsWith('#result=')) section = '#pelican-preview';
  const next = tabs.find(tab => tab.hash === section);
  if (active !== next) {
    clearHover();
    active = next;
    document.body.classList.toggle('entered', Boolean(active));
    hero.hidden = Boolean(active);
    tabs.forEach(tab => {
      tab.setAttribute('aria-expanded', String(tab === active));
      document.getElementById(tab.getAttribute('aria-controls')).hidden = tab !== active;
    });
    document.title = (active ? active.textContent + ' - ' : '') + 'Chengqian Huang';
    window.scrollTo(0, 0);
    ride(active);
    if (loaders.has(section)) {
      const load = loaders.get(section);
      loaders.delete(section);
      load().catch(error => {
        const panel = document.querySelector(section + ' [aria-busy]');
        panel.textContent = '加载失败，请刷新重试。';
        panel.setAttribute('aria-busy', 'false');
        console.error(error);
      });
    }
  }
  if (section === '#notes') showNotes(hash);
  if (section === '#ai-news') showNews(hash);
}

function navigate(hash) {
  // Momentum from the gesture that opened a page must not close or reopen it.
  lock = performance.now() + 700;
  if (location.hash !== hash) history.pushState(null, '', location.pathname + location.search + hash);
  showSection();
}

for (const link of [...tabs, ...hero.querySelectorAll('a[href^="#"]'), brand, document.querySelector('.home-back')]) {
  link.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(link === active ? '' : link.hash);
    if (link.classList.contains('home-back')) brand.focus({ preventScroll: true });
  });
}
tabs.forEach((tab, index) => {
  tab.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => hover(tab), 70);
  });
  tab.addEventListener('pointerleave', () => clearTimeout(hoverTimer));
  tab.addEventListener('focus', () => { if (tab.matches(':focus-visible')) hover(tab); });
  tab.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === ' ') {
      event.preventDefault();
      tab.click();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      tabs[(index + step + tabs.length) % tabs.length].focus();
    }
  });
});
function resetTarget() {
  clearHover();
  ride(active);
}
nav.addEventListener('pointerleave', resetTarget);
nav.addEventListener('focusout', event => {
  if (!nav.contains(event.relatedTarget)) resetTarget();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && active && !document.querySelector('dialog[open]')) {
    navigate('');
    brand.focus({ preventScroll: true });
  }
});

// 首页是一屏的封面：向下的滚轮、上滑或翻页键进入栏目页。
function canEnter() {
  return !active && performance.now() > lock && !document.querySelector('dialog[open]');
}
let wheelTotal = 0, wheelTimer;
addEventListener('wheel', event => {
  if (!canEnter() || event.ctrlKey) return;
  if (event.deltaY <= 0) { wheelTotal = 0; return; }
  wheelTotal += event.deltaY;
  clearTimeout(wheelTimer);
  wheelTimer = setTimeout(() => { wheelTotal = 0; }, 250);
  if (wheelTotal > 90) navigate(SCROLL_TARGET);
}, { passive: true });

let touchStart = null;
addEventListener('touchstart', event => {
  touchStart = canEnter() ? event.touches[0].clientY : null;
}, { passive: true });
addEventListener('touchend', event => {
  if (touchStart === null) return;
  const travel = touchStart - event.changedTouches[0].clientY;
  touchStart = null;
  if (travel > 70) navigate(SCROLL_TARGET);
}, { passive: true });

document.addEventListener('keydown', event => {
  if (!canEnter() || !['PageDown', 'ArrowDown', 'End', ' '].includes(event.key)) return;
  const focused = document.activeElement;
  if (focused && focused !== document.body && focused.closest('a, button, input, select, textarea')) return;
  event.preventDefault();
  navigate(SCROLL_TARGET);
});

const clock = document.querySelector('.clock time');
const shenzhen = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Shanghai'
});
function tick() {
  clock.textContent = shenzhen.format(new Date());
  setTimeout(tick, 60000 - Date.now() % 60000);
}
tick();
showSection();
window.addEventListener('hashchange', showSection);
