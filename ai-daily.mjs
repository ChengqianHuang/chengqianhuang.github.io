export function issueTitle(date) {
  return '每日AI要闻-' + date.replaceAll('-', '');
}

// Group by the issue date, keeping editorial order regardless of source dates.
export function dailyIssues(stories, source = '') {
  const days = new Map();
  for (const story of stories) {
    if (source && story.source !== source) continue;
    if (!days.has(story.date)) days.set(story.date, []);
    days.get(story.date).push(story);
  }
  return [...days].sort(([a], [b]) => b.localeCompare(a))
    .map(([date, items]) => ({ date, items }));
}

export function issuePath(date, source = '') {
  return '#ai-news/' + (source ? encodeURIComponent(source) + '/' : '') + date;
}

export function selectIssue(stories, hash) {
  // Keep #ai-news/OpenAI working, and let an issue link include a source.
  const [, first, second] = hash.split('/');
  const source = stories.find(s => encodeURIComponent(s.source) === first)?.source || '';
  const requested = source ? second : first;
  const issues = dailyIssues(stories, source);
  const index = Math.max(0, issues.findIndex(issue => issue.date === requested));
  return { source, issues, index };
}
