# 每日 AI 要闻

按 `America/Los_Angeles` 计算刚结束的自然日 D。计划在当地 00:05 开始，夏令时切换时一天可能只有 23 小时或长达 25 小时。D 决定文件名与「每日AI要闻-YYYYMMDD」的标题。正文沿用日期目录和编号列表。

## 采集

1. 先看 [OpenAI](https://openai.com/news/)、[Anthropic](https://www.anthropic.com/news)、[Google DeepMind](https://deepmind.google/blog/)、[NVIDIA](https://blogs.nvidia.com/)、Meta、Microsoft 的原始公告、研究报告、开发日志。再查官方 GitHub Releases、模型卡以及国内实验室自己的发布页。可用域名和组织见 [sources.json](sources.json)。媒体、转发和搜索摘要只当线索。
2. 对原始来源逐条核对事件、版本、是否正式可用和**首次公开时间**。带时区的时间换算到美西，窗口为 D 零点至次日零点，含起点，不含终点。仅有日历日期的官方公告保留原日期。无法判断日期就跳过。不要拿网页更新、搜索收录或媒体报道时间当首发时间。
3. 查阅 main 的 [日报索引](../ai-news.json) 和待合并的同日 PR 去重。同一事件只选一个最直接的稳定链接，优先具体版本或公告页。选有实际变化的消息，通常 3 至 6 条，少于 3 条照实发。无可信新消息就不生成文件。
4. 在 `daily/D.json` 写一个数组，D 用 `YYYY-MM-DD`。每条仅有下面五个字段，`published` 为原始带时区的 ISO 8601 时间戳，或发布方唯一提供的日期。标题直接说谁做了什么，摘要用一两句中文讲清影响和限制，勿写序号。

```json
[
  {
    "published": "2026-12-27T16:30:51Z",
    "source": "White Circle",
    "title": "White Circle 发布 Halo 1.3.2",
    "summary": "Gemma 4 12B 可以使用音频样本做监督微调和蒸馏。",
    "url": "https://github.com/whitecircle/halo/releases/tag/v1.3.2"
  }
]
```

## 云端发布

- 云端任务只通过 GitHub 连接器操作 `ChengqianHuang/chengqianhuang.github.io`。从最新 main 创建 `ai-daily/D`，单次提交新增 `daily/D.json`。不要在本机执行，也不改动其他文件。
- 等待这个提交的 push 工作流 `Prepare AI daily` 成功。它会检查分支、日期、来源和重复项，在同一分支补交生成的 `ai-news.json` 和 `index.html`。添加来源需要单独审查，不能在日报提交中修改白名单。
- **生成提交完成以后**再创建指向 main 的 PR。核对仅有上述三个文件、旧记录完整、分支提交未被替换。检查全部通过且无冲突后，锁定 PR 最新提交 SHA 合并，核对 Pages 部署。失败或遇到授权提示时停止，报告具体原因和链接，不强推、不越过检查。若已有同日分支或 PR，先核实归属与状态，不重复提交。
- 历史 `archive.json` 不再添加内容。补录或订正走普通维护分支，运行 `npm ci --prefix scripts/publish --ignore-scripts`、`node scripts/test_daily.mjs`、`npm run build --prefix scripts/publish` 和 `npm run check --prefix scripts/publish` 后提交审查。
