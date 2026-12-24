// 第一篇在首页直接展开。其余笔记按需阅读，共用可分享的段落地址。
(async () => {
  const notebook = document.getElementById('notes');

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function renderNote(note, lead) {
    const item = element(lead ? 'div' : 'details', lead ? 'note-lead' : 'note-row');
    item.id = 'note-' + note.id;
    const body = element('div', 'note-body');
    const text = element('div', 'note-text');
    const meta = element('div', 'note-meta');
    const date = element('time', '', note.date.replaceAll('-', '.'));
    date.dateTime = note.date;
    if (lead) {
      meta.append(element('span', 'note-label', '开发笔记'), element('span', '', note.topic));
    } else {
      const summary = element('summary');
      summary.append(element('span', 'note-topic', note.topic), element('span', '', note.title));
      item.append(summary);
    }
    meta.append(date, element('span', '', note.author));
    text.append(meta);
    if (lead) text.append(element('h1', '', note.title));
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
      const frame = element('iframe', 'note-demo');
      frame.title = note.topic + '演示';
      frame.loading = lead ? 'eager' : 'lazy';
      frame.src = '/post-assets/' + note.demo + '/index.html';
      body.append(frame);
    }
    item.append(body);
    return item;
  }

  function openNote() {
    if (!location.hash.startsWith('#note-')) return;
    const item = document.getElementById(location.hash.slice(1));
    if (!item || !notebook.contains(item)) return;
    const archive = item.closest('.note-archive');
    if (archive) archive.open = true;
    if (item.tagName === 'DETAILS') item.open = true;
    item.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  try {
    const res = await fetch('notes.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const notes = await res.json();
    if (!notes.length) {
      notebook.hidden = true;
      return;
    }
    const items = notes.map((note, index) => renderNote(note, index === 0));
    notebook.replaceChildren(...items.slice(0, 4));
    if (items.length > 4) {
      const archive = element('details', 'note-archive');
      archive.append(element('summary', '', '更早的笔记'), ...items.slice(4));
      notebook.append(archive);
    }
    openNote();
    window.addEventListener('hashchange', openNote);
  } catch (error) {
    notebook.textContent = '笔记加载失败，请刷新重试。';
    console.error(error);
  } finally {
    notebook.setAttribute('aria-busy', 'false');
  }
})();
