// 文章页：?post=<file> 加载 posts/<file>.md，marked 渲染 + highlight.js 代码高亮
(async () => {
  const el = document.getElementById('content');
  const params = new URLSearchParams(location.search);
  const file = params.get('post') || '';

  // 只允许字母数字、连字符、下划线，.md 后缀可省略，防路径穿越
  const m = file.match(/^([A-Za-z0-9_-]+?)(?:\.md)?$/);
  if (!m || !file) {
    el.innerHTML = '<p>无效的文章地址。</p><p><a href="/#notes">← 返回笔记</a></p>';
    return;
  }
  const mdFile = m[1] + '.md';

  try {
    const res = await fetch(`posts/${mdFile}`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const md = await res.text();
    const { meta, body } = parseFrontMatter(md);
    const html = marked.parse(body);
    const byline = [meta.date, meta.author ? `作者：${meta.author}` : '']
      .filter(Boolean).map(escapeHtml).join(' · ');
    el.innerHTML = `
      ${meta.title ? `<h1>${escapeHtml(meta.title)}</h1>` : ''}
      ${byline ? `<p class="post-meta-top">${byline}</p>` : ''}
      ${html}
      <p style="margin-top:48px"><a href="/#notes">← 返回笔记</a></p>`;
    document.title = (meta.title ? meta.title + ' - ' : '') + 'Chengqian Huang';

    // 代码高亮（CDN 加载失败时静默降级为纯文本代码块）
    if (window.hljs) {
      el.querySelectorAll('pre code').forEach(block => hljs.highlightElement(block));
    }
    // 笔记可以直达长文中的一节，初次导航时正文尚未加载。
    const target = document.getElementById(location.hash.slice(1));
    if (target && el.contains(target)) target.scrollIntoView({ behavior: 'instant' });
  } catch (err) {
    el.innerHTML = '<p>文章加载失败。</p><p><a href="/#notes">← 返回笔记</a></p>';
    console.error(err);
  }
})();

// 解析 YAML front matter（仅 key: value 简单格式）
function parseFrontMatter(md) {
  const meta = {};
  let body = md;
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (m) {
    for (const line of m[1].split('\n')) {
      const idx = line.indexOf(':');
      if (idx > 0) meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
    body = md.slice(m[0].length);
  }
  return { meta, body };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
