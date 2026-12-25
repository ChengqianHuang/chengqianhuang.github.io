# chengqianhuang.github.io

个人技术博客，部署于 GitHub Pages：<https://chengqianhuang.github.io>

## 首页导航

首页默认展示深圳湾和四个栏目。点击栏目后，导航缩到页顶。再次点击当前栏目、点击站名或按 Esc 返回首页。键盘左右键可以在栏目之间移动焦点，回车或空格展开。浏览器前进和后退也可以切换栏目。

笔记、小游戏、鹈鹕测试、关于的地址分别是 `/#notes`、`/#arcade`、`/#pelican-preview`、`/#about`。原来的 `/#post-list` 仍可进入笔记。导航在 `main.js`，像素画和骑行动画在 `harbor.js`。首页的鹈鹕是装饰，不计入测试结果。

本地运行 `python3 -m http.server 8000 --bind 127.0.0.1` 后，可打开 [首页交互检查](http://127.0.0.1:8000/scripts/test_home.html) 验证导航和分享链接。

## 笔记专题

短笔记和长文在同一份列表中按日期倒序展示。同一天的内容先列短笔记，同类条目按各自索引的顺序排列。首页「最近写了」链接到列表第一条。

在 `notes.json` 或 `posts.json` 里填写专题名 `series`（例如「Agent 开发」）和具体主题 `topic`（例如「飞书接入」）。相同专题会自动归到一起，没填专题的条目归入「随笔」。点击专题即可复制地址栏里的专属链接，无需另设导航。

### 写短笔记

从做过的事里挑一个读者能试出来的现象。写清怎么复现、原因或取舍，有现成的关卡、实验记录或长文就附上链接。

在 [notes.json](notes.json) 开头加一条记录，填写唯一的短名 `id`、日期 `date`、作者 `author`、主题 `topic`、标题 `title` 和段落数组 `paragraphs`。可选的 `links` 里每条填 `label` 和 `href`。有交互示例时，`demo` 对应 `post-assets/<demo>/index.html`。

在列表中点击短笔记就地展开，展开带演示的笔记时才加载示例。分享地址是 `/#note-<id>`，发布后保留原来的 `id`。

### 写长文

1. 在 `posts/` 下新建 `your-post.md`，开头写 front matter：

   ```markdown
   ---
   title: 文章标题
   date: YYYY-MM-DD
   author: 作者名
   ---

   正文（Markdown）……
   ```

2. 在 `posts.json` 数组**开头**加一条：

   ```json
   { "title": "文章标题", "date": "YYYY-MM-DD", "author": "作者名", "series": "建站手记", "topic": "GitHub Pages", "file": "your-post" }
   ```

   `author` 可省略；填写后会显示在首页列表和文章页。

3. push 到 `main`，GitHub Pages 自动发布，约 1 分钟生效。

## 架构

- 博客与普通小游戏是纯静态 HTML/CSS/JS，无 SSG；3D 赛车在 `racing/` 独立构建，产物随仓库提交。CI 校验鹈鹕记录与赛车构建。
- 文章渲染：浏览器端 marked.js（CDN），front matter 在 `post.js` 内解析
- `.nojekyll`：跳过 GitHub Pages 的 Jekyll 处理，保证 `_` 开头文件也能被服务
- 暗色模式：CSS `prefers-color-scheme` 自动跟随系统

## 鹈鹕测试

提交图片与模型 / harness 信息前，请阅读 [PELICAN.md](PELICAN.md)。格式定义见 `schemas/`，校验器在 `scripts/validate_pelican.py`。

## 小游戏

游戏列表见 [games.html](games.html)。新增游戏与首页排版约定见 [GAMES.md](GAMES.md)，首页和完整列表共用 `games.json`。
