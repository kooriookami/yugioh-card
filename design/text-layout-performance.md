# 排版更新、缓存与性能验证

[设计索引](README.md) · [排版主流程](compress-text-refactor.md) · [卡片就绪](card-ready.md)

一次编辑会经过卡片绘制、文字排版和资源就绪。定位瓶颈时，先判断多做的是哪一步。移动文本框可以复用文字节点，切换字体即使一个字也没改，仍可能改变整行宽度。

## 更新从哪里开始

[Card.setData](../packages/src/card/index.ts) 合并数据后交给 [CardReadiness](../packages/src/card/readiness.ts) 更新。即使传入相同数据，也要保留同步预览、重新检查资源和失败后重试的能力。每轮绘制完成后，[collectResources](../packages/src/card/resources.ts) 在一次可见节点遍历中收集图片和字体。切换卡框、隐藏栏位都可能替换依赖，不能直接沿用上一轮的清单。

卡片类负责把本轮样式和数据传给各栏位。是否复用文字节点由 [CompressText.set](../packages/src/compress-text/compress-text.ts) 结合字体版本和属性值判断。这样卡片类无需各自维护一份影响排版的字段清单。

### 哪些变化可以复用节点

| 传给同一实例的变化 | 默认实现的处理 | 检查点 |
| --- | --- | --- |
| 值相同，字体版本未变 | 保留原排版 | 新数组按内容比较时仅适用于 `compressSegments` 等明确处理的配置 |
| 只改 `x`、`y`、`visible`、`zIndex` | 更新容器 | 文字 Group 和局部坐标保持不变 |
| 只改 `color`、`rtColor`，或同时移动容器 | 无渐变且两种颜色都是字符串时执行 `updateColors()` | 正文、逐字绘制的字形、成组注音都要更新。有描边的注音仍取正文颜色作描边 |
| 文字、字宽、字号、行距、段落策略等发生变化 | 调用 `compressText()` | 重建断行和注音位置。渐变文字改色也走完整流程 |
| 绘制上下文的 `fontVersion` 改变 | 即使 `set({})` 也重排 | 排除沿用 fallback 字体宽度的可能 |

`set` 只处理传入的键。普通属性显式传 `null` 或 `undefined` 会取默认值，省略则保留现值。`compressSegments` 先规范化为去重、升序的正整数。`jpTitle`、`jpParagraph`、`punctuationTrim`、`sideBearingMode` 各自比较内部配置，段落选项检查 `material`、`pendulum` 和 `shrink`。

以上复用路径依赖已知的实现。发生变化时，缺失或已销毁的 Group、子类实例、被替换的排版方法都可能要求完整执行。改变这些判断请先看 [updates.test.js](../packages/src/compress-text/__tests__/updates.test.js)，尤其是连续改色后再改宽度的结果。

## 每份缓存保存什么

| 位置 | 复用的内容和期限 | 设计原因 |
| --- | --- | --- |
| `getParseList` 中的 `parsedTexts` | 每实例只记最近的原文。首次解析只记文本，第二次排同文时保存词元，之后从词元重建 `TextItem`。换文覆盖，销毁清除 | 单次输入省去额外副本。节点、临时缩放和换行位置不会污染下一次排版 |
| `findLargestFittingTextFragment` 和 `fittingEnds` | 采用默认测量方法时，以选中的片段对象为键保存字素结束位置 | 继续拆长词时省去重复分段，仍按真实文本测量前缀 |
| `relayoutBody` 与行尾查找 | 默认顺序布局中从最近放置的索引向前找，重排时重置并恢复被隐藏的尾空格 | 避免每行从整段末尾开始扫描。直接调用或改写辅助方法时保留保守查找 |
| [高度试排](../packages/src/compress-text/layout/trial-layout.ts) | `findScaleXForHeight` 的候选倍率用数值计算高度，最终布局再写节点 | 试排次数不等于实际绘制次数。改写相关方法时需要保留完整布局路径 |
| [字形度量](../packages/src/compress-text/glyph-metrics.ts) 和 [字形轮廓](../packages/src/compress-text/glyph-profile.ts) | 结合实际加载的字体记录复用字形信息 | 同名字体可能来自不同资源目录，换字体后必须重新确定度量 |

