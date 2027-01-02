import { initHero } from './hero.js?v=4';
import { loadDigest } from './harbor.js?v=7';
import { loadNews, showNews } from './collections.js?v=8';
import { loadNotes, showNotes } from './notes.js?v=12';

const nav = document.querySelector('.sections');
const tabs = [...nav.querySelectorAll('[aria-controls]')];
const home = nav.querySelector('.home-back');
const landing = document.querySelector('.landing');
const brand = document.querySelector('.brand');
let active = null;
let notesReady;
let showGames;
let initialized = false;
let fromComparison = false;
let returnTarget;
// Keep a reader's place when opening a result or a news item from below the fold.
landing.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  returnTarget = link;
  history.replaceState({...history.state, landingY:scrollY}, '');
  fromComparison = link.hash.startsWith('#result=');
}, true);
// Start the catalog and gallery only when their section is actually visited.
const loaders = new Map([
  ['#notes', loadNotes],
  ['#ai-news', loadNews],
  ['#arcade', async () => {
    const { initGames } = await import('./games.js?v=6');
    showGames = await initGames();
    showGames(location.hash);
  }],
  ['#pelican-preview', () => import('./pelican.js?v=1.1.7')],
]);

function showSection() {
  if (location.hash === '#projects') {
    history.replaceState(history.state, '', '#notes/' + encodeURIComponent('Agent 开发'));
  }
  const hash = location.hash;
  if (fromComparison && hash.startsWith('#result=')) {
    history.replaceState({...history.state, pelicanDetail:true}, '');
  }
  fromComparison = false;
  let section = hash.split('?')[0];
  if (hash === '#post-list' || hash.startsWith('#note-') || hash.startsWith('#notes/')) {
    section = '#notes';
  }
  if (hash.startsWith('#ai-news/')) section = '#ai-news';
  if (hash.startsWith('#result=')) section = '#pelican-preview';
  const next = tabs.find(tab => tab.hash === section);
  if (active !== next) {
    active = next;
    document.body.classList.toggle('entered', Boolean(active));
    landing.hidden = Boolean(active);
    if (active) home.removeAttribute('aria-current');
    else {
      home.setAttribute('aria-current', 'page');
      if (!initialized) {
        initialized = true;
        initHero(landing);
        loadDigest();
      }
    }
    tabs.forEach(tab => {
      tab.setAttribute('aria-expanded', String(tab === active));
      document.getElementById(tab.getAttribute('aria-controls')).hidden = tab !== active;
    });
    if (active) {
      const header = document.querySelector(section + ' .vista');
      import('./bay/sections.js?v=1').then(({ mountVista }) => mountVista(header));
    }
    document.title = (active ? active.textContent + ' - ' : '') + 'Chengqian Huang';
    const restoreY = !active && history.state?.landingY;
    window.scrollTo(0, restoreY || 0);
    if (restoreY) returnTarget?.focus({preventScroll:true});

    if (loaders.has(section)) {
      const load = loaders.get(section);
      loaders.delete(section);
      const ready = load().catch(error => {
        const panel = document.querySelector(section + ' [aria-busy]') || document.querySelector(section + ' .note-list');
        panel.textContent = '加载失败，请刷新重试。';
        panel.setAttribute('aria-busy', 'false');
        console.error(error);
      });
      if (section === '#notes') notesReady = ready;
    }
  }
  if (section === '#notes') showNotes(hash);
  if (section === '#ai-news') showNews(hash);
  if (section === '#arcade') showGames?.(hash);
}

function navigate(hash) {
  if (location.hash !== hash) history.pushState(null, '', location.pathname + location.search + hash);
  showSection();
}

for (const link of [...tabs, ...landing.querySelectorAll('a[href^="#"]'), brand, home]) {
  link.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if ((link === brand || link === home) && !active) window.scrollTo(0,0);
    navigate(link === active ? '' : link.hash);
    if (link.classList.contains('home-back')) brand.focus({ preventScroll: true });
  });
}
const links = [home, ...tabs];
links.forEach((tab, index) => {
  tab.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === ' ') {
      event.preventDefault();
      tab.click();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      links[(index + step + links.length) % links.length].focus();
    }
  });
});
document.querySelector('.find-note').addEventListener('click', async () => {
  if (active?.hash !== '#notes') navigate('#notes');
  await notesReady;
  if (active?.hash === '#notes') document.querySelector('.note-search input').focus();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && active && !document.querySelector('dialog[open]')) {
    navigate('');
    brand.focus({ preventScroll: true });
  }
});

showSection();
window.addEventListener('hashchange', showSection);
