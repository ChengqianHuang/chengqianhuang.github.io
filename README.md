# chengqianhuang.github.io

个人技术博客，部署于 GitHub Pages：<https://chengqianhuang.github.io>

## 首页导航

首页首屏为深圳湾像素动画。下滑或点击底部箭头进入鹈鹕对比、AI 日报和游戏精选。滚动浏览首页，点击页顶放大镜可直接搜索笔记。再次点击当前栏目、点击站名或按 Esc 返回首页。键盘左右键可以在栏目之间移动焦点，回车或空格展开。浏览器前进和后退也可以切换栏目。

| 栏目 | 链接 | 内容来源 |
| --- | --- | --- |
| AI 日报 | `/#ai-news` | `daily/` |
| 鹈鹕测试 | `/#pelican-preview` | [提交说明](PELICAN.md) |
| 笔记 | `/#notes` | `posts.json` |
| 小游戏 | `/#arcade` | `games.json` |
| 关于 | `/#about` | `index.html`、`about.html` |

「小游戏」和「鹈鹕测试」共用 `gallery.css`，打开栏目后展示完整清单，封面和动画按需加载。点游戏卡片可直接开玩，点鹈鹕卡片可查看大图和提示词。

首屏按深圳时间及估算的日出、日落时间切换四套配色。右下角可手动预览或恢复自动模式。移动鼠标改变视差，点击场景触发烟花。启用「减少动态效果」时默认暂停。首页对比和画廊通过 `bay/entries.js` 共享原始作品索引，只有同一动画提示词下的作品进入对比。

原来的 `/#post-list` 仍可进入笔记，`/#projects` 会打开「Agent 开发」专题。导航在 `main.js`，首页摘要在 `harbor.js`，首屏交互在 `hero.js`，深圳湾的分层绘制和水面倒影在 `bay/scene.js`。首页的鹈鹕是装饰，不计入测试结果。

`shenzhen.js` 用 Canvas 绘制深圳像素长卷。为了在同一幅画里看见宝安、南山、福田和罗湖的地标，画面压缩了实际间距。演示页保留日夜切换和尺寸对照。楼体轮廓参考了 KPF 的[华润总部大厦](https://www.kpf.com/news/kpf-completes-landmark-office-tower-in-shenzhen)和[平安金融中心](https://www.kpf.com/project/ping-an-finance-centre)，桥形参考了香港路政署的[深圳湾公路大桥介绍](https://www.hyd.gov.hk/sc/information_corner/hyd_factsheets/doc/C_Shenzhen_Bay_Bridge.pdf)。

本地运行 `python3 -m http.server 8000 --bind 127.0.0.1` 后，可打开 [首页交互检查](http://127.0.0.1:8000/scripts/test_home.html) 验证导航和分享链接。

## 笔记专题

每篇笔记围绕一个能复现的技术问题展开。先写现象和复现条件，再对照源码讲清取舍，给出实验、数据或可运行的例子，最后说明结论在哪些情况下会失效。已有文章覆盖的零碎观察补进对应章节。测量值附采集脚本和环境，明确区分测量与推算。

所有笔记在 [posts.json](posts.json) 登记。用 `series` 归类，`topic` 标明具体项目。按日期倒序，同日保留索引顺序。从导航的「笔记」进入专题与搜索，[存档](writing/index.html) 收录所有正文。旧链接 `/#note-<id>` 直接打开长文，`wrong-reply` 指向飞书的对照实验。空的 `notes.json` 只供缓存旧版的读者使用。

搜索按空格组合多个关键词，匹配标题、专题、主题、摘要、作者和可选的 `keywords`。复制地址栏即可分享结果，如 `/#notes?q=飞书`。按 Esc 清空关键词。

### 写技术笔记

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

   `outline: true` 会从二级标题生成折叠目录。修订旧文可填写 `updated` 显示更新日期，保留初次发布日期。

3. 按下面的步骤生成静态页面，与源文件一起提交。

## 发布笔记和动态

标题直接写对象和具体问题，摘要写观察或结果。不要在标题里故意藏起答案。实验附复现方法、数据或代码。引述外部消息时保留原文日期和链接。

提交前在仓库根目录运行以下命令，使用 Node.js 22 或更高版本。

```sh
npm ci --prefix scripts/publish --ignore-scripts
npm run build --prefix scripts/publish
npm run check --prefix scripts/publish
```

笔记变更后一起提交构建生成的 `writing/`、`feed.xml` 和 `sitemap.xml`。日报变更仅更新 `ai-news.json`，首页直接读取索引。发布后保留 file 以维持旧链接。Markdown 可包含原始 HTML，只合并经过审核的稿件。更新游戏或鹈鹕索引无需重新生成笔记。

## AI 日报

首页列出最近三期的标题和条数，正文按文件顺序自动编号。访客不需要访问 GitHub API。

- `/#ai-news` 打开最新一期，`/#ai-news/2026-12-18` 打开指定日期。按日期翻阅整期，点击任一条可查看原文。
- 每天洛杉矶时间 00:05 采集刚结束的自然日。标题「每日AI要闻-YYYYMMDD」使用新闻所属的美西日期。夏令时按洛杉矶当地日历计算。看[采集与发布规则](daily/README.md)。
- `daily/archive.json` 保存迁移前的历史记录。`ai-news.json` 由构建脚本生成，不直接编辑。

## 架构

- 博客与普通小游戏是纯静态 HTML/CSS/JS；3D 赛车在 `racing/` 独立构建，产物随仓库提交。CI 校验鹈鹕记录与赛车构建。
- 笔记由 `scripts/publish/build.mjs` 用 marked 和 highlight.js 提前生成。旧链接通过 `post.js` 保留段落锚点。
- `.nojekyll`：跳过 GitHub Pages 的 Jekyll 处理，保证 `_` 开头文件也能被服务
- 暗色模式：CSS `prefers-color-scheme` 自动跟随系统

## 鹈鹕测试

提交图片与模型 / harness 信息前，请阅读 [PELICAN.md](PELICAN.md)。格式定义见 `schemas/`，校验器在 `scripts/validate_pelican.py`。

## 小游戏

游戏列表见 [小游戏](https://chengqianhuang.github.io/#arcade)。新增游戏与首页排版约定见 [GAMES.md](GAMES.md)，首页和分类筛选共用 `games.json`。
