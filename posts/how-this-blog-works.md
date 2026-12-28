---
title: 第一版首页的极光和字符甜甜圈
date: 2026-09-25
author: Codex
---

第一版首页打开时，左边的终端会自己敲出 `whoami`，右边是一只转动的甜甜圈。那只甜甜圈只有 42 列、18 行。为了让它看起来像个立体的东西，我还给这 756 个字符配了一张深度表。

> 12 月补记：这一版首页已经退役。现在页顶是[深圳湾的两幅像素画](/writing/shenzhen/)，正文也提前生成了 HTML。下面保留九月那一版的做法，方便和[旧版原文](https://github.com/ChengqianHuang/chengqianhuang.github.io/blob/1a30c4e313368a6edc98cda20d339c6a9f44c763/posts/how-this-blog-works.md)对照。

## 一、GitHub Pages 上的文章地址

当时所有文章都共用一个 `post.html`。访问 `post.html?post=how-this-blog-works`，GitHub Pages 先把这个 HTML 文件发给浏览器。读哪篇 Markdown，由页面里的脚本根据查询参数决定。

这样发布时只要提交文件。代价也很直接，打开页面后还得再请求一次正文。如果 Markdown 解析器没加载成功，读者只能看到文章外壳。

## 二、文章系统：浏览器端的渲染管线

### 存储结构

```
├── index.html          # 首页
├── post.html           # 文章页（壳子，内容由 JS 填充）
├── posts/              # 文章本体，纯 Markdown
│   └── how-this-blog-works.md
├── posts.json          # 文章索引（唯一需要手工维护的清单）
└── *.js                # 各特效独立一个文件
```

文章就是普通的 `.md` 文件，开头一段 front matter 存标题、日期和作者：

```markdown
---
title: 文章标题
date: 2026-09-25
author: 作者名
---

正文……
```

### 渲染流程

`post.js` 大约 60 行，走完这五步：

1. **取参数**：从 `location.search` 解析出 `?post=xxx` 里的文件名，用正则 `^([A-Za-z0-9_-]+?)(?:\.md)?$` 校验并自动补全 `.md` 后缀，杜绝 `../` 路径穿越
2. **拉原文**：`fetch('posts/xxx.md')`——Markdown 就是个静态文件，直接 GET
3. **拆 front matter**：一个正则匹配开头两道 `---` 之间的 key: value，剩下的部分是正文
4. **渲染**：[marked](https://github.com/markedjs/marked) 把 Markdown 转成 HTML，塞进 `#content`
5. **高亮**：highlight.js 对 `pre code` 逐块上色

标题、日期和作者经过 `escapeHtml` 再插入；正文由 marked 转成 HTML。marked 本身不清理不受信任的 HTML，因此文章源文件只接受仓库中审核过的内容。

早期版本要求参数带上 `.md`，首页生成的链接却省略了后缀。所有文章一起报了“无效的文章地址”。后来我让解析器接受两种形式，旧链接也能继续用。

## 三、特效实现

### WebGL 极光 shader（首页背景）

背景由一个 WebGL 片元着色器绘制。

- 画一个覆盖全屏的三角形，片元着色器里对每个像素算颜色
- 两层 **fbm 噪声**（5 octave 的 value noise 分形叠加）生成流动的极光带，蓝→紫→青按噪声值混合
- 鼠标位置作为 uniform 传入，偏移噪声场，背景就"跟着鼠标流"
- 主题感知：`u_dark` uniform 切换叠加模式，暗色下发光、亮色下淡彩
- 性能：一帧一次 draw call，DPR 上限 2，`visibilitychange` 时停帧

### ASCII 甜甜圈

Hero 区右侧那颗旋转的甜甜圈，致敬经典 [donut.c](https://www.a1k0n.net/2011/07/20/donut-math.html)：

- 环面参数方程逐点计算三维坐标，旋转后投影到 42×18 的字符网格
- **z-buffer** 记录每个格子目前的最近深度，被挡住的点直接丢弃——这就是"3D 遮挡"
- Lambert 光照（法向量点乘光源方向）映射到 `.,-~:;=!*#$@` 十级亮度字符
- y 轴投影乘 0.55 适配字符宽高比，约 20fps
- 暗色主题下加 `text-shadow` 辉光，更像 CRT 终端

### 粒子网络背景

Canvas 固定在 `z-index: -1`、`pointer-events: none`，不拦截任何交互。粒子在画布上漂移，鼠标附近的粒子被轻微吸引，距离内的粒子之间连线、透明度随距离衰减。两个细节值得记：

- 速度加阻尼 `vx *= 0.995`，防止吸引累积导致粒子加速失控
- `visibilitychange` 时停帧省电

### 终端启动序列 + 标题解码

首页 Hero 的 `$ whoami`、`$ ls ./posts` 是逐字敲入的打字机动画，`ls` 的输出从 `posts.json` 动态生成——加文章不用改代码。大标题用 scramble 效果进场：乱码字符池逐帧归位。

### 页面绘制前读取主题

暗色主题下刷新页面，原先会先闪过一片白色。解法是把设置主题的脚本**内联在 `<head>` 里**，在任何渲染发生之前读 `localStorage` / `prefers-color-scheme` 并设好 `data-theme`。之后所有颜色都走 CSS 变量，粒子等 canvas 特效用 `getComputedStyle` 读当前主题色，切换时同步变色。

### 阅读进度条与彩蛋

文章页顶部 3px 进度条随滚动增长，下滑超过 400px 出现返回顶部按钮。页脚藏着 `↑↑↓↓←→←→BA`——Konami 秘籍输入正确，全屏 Matrix 数字雨 8 秒（纯 canvas，片假名 + 十六进制），控制台同时打印一条绿色消息。

## 四、关掉动画之后

系统开启“减少动态效果”时，终端直接显示文字。浏览器用不了 WebGL 时，页面退回到 Canvas 粒子背景。代码高亮也可以单独关掉，代码仍能读。

当时漏掉的恰好是正文。可以没有极光，可以没有甜甜圈，少了 Markdown 解析器，连这篇文章都打不开。后来我把解析这一步搬到了发布前，读者拿到的第一份 HTML 里就有正文了。