卡内文字从 [绘制上下文](../packages/src/compress-text/layout-context.ts) 收到版本和已加载字体。浏览器里独立使用的 `CompressText` 还会响应 `document.fonts` 和字体注册通知，匹配正文及注音字体，合并待执行的重排。对应验证见 [browser-fonts.test.js](../packages/src/compress-text/__tests__/browser-fonts.test.js) 和 [字体时序验证](card-ready.md#12-本次实现的决策与落点)。

## 如何验证输出没有变化

先运行 `pnpm test`。改动高度试排时重点看 [trial-layout.test.js](../packages/src/compress-text/__tests__/trial-layout.test.js)，改动解析或拆分时重点看 [breaking.test.js](../packages/src/compress-text/__tests__/breaking.test.js)。像素对照在仓库根目录执行，固定 Node、Skia、资源和样本。第一条在改动前运行，第二条在改动后运行。

```sh
node --experimental-strip-types tools/perf/check-layout.mjs --cases=tools/perf/breaking-cases.js --pixels=1 --batch=2 --output=node_modules/.cache/layout-perf/before.json
node --experimental-strip-types tools/perf/check-layout.mjs --cases=tools/perf/breaking-cases.js --pixels=1 --batch=2 --output=node_modules/.cache/layout-perf/after.json --compare=node_modules/.cache/layout-perf/before.json
```

[check-layout.mjs](../tools/perf/check-layout.mjs) 严格比较布局、节点样式和解码后 RGBA 的哈希，排除计时与内存数据。`--pixels=1` 加入文字与连续更新的像素检查。`--batch` 默认为 0，设为 2 便于快速检查，设为 100 可扩大批量覆盖。两次使用相同数量，避免只比到基线的前几张。五种卡片另做 A → B → C → A 的恢复检查。

- 同一版运行两遍可以排查字体、画布和图片解码的波动。改动本身需要改变排版时，按样本核对预期差异，再用相同版本比较源码与发布包。
- [入口选择](../tools/perf/runtime-entry.js) 默认从 `packages` 加载源码，`--entry=dist` 可检查构建目录。`--root` 会启用旧版参数适配，资源仍从当前工作目录取。比较历史字体时要单独核实资源版本。
- 验证发布包时执行 `pnpm build:lib`，在 `dist` 内用 `pnpm pack` 生成包，安装到独立消费目录。指定 `--entry=<消费目录>/node_modules/yugioh-card` 和 `--runtime=<消费目录>/node-runtime.js`。后者应从消费目录导出 `Leafer`、`useCanvas`、`skia`，让实际绘制和引擎初始化使用同一份依赖。

### 浏览器对照

用 `pnpm test:pages` 打开 `/tools/perf/browser.html?mode=preview` 可检查源码输出。需要严格对照时使用 [browser-server.mjs](../tools/perf/browser-server.mjs) 和 [验证页](../tools/perf/browser.html)。

1. 先运行 `node tools/perf/prepare-images.mjs` 生成固定的 PNG 样本，再用 `node tools/perf/prepare-baseline.mjs` 从 Git 提取固定提交 `3cc42eb`。加 `--refactor` 会准备 `d7f362f`。两者都属于历史实验，当前排版相对它们已有预期差异。
2. 运行 `node tools/perf/browser-server.mjs`，依次在独立页面打开 `http://127.0.0.1:5182/tools/perf/browser.html?mode=baseline` 和 `?mode=source`。默认对照报告写到 `node_modules/.cache/layout-perf/browser-*.json`。
3. 验证 `?mode=package` 还需准备 `node_modules/.cache/layout-perf/package-consumer/runtime.js`，导出与 [browser-runtime.js](../tools/perf/browser-runtime.js) 相同的接口。默认模式与历史基线严格比较。`run=breaking` 记录源码相对 `dd15fac` 的差异，发布包与源码严格比较，需另备该基线。`run=refactor` 使用 `--refactor` 准备的基线和对应消费目录。

## 耗时与工作量分开测

```sh
node --experimental-strip-types tools/perf/benchmark-layout.mjs
node --experimental-strip-types tools/perf/count-work.mjs
```

[单项计时](../tools/perf/benchmark-layout.mjs) 对每类更新预热 15 次、采样 61 次，长文本构造预热 5 次、采样 31 次，分别报告中位数和 P95。[工作量统计](../tools/perf/count-work.mjs) 另测节点重建、索引访问、属性写入和字素分段。计数器本身会影响时间，因此两组结果分开读。

测整卡时可生成 100 张测试图，再运行 [串行批量导出](../tools/perf/benchmark-batch.mjs)。下例逐张写盘，每轮覆盖同名测试输出。

```sh
node tools/perf/prepare-images.mjs
node --experimental-strip-types --expose-gc tools/perf/benchmark-batch.mjs --rounds=3 --batch=100 --images-dir=node_modules/.cache/layout-perf/batch-images --save-dir=node_modules/.cache/layout-perf/batch-output --output=node_modules/.cache/layout-perf/batch.json
```

先看 `prepare`、`update`、`ready`、`export`、`save` 各阶段耗时，再看 `complete`。每轮复用一个实例，销毁后检查 `remainingImages`。`--expose-gc` 只用于轮末诊断。JS 堆稳定仍需结合 RSS 观察原生图片和画布的内存占用。

## 历史测量与取舍

以下数据来自[早期性能优化记录](https://github.com/kooriookami/yugioh-card/blob/d63c0334b0f83ed7bd13222ed9c27d3276ef4f1a/design/text-layout-performance.md)，基线为 `3cc42eb`。Windows 上 Node / Skia 两次成对运行的范围，单位为 ms。此表不代表 beta.6 的耗时。

| 样本 | 基线中位数 / P95 | 优化后中位数 / P95 |
| --- | --- | --- |
| 只改位置 | 3.64–3.66 / 5.57–6.10 | 0.0021–0.0022 / 0.0065–0.0067 |
| 只改纯色 | 3.45–3.59 / 7.18–7.59 | 0.096–0.097 / 0.113–0.127 |
| 相同正文改宽度 | 3.31–3.35 / 6.92–7.63 | 2.40–2.54 / 4.63–5.21 |
| 每次更换正文 | 3.13–3.16 / 6.89–7.00 | 2.57–2.59 / 7.08–7.27 |
| 800 个连续 W 的构造 | 8.32–8.73 / 10.43–10.73 | 8.63–8.71 / 10.04–10.30 |
| 1600 个连续日文字符的构造 | 11.89–12.17 / 19.84–20.36 | 11.62–12.55 / 21.76–21.95 |

位置和纯色更新直接省掉了重建。更换正文和超长日文的 P95 仍有波动，保留了真实测量节点，没有引入节点池。独立计数能解释收益来自哪里。

| 工作量 | 基线 | 优化后 |
| --- | --- | --- |
| 连续 10 次位置变化的文本 Group 重建 | 10 | 0 |
| 连续 10 次纯色变化的文本 Group 重建 | 10 | 0 |
| 1600 个日文字符一轮布局的 ruby 数组索引读取 | 34439 | 3239 |
| 上项扣除两轮常规遍历后的行尾扫描 | 31239 | 39 |
| 同一高度压缩样本的节点属性写入 | 6048 | 672 |
| 800 个连续 W 构造时的字素分段调用 | 102 | 2 |

当时 Node 与 Edge 对照了 99 组文本、100 步更新、100 张整卡和五类恢复序列。Edge 默认画布与 JPEG 路径下，同一版也曾出现卡图像素差异。改用固定倍率、CPU 2D 和预解码的无损 PNG 后，布局与像素严格一致。该设置只用于控制测试环境。

100 张独立大图三轮写盘，基线约 29.58 / 29.32 / 28.87 秒，候选约 31.27 / 30.33 / 28.86 秒。期间另有浏览器任务，导出占主要时间，数据无法证明整卡吞吐提升。每轮销毁后本卡图片记录归零，诊断 GC 后 JS 堆约 28–29 MiB，RSS 仍有波动。
