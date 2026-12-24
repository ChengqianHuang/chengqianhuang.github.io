import { initHarbor } from './harbor.js';
import { loadNotes, openNote } from './notes.js?v=2';

const nav = document.querySelector('.sections');
const tabs = [...nav.querySelectorAll('a')];
const landing = document.querySelector('.landing');
const brand = document.querySelector('.brand');
const ride = initHarbor(nav);
let active = null;
let hoverTimer;

async function loadPosts() {
  const list = document.getElementById('posts');
  try {
    const response = await fetch('posts.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const posts = await response.json();
    list.replaceChildren(...posts.map(post => {
      const link = document.createElement('a');
      link.className = 'entry';
      link.href = '/post.html?post=' + encodeURIComponent(post.file);
      if (post.summary) link.title = post.summary;
      const meta = document.createElement('small');
      meta.textContent = post.date.replaceAll('-', '.') + (post.author ? ' · ' + post.author : '');
      const title = document.createElement('span');
      title.textContent = post.title;
      link.append(meta, title);
      return link;
    }));
    if (!posts.length) list.textContent = '暂无文章。';
  } catch (error) {
    list.textContent = '文章列表加载失败，请刷新重试。';
    console.error(error);
  } finally {
    list.setAttribute('aria-busy', 'false');
  }
}

// Start the catalog and gallery only when their section is actually visited.
const loaders = new Map([
  ['#arcade', () => import('./games.js?v=3')],
  ['#pelican-preview', () => import('./pelican.js?v=1.1.4')],
  ['#post-list', loadPosts],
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
  let section = hash;
  if (hash.startsWith('#note-')) section = '#notes';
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
  if (hash.startsWith('#note-')) openNote(hash);
}

function navigate(hash) {
  if (location.hash !== hash) history.pushState(null, '', location.pathname + location.search + hash);
  showSection();
}

for (const link of [...tabs, brand, document.querySelector('.home-back'), landing.querySelector('.latest')]) {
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
