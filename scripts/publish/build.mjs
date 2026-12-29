import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import assert from 'node:assert/strict';
import { Marked } from 'marked';
import hljs from 'highlight.js';
import { dailyIssues, issuePath, issueTitle } from '../../ai-daily.mjs';

process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
const origin = 'https://chengqianhuang.github.io';
const read = file => readFileSync(file, 'utf8');
const data = file => JSON.parse(read(file));
const esc = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');
const join = (rows, fn) => rows.map(fn).join('\n');
const newest = (a,b) => b.date.localeCompare(a.date);
const entries = [...data('notes.json'), ...data('posts.json')].sort(newest);
const news = data('ai-news.json');
const sources = new Set();
for (const story of news) {
  for (const value of [story.date, story.published]) {
    assert(/^\d{4}-\d{2}-\d{2}$/.test(value) &&
      new Date(value).toISOString().slice(0,10) === value, 'Invalid news date: ' + value);
  }
  assert(story.published <= story.date, 'Source postdates issue: ' + story.title);
  assert([story.title, story.summary, story.source].every(s => typeof s === 'string' && s.trim()));
  const link = new URL(story.url);
  assert(link.protocol === 'https:' && !sources.has(link.href), 'Invalid or repeated URL: ' + story.url);
  sources.add(link.href);
}
const issues = dailyIssues(news);
const home = read('index.html');
const paths = new Set();
const url = entry => '/writing/' + (entry.file || entry.id) + '/';
const date = item => '<time datetime="'+item.date+'">'+item.date.replaceAll('-', '.')+'</time>';
const changes = [];
function emit(file, content) {
  content = content.replace(/[ \t]+$/gm, '');
  if (existsSync(file) && read(file) === content) return;
  changes.push(file);
  if (process.argv.includes('--check')) return;
  mkdirSync(dirname(file), {recursive:true});
  writeFileSync(file, content);
}

// Code blocks are highlighted once at publication. Markdown is reviewed repository content.
const md = new Marked({renderer: {
  code({text,lang}) {
    const language = (lang || '').split(/\s/)[0];
    const html = language && hljs.getLanguage(language)
      ? hljs.highlight(text,{language}).value : esc(text);
    return '<pre><code>'+html+'</code></pre>\n';
  }
}});
function longText(entry) {
  const raw = read('posts/'+entry.file+'.md');
  const [,head,body] = raw.match(/^---\r?\n([\s\S]+?)\r?\n---\r?\n([\s\S]*)$/);
  for (const key of ['title','date','author']) {
    if (entry[key]) assert(head.split(/\r?\n/).includes(key+': '+entry[key]), entry.file+' '+key);
  }
  const html = md.parse(body).replace(/(src|href)="post-assets\//g,'$1="/post-assets/');
  for (const [,id] of html.matchAll(/href="#([^"]+)"/g)) {
    assert(html.includes('id="'+id+'"'), entry.file+' missing anchor '+id);
  }
  return html;
}
function shortText(entry) {
  const parts = entry.paragraphs.map(text => '<p>'+esc(text)+'</p>');
  if (entry.demo) {
    assert(/^[a-z0-9-]+$/.test(entry.demo) && existsSync('post-assets/'+entry.demo+'/index.html'));
    const frame = '<iframe class="note-demo" data-demo="'+entry.demo+'" loading="lazy" title="'+esc(entry.topic)+'演示" src="/post-assets/'+entry.demo+'/index.html"></iframe>';
    parts.splice(2,0,frame);
  }
  return parts.join('\n')+'\n<div class="references">'+join(entry.links || [], link => {
    assert(/^(https:\/\/|\/(?!\/))/.test(link.href));
    return '<a href="'+esc(link.href)+'">'+esc(link.label)+'</a>';
  })+'</div>';
}
const init = home.match(/<script>[\s\S]*?<\/script>/)[0];
const toggle = home.match(/<button type="button" id="theme-toggle"[\s\S]*?<\/button>/)[0];
function page(path, title, description, body, type='website') {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} · Chengqian Huang</title>
  <link rel="icon" href="/pelican-icon.png" type="image/png" sizes="32x32">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${origin+path}">
  <link rel="alternate" type="application/rss+xml" title="Chengqian Huang · 笔记" href="/feed.xml">
  <meta property="og:type" content="${type}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${origin+path}">
  ${init}
  <link rel="stylesheet" href="/style.css?v=5">
  <link rel="stylesheet" href="/reading.css?v=1">
</head>
<body class="reading">
  <div id="progress-bar" aria-hidden="true"></div>
  <header class="reading-head"><a href="/">Chengqian Huang</a><a href="/#notes">笔记</a><a href="/writing/">存档</a>${toggle}</header>
  <main>${body}</main>
  <footer><a href="/">回首页</a><a href="/feed.xml">RSS 订阅</a><a href="https://github.com/ChengqianHuang/chengqianhuang.github.io/issues">勘误</a></footer>
  <button id="back-to-top" type="button" aria-label="返回顶部">↑</button>
  <script src="/theme.js?v=2"></script>
  <script src="/scroll.js?v=3"></script>
