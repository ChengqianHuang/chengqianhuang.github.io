export function issueTitle(date) {
  return '每日AI要闻-' + date.replaceAll('-', '');
}

// Group by the issue date, keeping editorial order regardless of source dates.
export function dailyIssues(stories) {
  const days = new Map();
  for (const story of stories) {
    if (!days.has(story.date)) days.set(story.date, []);
    days.get(story.date).push(story);
  }
  return [...days].sort(([a], [b]) => b.localeCompare(a))
    .map(([date, items]) => ({ date, items }));
}

export function issuePath(date) {
  return '#ai-news/' + date;
}

export function issueIndex(issues, hash) {
  // Older links may have a source before the date.
  const date = hash.split('/').at(-1);
  return Math.max(0, issues.findIndex(issue => issue.date === date));
}
