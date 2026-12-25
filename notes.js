import { element, readIndex, buildTopics, selectTopic } from './collections.js';

const notebook = document.getElementById('notes');
const filters = notebook.querySelector('.note-series');
const list = notebook.querySelector('.note-list');

const search = notebook.querySelector('.note-search');
const input = search.querySelector('input');
const clear = search.querySelector('button');
const status = search.querySelector('[role="status"]');
const empty = notebook.querySelector('.no-matches');
const searchText = new Map();

function heading(entry, row) {
  const topic = element('span', 'note-topic', entry.topic || entry.series);
  const title = element('span', 'note-title', entry.title.replaceAll('\n', ''));
  const meta = element('span', 'note-byline');
  const date = element('time', '', entry.date.replaceAll('-', '.'));
  date.dateTime = entry.date;
  if (entry.author) meta.append(element('span', '', entry.author));
  meta.append(date);
  const intro = element('span', 'note-intro');
  intro.append(title);
  if (entry.summary) intro.append(element('span', 'excerpt', entry.summary));
  meta.prepend(topic);
  row.append(meta, intro);
}

function renderPost(post) {
  const link = element('a', 'note-row entry');
  link.href = '/post.html?post=' + encodeURIComponent(post.file);
  heading(post, link);
  return link;
}

function renderNote(note) {
  const item = element('details', 'note-row');
  item.id = 'note-' + note.id;
  const body = element('div', 'note-body');
  const text = element('div', 'note-text');
  const summary = element('summary');
  heading(note, summary);
  item.append(summary);
  for (const paragraph of note.paragraphs) text.append(element('p', '', paragraph));

  const links = element('div', 'note-links');
  for (const link of note.links || []) {
    const url = new URL(link.href, location.href);
    if (!['https:', 'http:'].includes(url.protocol)) continue;
    const a = element('a', '', link.label);
    a.href = url.href;
    links.append(a);
  }
  const permalink = element('a', 'note-permalink', '笔记链接');
  permalink.href = '#' + item.id;
  if (navigator.clipboard?.writeText) {
    permalink.textContent = '复制链接';
    permalink.setAttribute('aria-live', 'polite');
    let reset;
    permalink.addEventListener('click', async event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      try {
        await navigator.clipboard.writeText(permalink.href);
        permalink.textContent = '已复制';
        clearTimeout(reset);
        reset = setTimeout(() => { permalink.textContent = '复制链接'; }, 1800);
      } catch {
        location.hash = item.id;
        permalink.textContent = '可复制地址栏链接';
      }
    });
  }
  links.append(permalink);
  text.append(links);
  body.append(text);

  if (note.demo && /^[a-z0-9-]+$/.test(note.demo)) {
    // A closed notebook should not run the interactive replay in the background.
    item.addEventListener('toggle', () => {
      if (!item.open || body.querySelector('iframe')) return;
      const frame = element('iframe', 'note-demo');
      frame.title = note.topic + '演示';
      frame.src = '/post-assets/' + note.demo + '/index.html';
      body.append(frame);
    });
  }
  item.append(body);
  item.addEventListener('toggle', () => {
    if (!item.open && location.hash === '#' + item.id) {
      history.replaceState(null, '', '#notes');
    }
  });
  return item;
}

function normalize(text) {
  return text.normalize('NFKC').toLowerCase();
}

function queryString(value) {
  return value ? '?q=' + encodeURIComponent(value) : '';
}

// Keep the same nodes when switching topics, including any open demo.
export function showNotes(hash) {
  if (!filters.firstElementChild) return;
  const [path, query] = hash.split('?');
  const value = path.startsWith('#notes') ? new URLSearchParams(query).get('q') || '' : '';
  if (input.value !== value) input.value = value;
  clear.hidden = !value;
  const selected = selectTopic(filters, path, queryString(value));
  const terms = normalize(value).split(/\s+/).filter(Boolean);
  // Count matches across topics so readers know where else to look.
  const matches = new Map([['', 0]]);
  for (const [row, text] of searchText) {
    const series = row.dataset.series;
    const found = terms.every(term => text.includes(term));
    row.hidden = !found || Boolean(selected && series !== selected);
    if (found) {
      matches.set('', matches.get('') + 1);
      matches.set(series, (matches.get(series) || 0) + 1);
    }
  }
  for (const link of filters.children) {
    link.querySelector('small').textContent = matches.get(link.dataset.series) || 0;
  }
  const count = matches.get(selected) || 0;
  status.textContent = count + ' 篇';
  empty.hidden = count !== 0;
  if (!path.startsWith('#note-')) return;
  const item = document.getElementById(path.slice(1));
  if (!item?.matches('#notes details.note-row')) return;
  item.open = true;
  const summary = item.querySelector('summary');
  summary.focus({ preventScroll: true });
  if (item !== list.firstElementChild) summary.scrollIntoView({ block: 'start', behavior: 'instant' });
}

function searchNotes() {
  const path = filters.querySelector('[aria-current]').dataset.path;
  history.replaceState(null, '', path + queryString(input.value));
  showNotes(location.hash);
}

input.addEventListener('input', searchNotes);
clear.addEventListener('click', () => {
  input.value = '';
  searchNotes();
  input.focus();
});
input.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (event.isComposing) {
    event.stopPropagation();
  } else if (input.value) {
    event.preventDefault();
    event.stopPropagation();
    clear.click();
  }
});

export async function loadNotes() {
  try {
    // A failed index should never make the other collection disappear.
    const results = await Promise.allSettled([readIndex('notes.json'), readIndex('posts.json')]);
    const entries = results.flatMap(result => result.value ?? []);
    entries.sort((a, b) => b.date.localeCompare(a.date));
    list.replaceChildren();
    const series = [];
    for (const entry of entries) {
      const row = entry.file ? renderPost(entry) : renderNote(entry);
      row.dataset.series = entry.series || '随笔';
      series.push(row.dataset.series);
      searchText.set(row, normalize([
        row.dataset.series, entry.topic, entry.title.replaceAll('\n', ''), entry.summary, entry.author,
        ...(entry.paragraphs || [])
      ].join(' ')));
      list.append(row);
    }
    if (results.some(result => result.status === 'rejected')) {
      notebook.append(element('p', 'note-error', entries.length
        ? '部分笔记加载失败，请刷新重试。' : '笔记加载失败，请刷新重试。'));
    } else if (!entries.length) {
      list.textContent = '暂无笔记。';
    }
    if (!entries.length) return;

    buildTopics(filters, series);
    search.hidden = false;
    const latest = document.querySelector('.latest');
    const first = list.firstElementChild;
    latest.href = first.getAttribute('href') || '#' + first.id;
    latest.querySelector('.latest-title').textContent = first.querySelector('.note-title').textContent;
    latest.hidden = false;
    showNotes(location.hash);
  } catch (error) {
    list.textContent = '笔记加载失败，请刷新重试。';
    console.error(error);
  } finally {
    notebook.setAttribute('aria-busy', 'false');
  }
}
