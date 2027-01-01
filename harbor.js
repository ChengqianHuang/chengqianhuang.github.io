import { element, readIndex } from './collections.js?v=7';
import { dailyIssues, issuePath } from './ai-daily.mjs?v=3';
import { drawShenzhen } from './shenzhen.js';
import { drawPelican } from './pelican-sprite.js';

function cover(post) {
  const frame = element('span', 'cover');
  frame.setAttribute('aria-hidden', 'true');
  if (post.file === 'shenzhen' || post.file === 'same-pelican') {
    const canvas = element('canvas', post.file);
    frame.append(canvas);
    if (post.file === 'shenzhen') {
      const observer = new ResizeObserver(() => {
        if (canvas.clientWidth) drawShenzhen(canvas, true, true);
      });
      observer.observe(canvas);
    } else {
      canvas.width = 66;
      canvas.height = 54;
      drawPelican(canvas.getContext('2d'));
    }
  } else if (['ghost-lap', 'eight-bullets'].includes(post.file)) {
    const image = new Image();
    image.alt = '';
    image.src = '/game-assets/' + (post.file === 'ghost-lap' ? 'harbor-rush.jpg' : 'chronostasis.svg');
    frame.append(image);
  } else {
    frame.classList.add('code-cover');
    frame.textContent = '</>';
  }
  return frame;
}

function preview(post) {
  const link = element('a', 'preview');
  link.href = '/writing/' + encodeURIComponent(post.file) + '/';
  const copy = element('div');
  const meta = element('div', 'meta');
  const time = element('time', '', post.date.replaceAll('-', '.'));
  time.dateTime = post.date;
  meta.append(element('span', 'series', post.series), time);
  copy.append(meta, element('h3', '', post.title));
  link.append(cover(post), copy);
  return link;
}

export function loadDigest() {
  const list = document.querySelector('.latest-list');
  readIndex('posts.json').then(posts => {
    posts.sort((a,b) => b.date.localeCompare(a.date));
    if (posts.length) list.replaceChildren(...posts.slice(0,5).map(preview));
  }).catch(console.warn).finally(() => list.setAttribute('aria-busy','false'));

  const panel = document.querySelector('.bulletin');
  const news = panel.querySelector('ol');
  readIndex('ai-news.json').then(stories => {
    const issue = dailyIssues(stories)[0];
    if (!issue) return;
    const date = panel.querySelector('time');
    date.dateTime = issue.date;
    date.textContent = issue.date.replaceAll('-', '.');
    panel.querySelector('.issue-link').href = issuePath(issue.date);
    for (const [i, story] of issue.items.slice(0,4).entries()) {
      const item = element('li');
      const a = element('a', '', story.title);
      a.href = issuePath(issue.date) + '?item=' + (i+1);
      item.append(a);
      news.append(item);
    }
  }).catch(console.warn).finally(() => {
    if (!news.children.length) news.textContent = '暂时没有可显示的新闻。';
    news.setAttribute('aria-busy','false');
  });
}
