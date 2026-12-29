import { element, readIndex, buildTopics, selectTopic } from './collections.js?v=5';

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
  link.href = '/writing/' + encodeURIComponent(post.file) + '/';
  heading(post, link);
  return link;
}

function normalize(text) {
  return text.normalize('NFKC').toLowerCase();
}

function queryString(value) {
  return value ? '?q=' + encodeURIComponent(value) : '';
}

// Old #note- links now open the complete article.
export function showNotes(hash) {
  if (!filters.firstElementChild) return;
  const [path, query] = hash.split('?');
  if (path.startsWith('#note-')) {
    const slug = path.slice(6);
    if (slug === 'wrong-reply') return location.replace('/writing/dsh-lark/#ownership-experiment');
    const article = document.getElementById('note-' + slug);
    if (article?.matches('#notes .entry')) return location.replace(article.href);
  }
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
    const entries = await readIndex('posts.json');
    entries.sort((a, b) => b.date.localeCompare(a.date));
    list.replaceChildren();
    const series = [];
    for (const entry of entries) {
      const row = renderPost(entry);
      row.id = 'note-' + entry.file;
      row.dataset.series = entry.series || '随笔';
      series.push(row.dataset.series);
      searchText.set(row, normalize([
        row.dataset.series, entry.topic, entry.title.replaceAll('\n', ''), entry.summary, entry.author,
        entry.keywords
      ].join(' ')));
      list.append(row);
    }
    if (!entries.length) {
      list.textContent = '暂无笔记。';
      return;
    }

    buildTopics(filters, series);
    search.hidden = false;
    showNotes(location.hash);
  } catch (error) {
    list.textContent = '笔记加载失败，请刷新重试。';
    console.error(error);
  } finally {
    notebook.setAttribute('aria-busy', 'false');
  }
}
