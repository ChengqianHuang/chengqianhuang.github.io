const notebook = document.getElementById('notes');
const filters = notebook.querySelector('.note-series');
const list = notebook.querySelector('.note-list');

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function heading(entry, row) {
  const topic = element('span', 'note-topic', entry.topic || entry.series);
  const title = element('span', 'note-title', entry.title.replaceAll('\n', ''));
  const meta = element('span', 'note-byline');
  const date = element('time', '', entry.date.replaceAll('-', '.'));
  date.dateTime = entry.date;
  if (entry.author) meta.append(element('span', '', entry.author));
  meta.append(date);
  row.append(topic, title, meta);
}

function renderPost(post) {
  const link = element('a', 'note-row entry');
  link.href = '/post.html?post=' + encodeURIComponent(post.file);
  if (post.summary) link.title = post.summary;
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

// Keep the same nodes when switching topics, including any open demo.
export function showNotes(hash) {
  const current = [...filters.children].find(link => link.hash === hash) || filters.firstElementChild;
  if (!current) return;
  for (const link of filters.children) {
    if (link === current) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  for (const row of list.children) {
    row.hidden = Boolean(current.dataset.series && row.dataset.series !== current.dataset.series);
  }
  if (!hash.startsWith('#note-')) return;
  const item = document.getElementById(hash.slice(1));
  if (!item?.matches('#notes details.note-row')) return;
  item.open = true;
  const summary = item.querySelector('summary');
  summary.focus({ preventScroll: true });
  if (item !== list.firstElementChild) summary.scrollIntoView({ block: 'start', behavior: 'instant' });
}

async function readIndex(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(path + ' HTTP ' + response.status);
  const entries = await response.json();
  if (!Array.isArray(entries)) throw new Error('Invalid index: ' + path);
  return entries;
}

export async function loadNotes() {
  try {
    // A failed index should never make the other collection disappear.
    const results = await Promise.allSettled([readIndex('notes.json'), readIndex('posts.json')]);
    const entries = results.flatMap(result => result.value ?? []);
    entries.sort((a, b) => b.date.localeCompare(a.date));
    list.replaceChildren();
    const series = new Set();
    for (const entry of entries) {
      const row = entry.file ? renderPost(entry) : renderNote(entry);
      row.dataset.series = entry.series || '随笔';
      series.add(row.dataset.series);
      list.append(row);
    }
    if (results.some(result => result.status === 'rejected')) {
      notebook.append(element('p', 'note-error', entries.length
        ? '部分笔记加载失败，请刷新重试。' : '笔记加载失败，请刷新重试。'));
    } else if (!entries.length) {
      list.textContent = '暂无笔记。';
    }
    if (!entries.length) return;

    for (const name of ['', ...series]) {
      const link = element('a', '', name || '全部');
      link.href = name ? '#notes/' + encodeURIComponent(name) : '#notes';
      link.dataset.series = name;
      filters.append(link);
    }
    filters.hidden = series.size < 2;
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
