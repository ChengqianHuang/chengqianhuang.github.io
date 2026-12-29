# chengqianhuang.github.io

个人技术博客，部署于 GitHub Pages：<https://chengqianhuang.github.io>

## 首页导航

首页展示深圳湾、六个栏目、近期笔记、AI 日报和鹈鹕画廊入口。点击栏目后，导航缩到页顶。再次点击当前栏目、点击站名或按 Esc 返回首页。键盘左右键可以在栏目之间移动焦点，回车或空格展开。浏览器前进和后退也可以切换栏目。

| 栏目 | 链接 | 内容来源 |
| --- | --- | --- |
| AI 日报 | `/#ai-news` | `ai-news.json` |
| 鹈鹕测试 | `/#pelican-preview` | [提交说明](PELICAN.md) |
| 笔记 | `/#notes` | `notes.json` 和 `posts.json` |
| 项目 | `/#projects` | `projects.json` |
| 小游戏 | `/#arcade` | `games.json` |
| 关于 | `/#about` | `index.html`、`about.html` |

「小游戏」和「鹈鹕测试」共用 `gallery.css`，打开栏目后展示完整清单，封面和动画按需加载。点游戏卡片可直接开玩，点鹈鹕卡片可查看大图和提示词。

原来的 `/#post-list` 仍可进入笔记。导航在 `main.js`，骑行动画在 `harbor.js`。首页的鹈鹕是装饰，不计入测试结果。

`shenzhen.js` 用 Canvas 绘制深圳像素长卷。为了在同一幅画里看见宝安、南山、福田和罗湖的地标，画面压缩了实际间距。首页和栏目页各画一幅，切换主题或改变尺寸时重绘。楼体轮廓参考了 KPF 的[华润总部大厦](https://www.kpf.com/news/kpf-completes-landmark-office-tower-in-shenzhen)和[平安金融中心](https://www.kpf.com/project/ping-an-finance-centre)，桥形参考了香港路政署的[深圳湾公路大桥介绍](https://www.hyd.gov.hk/sc/information_corner/hyd_factsheets/doc/C_Shenzhen_Bay_Bridge.pdf)。

本地运行 `python3 -m http.server 8000 --bind 127.0.0.1` 后，可打开 [首页交互检查](http://127.0.0.1:8000/scripts/test_home.html) 验证导航和分享链接。

## 笔记专题

短笔记和长文在同一份列表中按日期倒序展示。同一天的内容先列短笔记，同类条目按各自索引的顺序排列。首页列出最近五篇，完整目录见 [按月存档](writing/index.html)。

在 `notes.json` 或 `posts.json` 里填写专题名 `series`（例如「Agent 开发」）和具体主题 `topic`（例如「飞书接入」）。相同专题会自动归到一起，没填专题的条目归入「随笔」。点击专题即可复制地址栏里的专属链接，无需另设导航。

搜索可以组合多个关键词，用空格分隔。匹配范围包括标题、专题、主题、摘要、作者和短笔记正文。专题旁的数字会随关键词变化，搜索框右侧显示当前专题的匹配篇数。复制地址栏即可分享结果，如 `/#notes?q=飞书`。在搜索框按 Esc 可先清空关键词。

### 写短笔记

从做过的事里挑一个读者能试出来的现象。写清怎么复现、原因或取舍，有现成的关卡、实验记录或长文就附上链接。

在 [notes.json](notes.json) 开头加一条记录，填写唯一的短名 `id`、日期 `date`、作者 `author`、主题 `topic`、标题 `title` 和段落数组 `paragraphs`。可选的 `summary` 显示在标题下方，`links` 里每条填 `label` 和 `href`。有交互示例时，`demo` 对应 `post-assets/<demo>/index.html`。

在列表中点击短笔记就地展开，展开带演示的笔记时才加载示例。分享地址是 `/writing/<id>/`，旧链接 `/#note-<id>` 仍在栏目内展开，发布后保留原来的 `id`。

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
   { "title": "文章标题", "date": "YYYY-MM-DD", "author": "作者名", "series": "建站手记", "topic": "GitHub Pages", "summary": "介绍本站的搭建过程。", "file": "your-post" }
   ```

   `author` 可省略；填写后会显示在首页列表和文章页。

3. 按下面的步骤生成静态页面，与源文件一起提交。

## 发布笔记和动态

标题直接写对象和具体问题，摘要写观察或结果。不要在标题里故意藏起答案。实验附复现方法、数据或代码。引述外部消息时保留原文日期和链接。

提交前在仓库根目录运行以下命令，使用 Node.js 22 或更高版本。

```sh
npm ci --prefix scripts/publish --ignore-scripts
npm run build --prefix scripts/publish
npm run check --prefix scripts/publish
```

编辑 `notes.json`、`posts.json`、`posts/*.md`、`ai-news.json` 后，一起提交更新的 `index.html`、`writing/`、`feed.xml` 和 `sitemap.xml`。首页仅替换 journal 注释之间的内容。短笔记 id 和长文 file 共用网址空间，发布后保留。Markdown 可包含原始 HTML，只合并经过审核的稿件。更新游戏、项目或鹈鹕索引无需重新生成笔记。

## 项目与 AI 日报

首页展示最近三期日报，每期列出首条新闻的标题和当期总条数，最新一期附首条摘要。两个完整列表只在首次打开对应栏目时读取，内容由仓库维护。访客无需访问 GitHub API 或新闻网站就能浏览列表。

- 在 [projects.json](projects.json) 按展示顺序填写公开仓库名 `repo` 和简短介绍 `summary`。图标放在 `project-icons/<repo>.svg`。可选的 `post` 对应 [posts.json](posts.json) 中的 `file`。
- 首页和正文统一使用「每日AI要闻-YYYYMMDD」。在 [ai-news.json](ai-news.json) 每条填写北京时间出刊日 `date`、原文日期 `published`（均为 YYYY-MM-DD）、来源 `source`、中文标题 `title`、简短摘要 `summary` 和原文 HTTPS 链接 `url`。例如 12 月 29 日收录前一天的新闻时，填 `date: 2026-12-29` 和 `published: 2026-12-28`。
- 一天一期，正文按文件顺序自动编号。标题直接写谁做了什么，不加序号。优先引用官方原文，收录报道时写明媒体名称。同一事件只收一次，没有可靠消息就跳过。首页显示最近三期的标题和条数。
- `/#ai-news` 打开最新一期，`/#ai-news/2026-12-18` 打开指定日期。按来源筛选后，翻页只经过有该来源的日期。`/#ai-news/Google` 和 `/#ai-news/Google/2026-12-18` 分别指向该来源的最新一期和指定日期。

## 架构

- 博客与普通小游戏是纯静态 HTML/CSS/JS；3D 赛车在 `racing/` 独立构建，产物随仓库提交。CI 校验鹈鹕记录与赛车构建。
- 笔记由 `scripts/publish/build.mjs` 用 marked 和 highlight.js 提前生成。旧链接通过 `post.js` 保留段落锚点。
- `.nojekyll`：跳过 GitHub Pages 的 Jekyll 处理，保证 `_` 开头文件也能被服务
- 暗色模式：CSS `prefers-color-scheme` 自动跟随系统

## 鹈鹕测试

提交图片与模型 / harness 信息前，请阅读 [PELICAN.md](PELICAN.md)。格式定义见 `schemas/`，校验器在 `scripts/validate_pelican.py`。

## 小游戏

游戏列表见 [games.html](games.html)。新增游戏与首页排版约定见 [GAMES.md](GAMES.md)，首页和完整列表共用 `games.json`。
