import { dailyIssues, issueIndex, issuePath, issueTitle } from './ai-daily.mjs?v=3';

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

const controls = document.querySelector('.issue-controls');
const dayPicker = controls.querySelector('.issue-picker');
const dates = controls.querySelector('.issue-dates');
const news = document.querySelector('.news-list');
let issues = [];

function storyLink(story) {
  const link = externalLink(story.url, 'story');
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

const monthTitle = dates.querySelector('strong');
const [earlier, later] = dates.querySelectorAll('button');
const days = dates.querySelector('.issue-days');
const counts = new Map();
let months = [];

function buildDates() {
  for (const {date, items} of issues) {
    counts.set(date, items.length);
    dayPicker.add(new Option(date.replaceAll('-', '.') + ' · ' + items.length + ' 条', date));
  }
  // Skip months without a published issue. Browsing leaves the article in place.
  months = [...new Set(issues.map(issue => issue.date.slice(0, 7)))];
  function browse(step) {
    showMonth(months[months.indexOf(days.dataset.month) + step]);
    const button = step > 0 ? earlier : later;
    if (button.disabled) (step > 0 ? later : earlier).focus({preventScroll: true});
  }
  earlier.onclick = () => browse(1);
  later.onclick = () => browse(-1);
  // An adjacent day can link to the already open issue, without a hashchange.
  days.addEventListener('click', event => {
    const link = event.target.closest('a.adjacent');
    if (link?.hash !== location.hash || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showNews(location.hash);
  });
}

function showMonth(month) {
  if (days.dataset.month !== month) {
    const [year, number] = month.split('-').map(Number);
    monthTitle.textContent = year + ' 年 ' + number + ' 月';
    earlier.disabled = month === months.at(-1);
    later.disabled = month === months[0];
    days.dataset.month = month;
    days.replaceChildren();

    // Monday first. Use UTC throughout so the grid never shifts with local time.
    const first = new Date(Date.UTC(year, number - 1, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
    const cells = Math.ceil((offset + last) / 7) * 7;
    for (let i = 0; i < cells; i++) {
      const day = new Date(Date.UTC(year, number - 1, 1 + i - offset));
      const date = day.toISOString().slice(0, 10);
      const label = String(day.getUTCDate());
      const count = counts.get(date);
      if (!count) {
        days.append(element('span', '', date.startsWith(month) ? label : ''));
        continue;
      }
      const link = element('a', date.startsWith(month) ? '' : 'adjacent');
      link.href = issuePath(date);
      link.title = date.replaceAll('-', '.') + ' · ' + count + ' 条';
      link.setAttribute('aria-label', link.title);
      const time = element('time', '', label);
      time.dateTime = date;
      link.append(time);
      days.append(link);
    }
  }
  days.querySelector('[aria-current]')?.removeAttribute('aria-current');
  days.querySelector('time[datetime="' + dayPicker.value + '"]')?.parentElement.setAttribute('aria-current', 'date');
}

export function showNews(hash) {
  if (!issues.length) return;
  const [path, query] = hash.split('?');
  const index = issueIndex(issues, path);
  const {date, items} = issues[index];
  dayPicker.value = date;
  const wasFocused = days.contains(document.activeElement);
  showMonth(date.slice(0, 7));
  if (wasFocused) days.querySelector('[aria-current]').focus({ preventScroll: true });

  const heading = element('h2', 'issue-heading');
  const permalink = element('a');
  permalink.href = issuePath(date);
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
    link.href = issuePath(issue.date);
    link.rel = rel;
    link.title = issue.date;
    pager.append(link);
  }
  news.replaceChildren(heading, list, pager);
  document.title = issueTitle(date) + ' - Chengqian Huang';
  const item = Number(new URLSearchParams(query).get('item'));
  const story = list.children[item - 1];
  if (story) {
    story.scrollIntoView({block:'start', behavior:'instant'});
    story.firstElementChild.focus({preventScroll:true});
  } else if (news.getBoundingClientRect().top < 0) {
    news.closest('.directory').scrollIntoView({block:'start', behavior:'instant'});
  }
}

export async function loadNews() {
  issues = dailyIssues(await readIndex('ai-news.json'));
  if (issues.length) {
    buildDates();
    dayPicker.addEventListener('change', () => {
      location.hash = issuePath(dayPicker.value);
    });
    controls.hidden = false;
    if (!news.closest('section').hidden) showNews(location.hash);
  } else {
    news.textContent = '暂无日报。';
  }
  news.setAttribute('aria-busy', 'false');
}
