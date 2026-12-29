import { dailyIssues, issuePath, issueTitle, selectIssue } from './ai-daily.mjs?v=2';

// Shared helpers for the homepage directories.
export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export async function readIndex(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(path + ' HTTP ' + response.status);
  const entries = await response.json();
  if (!Array.isArray(entries)) throw new Error('Invalid index: ' + path);
  return entries;
}

export function buildTopics(nav, names) {
  const base = '#' + nav.closest('section').id;
  const counts = new Map([['', names.length]]);
  for (const name of names) counts.set(name, (counts.get(name) || 0) + 1);
  for (const [name, count] of counts) {
    const link = element('a');
    link.dataset.series = name;
    link.dataset.path = name ? base + '/' + encodeURIComponent(name) : base;
    link.href = link.dataset.path;
    link.append(element('span', '', name || '全部'), element('small', '', String(count)));
    nav.append(link);
  }
  nav.hidden = counts.size < 3;
}

export function selectTopic(nav, path, query = '') {
  const current = [...nav.children].find(link => link.dataset.path === path) || nav.firstElementChild;
  // A sticky filter may be clicked halfway down a long list.
  if (current && !current.hasAttribute('aria-current') && nav.closest('.directory').getBoundingClientRect().top < 0) {
    nav.closest('.directory').scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  for (const link of nav.children) {
    link.href = link.dataset.path + query;
    if (link === current) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  return current?.dataset.series;
}

function externalLink(href, className, text) {
  const url = new URL(href);
  if (url.protocol !== 'https:') throw new Error('Expected HTTPS URL');
  const link = element('a', className, text);
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

export async function loadProjects() {
  const list = document.querySelector('.project-list');
  const projects = await readIndex('projects.json');
  const rows = projects.map(project => {
    const item = element('article', 'project');
    const icon = element('img');
    icon.src = 'project-icons/' + encodeURIComponent(project.repo) + '.svg';
    icon.alt = '';
    icon.width = icon.height = 56;
    const intro = element('div');
    const heading = element('h2');
    const repo = externalLink('https://github.com/ChengqianHuang/' + encodeURIComponent(project.repo), 'repo', project.repo);
    heading.append(repo);
    intro.append(heading, element('p', '', project.summary));
    if (project.post) {
      const post = element('a', 'project-post', '开发笔记 →');
      post.href = '/writing/' + encodeURIComponent(project.post) + '/';
      post.setAttribute('aria-label', project.repo + ' 开发笔记');
      intro.append(post);
    }
    item.append(icon, intro);
    return item;
  });
  list.replaceChildren(...rows);
  list.setAttribute('aria-busy', 'false');
}

const controls = document.querySelector('.issue-controls');
const sourcePicker = controls.querySelector('.news-source');
const dayPicker = controls.querySelector('.issue-picker');
const dates = controls.querySelector('.issue-dates');
const news = document.querySelector('.news-list');
let stories = [];

function storyLink(story) {
  const link = externalLink(story.url, 'story');
  link.dataset.source = story.source;
  const meta = element('span', 'story-meta');
  const published = story.published || story.date;
  const time = element('time', '', published.replaceAll('-', '.'));
  time.dateTime = published;
  meta.append(element('span', '', story.source + ' ↗'), time);
  link.append(element('strong', '', story.title), element('span', 'story-summary', story.summary), meta);
  const item = element('li');
  item.append(link);
  return item;
}

function buildDates(issues, source) {
  dates.replaceChildren();
  dayPicker.replaceChildren();
  for (const {date, items} of issues) {
    const link = element('a');
    link.href = issuePath(date, source);
    const time = element('time', '', date.replaceAll('-', '.'));
    time.dateTime = date;
    link.append(time, element('small', '', items.length + ' 条'));
    dates.append(link);
    dayPicker.add(new Option(date.replaceAll('-', '.') + ' · ' + items.length + ' 条', date));
  }
}

export function showNews(hash) {
  if (!stories.length) return;
  const {source, issues, index} = selectIssue(stories, hash);
  const {date, items} = issues[index];
  // Keep focus on the date links when paging within the same source.
  if (dates.dataset.source !== source) {
    buildDates(issues, source);
    dates.dataset.source = source;
  }
  sourcePicker.value = source;
  dayPicker.value = date;
  dates.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const active = dates.children[index];
  active.setAttribute('aria-current', 'date');
  if (dates.clientHeight && (active.offsetTop < dates.scrollTop ||
      active.offsetTop + active.offsetHeight > dates.scrollTop + dates.clientHeight)) {
    dates.scrollTop = active.offsetTop;
  }

  const heading = element('h2', 'issue-heading');
  const permalink = element('a');
  permalink.href = issuePath(date, source);
  const time = element('time', '', issueTitle(date));
  time.dateTime = date;
  permalink.append(time);
  heading.append(permalink);
  const list = element('ol', 'issue-stories');
  list.append(...items.map(storyLink));
  const pager = element('nav', 'issue-pager');
  pager.setAttribute('aria-label', '翻阅日报');
  for (const [issue, rel, label] of [
    [issues[index+1], 'prev', '← 上一期'],
    [issues[index-1], 'next', '下一期 →']
  ]) {
    if (!issue) continue;
    const link = element('a', '', label);
    link.href = issuePath(issue.date, source);
    link.rel = rel;
    link.title = issue.date;
    pager.append(link);
  }
  news.replaceChildren(heading, list, pager);
  document.title = issueTitle(date) + (source ? ' · ' + source : '') + ' - Chengqian Huang';
  if (news.getBoundingClientRect().top < 0) {
    news.closest('.directory').scrollIntoView({block:'start', behavior:'instant'});
  }
}

export async function loadNews() {
  stories = await readIndex('ai-news.json');
  if (stories.length) {
    const names = [...new Set(stories.map(item => item.source))];
    sourcePicker.add(new Option('全部来源', ''));
    for (const name of names) sourcePicker.add(new Option(name, name));
    sourcePicker.hidden = names.length < 2;
    sourcePicker.addEventListener('change', () => {
      const source = sourcePicker.value;
      const issues = dailyIssues(stories, source);
      const current = issues.find(issue => issue.date === dayPicker.value);
      location.hash = issuePath((current || issues[0]).date, source);
    });
    dayPicker.addEventListener('change', () => {
      location.hash = issuePath(dayPicker.value, sourcePicker.value);
    });
    controls.hidden = false;
    if (!news.closest('section').hidden) showNews(location.hash);
  } else {
    news.textContent = '暂无日报。';
  }
  news.setAttribute('aria-busy', 'false');
}