</body>
</html>
`;
}
function neighbor(entry, rel, label) {
  return entry ? `<a rel="${rel}" href="${url(entry)}"><small>${label}</small>${esc(entry.title)}</a>` : '';
}
for (const [i,entry] of entries.entries()) {
  const slug = entry.id || entry.file;
  assert(slug && /^[a-z0-9_-]+$/i.test(slug) && !paths.has(url(entry)), 'Invalid or duplicate slug: '+slug);
  paths.add(url(entry));
  const content = entry.file ? longText(entry) : shortText(entry);
  const article = `<article id="content">
    <div class="byline"><a href="/#notes/${encodeURIComponent(entry.series || '随笔')}">${esc(entry.series || '随笔')}</a> · ${date(entry)}${entry.author ? ' · '+esc(entry.author) : ''}</div>
    <h1>${esc(entry.title)}</h1>
    ${content}
  </article>
  <nav class="neighbors" aria-label="相邻笔记">
    ${neighbor(entries[i+1],'prev','← 更早')}
    ${neighbor(entries[i-1],'next','较新 →')}
  </nav>`;
  emit(url(entry).slice(1)+'index.html',page(url(entry),entry.title,entry.summary || entry.title,article,'article'));
}
const months = Map.groupBy(entries,e=>e.date.slice(0,7));
const archive = '<h1>笔记存档</h1>'+join([...months],([month,items]) =>
  '<h2>'+month.replace('-',' 年 ')+' 月</h2>'+join(items,e=>
    `<a class="archive-item" href="${url(e)}"><time datetime="${e.date}">${e.date.slice(-2)} 日</time>${esc(e.title)}<small>${esc(e.series || '随笔')}</small></a>`));
emit('writing/index.html',page('/writing/','笔记存档','按月份浏览所有笔记。',archive));
emit('feed.xml',`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Chengqian Huang · 笔记</title><link>${origin}/</link>
<description>游戏开发、Agent 插件和建站手记</description><language>zh-CN</language>
<atom:link rel="self" href="${origin}/feed.xml" type="application/rss+xml"/>
${join(entries,e=>`<item>
<title>${esc(e.title)}</title><link>${origin+url(e)}</link><guid>${origin+url(e)}</guid>
<pubDate>${new Date(e.date+'T00:00:00+08:00').toUTCString()}</pubDate>
<description>${esc(e.summary || e.title)}</description></item>`)}
</channel></rss>
`);
emit('sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${join(['/','/writing/',...paths,'/games.html','/pelican.html','/about.html'],path=>'<url><loc>'+origin+path+'</loc></url>')}
</urlset>
`);

// Keep the illustrated gallery link independent of the order of new submissions.
const illustrations = [
  'gemini-hydrogen-medium-antigravity-2026-12-24-animated-01',
  'qwen4-max-workbuddy-2026-12-24-animated-01',
  'gemini-helium-medium-antigravity-2026-12-24-animated-01'
];
const journal = `<!-- journal:start -->
      <div class="journal">
        <div class="column-head"><h2>最近的笔记</h2><a href="/writing/">按月存档 ↗</a></div>
${join(entries.slice(0,5), e=>`        <a class="dispatch" href="${url(e)}">
          <div>${date(e)}<span>${esc(e.series || '随笔')}</span></div>
          <h3>${esc(e.title)}</h3><p>${esc(e.summary || '')}</p>
        </a>`)}
        <a class="browse" href="#notes">全部笔记与专题 →</a>
      </div>
      <aside>
        <div class="column-head"><h2>AI 日报</h2><a href="#ai-news">全部日报 →</a></div>
${join(issues.slice(0,3), issue => `        <a class="brief" href="${issuePath(issue.date)}">
          <time datetime="${issue.date}">${issueTitle(issue.date)}</time><span>${issue.items.length} 条</span>
        </a>`)}
        <a class="sketches" href="#pelican-preview"><div class="column-head"><h2>鹈鹕测试</h2><span>打开画廊 →</span></div>
          <div class="triptych">${join(illustrations,id=>{
            const e=data('pelican-results/'+id+'.json');
            assert(existsSync(e.poster.path));
            return '<img loading="lazy" src="/'+esc(e.poster.path)+'" alt="'+esc(e.model.name)+' / '+esc(e.harness.name)+'">';
          })}</div>
        </a>
      </aside>
      <!-- journal:end -->`;
const markers=/<!-- journal:start -->[\s\S]*?<!-- journal:end -->/;
assert(markers.test(home));
emit('index.html', home.replace(markers,()=>journal));
if (changes.length && process.argv.includes('--check')) throw Error('Run npm run build --prefix scripts/publish: '+changes.join(', '));
console.log(entries.length+' notes, '+changes.length+' files updated.');
