import { homeGames, gameGroups, GROUPS, recentIds, RECENT_KEY } from './game-catalog.mjs?v=2';
import { gameStore } from './game-storage.mjs';
import { element, readIndex } from './collections.js?v=8';

const categories = new Map(GROUPS);

function gameTile(game) {
  const tile = element('div', 'game-tile');
  const play = element('a', 'game-card');
  play.href = game.url;
  play.setAttribute('aria-label', '玩' + game.title);
  const picture = element('div', 'game-cover');
  const image = new Image(720, 440);
  Object.assign(image, { alt: '', loading: 'lazy', decoding: 'async', src: game.cover });
  picture.append(image);
  const body = element('div', 'game-card-body');
  body.append(element('h3', '', game.title), element('p', '', categories.get(game.category) || '更多游戏'));
  play.append(picture, body);

  // Keep the disclosure outside the play link so taps never launch a game by mistake.
  const help = element('details', 'game-help');
  const summary = element('summary', '', '玩法');
  summary.setAttribute('aria-label', game.title + '玩法');
  help.append(summary, element('p', '', game.description), element('p', '', game.controls));
  tile.append(play, help);
  return tile;
}

export async function initGames() {
  const grid = document.querySelector('[data-game-catalog]');
  const bar = document.querySelector('.arcade-bar');
  const filters = bar.querySelector('.game-filters');
  const clear = bar.querySelector('#clear-recent');
  const games = homeGames(await readIndex('/games.json'));
  const tiles = new Map(games.map(game => [game.id, gameTile(game)]));
  const groups = [
    { id: '', title: '全部', games },
    ...gameGroups(games),
    { id: 'recent', title: '最近玩过', games: [] }
  ];
  const recent = groups.at(-1);
  for (const group of groups) {
    const button = element('button');
    button.type = 'button';
    button.dataset.category = group.id;
    button.setAttribute('aria-label', group.title);
    const label = element('span', '', group.title.replace('与', ''));
    if (group === recent) {
      label.textContent = '最近';
      label.append(element('span', 'recent-suffix', '玩过'));
    }
    const count = element('small', '', String(group.games.length));
    button.append(label, count);
    button.addEventListener('click', () => select(group));
    filters.append(button);
    group.button = button;
  }

  function select(group) {
    // Switching filters should not add a stack of back-button stops.
    const hash = group.id ? '#arcade?category=' + group.id : '#arcade';
    history.replaceState(history.state, '', hash);
    show(hash);
  }

  function show(hash) {
    const [section, query] = hash.split('?');
    if (section !== '#arcade') return;
    const category = new URLSearchParams(query).get('category');
    const group = groups.find(item => item.id === category && item.games.length) || groups[0];
    for (const item of groups) item.button.setAttribute('aria-pressed', String(item === group));
    clear.hidden = group !== recent;
    grid.replaceChildren(...group.games.map(game => tiles.get(game.id)));
  }

  function refreshRecent() {
    recent.games = recentIds(gameStore.get(RECENT_KEY))
      .map(id => games.find(game => game.id === id)).filter(Boolean);
    recent.button.hidden = !recent.games.length;
    recent.button.querySelector('small').textContent = String(recent.games.length);
  }

  clear.addEventListener('click', () => {
    gameStore.set(RECENT_KEY, '[]');
    refreshRecent();
    select(groups[0]);
    groups[0].button.focus({ preventScroll: true });
  });
  function syncHistory() {
    refreshRecent();
    show(location.hash);
  }
  window.addEventListener('pageshow', syncHistory);
  window.addEventListener('storage', event => {
    if (!event.key || event.key === RECENT_KEY) syncHistory();
  });
  refreshRecent();
  bar.hidden = false;
  grid.setAttribute('aria-busy', 'false');
  return show;
}
