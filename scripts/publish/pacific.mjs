import assert from 'node:assert/strict';

const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone:'America/Los_Angeles', year:'numeric', month:'2-digit', day:'2-digit'
});
export function validDay(day) {
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day;
}

// Keep date-only announcements on their stated day. Never invent a midnight UTC timestamp.
export function pacificDay(value) {
  if (validDay(value)) return value;
  assert(typeof value === 'string' && validDay(value.slice(0,10)) &&
    /^T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/.test(value.slice(10)) &&
    Number.isFinite(Date.parse(value)), 'Expected ISO date or timestamp with timezone');
  return calendar.format(new Date(value));
}

export function lastClosedDay(now = new Date()) {
  const today = pacificDay(now.toISOString());
  const date = new Date(today);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0,10);
}

export function canonicalLink(raw) {
  const url = new URL(raw);
  assert(url.protocol === 'https:' && !url.username && !url.password && !url.port, 'Expected a public HTTPS source');
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  url.hostname = url.hostname.replace(/^www\./,'');
  url.pathname = url.pathname.replace(/\/+$/, '');
  return url.href;
}

export function primaryLink(raw, sources) {
  const url = new URL(canonicalLink(raw));
  const [org, project] = url.pathname.slice(1).split('/');
  if (['github.com','huggingface.co'].includes(url.hostname)) {
    return !!project && sources[url.hostname].includes(org.toLowerCase());
  }
  return sources.domains.includes(url.hostname) && url.pathname !== '/';
}

export function assembleNews(archive, sources, issues, cutoff = lastClosedDay()) {
  const urls = new Set(), titles = new Set();
  const stories = [];
  function add(story) {
    for (const key of ['title','summary','source','url']) {
      const value = story[key];
      assert(typeof value === 'string' && value.trim() && !/[\r\n]/.test(value), 'Invalid ' + key);
    }
    const href = canonicalLink(story.url);
    const title = story.title.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
    assert(!urls.has(href) && !titles.has(title), 'Repeated report: '+story.title);
    urls.add(href);
    titles.add(title);
    stories.push(story);
  }
  for (const [date,items] of issues) {
    assert(validDay(date) && date <= cutoff, 'Issue must be a closed Pacific day: ' + date);
    assert(Array.isArray(items) && items.length >= 1 && items.length <= 6, 'Expected 1–6 items');
    for (const item of items) {
      assert.deepEqual(Object.keys(item).sort(), ['published','source','summary','title','url']);
      assert(pacificDay(item.published) === date, 'Wrong Pacific day: '+item.published);
      assert(primaryLink(item.url, sources), 'Use a direct publisher URL: '+item.url);
      assert(item.title.length <= 100 && item.summary.length <= 320 && item.source.length <= 60, 'News item too long');
      add({date, published:date, source:item.source, title:item.title, summary:item.summary, url:item.url});
    }
  }
  // Only the fixed pre-migration archive may contain secondary sources.
  for (const story of archive) {
    assert(validDay(story.date) && validDay(story.published) && story.published <= story.date);
    add(story);
  }
  return stories.sort((a,b) => b.date.localeCompare(a.date));
}
