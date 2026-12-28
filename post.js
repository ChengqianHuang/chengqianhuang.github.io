// Preserve legacy Markdown URLs, including links to a particular experiment.
const file = new URLSearchParams(location.search).get('post') || '';
const match = file.match(/^([A-Za-z0-9_-]+)(?:\.md)?$/);
if (match) location.replace('/writing/' + match[1] + '/' + location.hash);
