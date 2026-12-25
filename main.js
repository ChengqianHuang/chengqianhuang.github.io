import { initHarbor } from './harbor.js?v=2';
import { loadProjects, loadNews, showNews } from './collections.js';
import { loadNotes, showNotes } from './notes.js?v=4';

const nav = document.querySelector('.sections');
const tabs = [...nav.querySelectorAll('a')];
const landing = document.querySelector('.landing');
const brand = document.querySelector('.brand');
const ride = initHarbor(nav);
let active = null;
let hoverTimer;

// Start the catalog and gallery only when their section is actually visited.
const loaders = new Map([
  ['#projects', loadProjects],
  ['#ai-news', loadNews],
  ['#arcade', () => import('./games.js?v=3')],
  ['#pelican-preview', () => import('./pelican.js?v=1.1.4')],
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
    landing.hidden = Boolean(active);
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
  if (location.hash !== hash) history.pushState(null, '', location.pathname + location.search + hash);
  showSection();
}

for (const link of [...tabs, brand, document.querySelector('.home-back'), landing.querySelector('.latest')]) {
  link.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    // When a long post is the newest entry, follow its regular page link.
    if (link.classList.contains('latest') && !link.hash) return;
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
loadNotes();
