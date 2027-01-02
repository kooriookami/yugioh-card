# 排版更新、缓存与性能验证

[设计索引](README.md) · [排版主流程](compress-text-refactor.md) · [卡片就绪](card-ready.md)

一次编辑会经过卡片绘制、文字排版和资源就绪。定位瓶颈时，先判断多做的是哪一步。移动文本框可以复用文字节点，切换字体即使一个字也没改，仍可能改变整行宽度。

## 更新从哪里开始

[Card.setData](../packages/src/card/index.ts) 合并数据后交给 [CardReadiness](../packages/src/card/readiness.ts) 更新。即使传入相同数据，也要保留同步预览、重新检查资源和失败后重试的能力。每轮绘制完成后，[collectResources](../packages/src/card/resources.ts) 在一次可见节点遍历中收集图片和字体。切换卡框、隐藏栏位都可能替换依赖，不能直接沿用上一轮的清单。

卡片类负责把本轮样式和数据传给各栏位。是否复用文字节点由 [CompressText.set](../packages/src/compress-text/compress-text.ts) 结合字体版本和属性值判断。这样卡片类无需各自维护一份影响排版的字段清单。

### 哪些变化可以复用节点

| 传给同一实例的变化 | 默认实现的处理 | 检查点 |
| --- | --- | --- |
| 值相同，字体版本未变 | 保留原排版 | `compressSegments` 比较数组内容，`fontFeatures` 和 `rtFontFeatures` 比较规范化后的标签与开关值 |
| 只改 `x`、`y`、`visible`、`zIndex` | 更新容器 | 文字 Group 和局部坐标保持不变 |
| 只改 `color`、`rtColor`，或同时移动容器 | 两种颜色都是字符串时执行 `updateColors()` | 正文、逐字绘制的字形、成组注音都要更新。有描边的注音仍取正文颜色作描边 |
| 文字、字宽、字号、行距、段落策略等发生变化 | 调用 `compressText()` | 重建断行和注音位置。复杂填充改色也走完整流程 |
| 绘制上下文的 `fontVersion` 改变 | 即使 `set({})` 也重排 | 排除沿用 fallback 字体宽度的可能 |

`set` 只处理传入的键。普通属性显式传 `null` 或 `undefined` 会取默认值，省略则保留现值。`compressSegments` 先规范化为去重、升序的正整数。`jpTitle`、`jpParagraph`、`punctuationTrim` 各自比较内部配置，日文段落选项检查 `material`、`pendulum` 和 `shrink`。

以上复用路径依赖已知的实现。发生变化时，缺失或已销毁的 Group、子类实例、被替换的排版方法都可能要求完整执行。改变这些判断请先看 [updates.test.js](../packages/src/compress-text/__tests__/updates.test.js)，尤其是连续改色后再改宽度的结果。

## 每份缓存保存什么

| 位置 | 复用的内容和期限 | 设计原因 |
| --- | --- | --- |
| `getParseList` 中的 `parsedTexts` | 每实例只记最近的原文和弯引号断行方式。第二次按相同规则排同文时保存词元，之后从词元重建 `TextItem`。换文或切换引号规则时覆盖，销毁清除 | 单次输入省去额外副本。节点、临时缩放和换行位置不会污染下一次排版 |
| `findLargestFittingTextFragment` 和 `fittingEnds` | 采用默认测量方法时，以选中的片段对象为键保存字素结束位置 | 继续拆长词时省去重复分段，仍按真实文本测量前缀 |
| `relayoutBody` 与行尾查找 | 默认顺序布局中从最近放置的索引向前找，重排时重置并恢复被隐藏的尾空格 | 避免每行从整段末尾开始扫描。直接调用或改写辅助方法时保留保守查找 |
| [卡名材质](name-finish.md) | 按本轮文字组保存字形蒙版生成的压边、切面和绘制缓冲区。更新光向只改变笔画颜色 | 改变材质或光向无需重做字距和注音，换字体时随排版重建 |
| [高度试排](../packages/src/compress-text/layout/trial-layout.ts) | 指定段和素材在首次布局前算好倍率。`findScaleXForHeight` 用数值计算候选高度，`compressRuby` 只写回选中的倍率 | 默认路径的 `heightTrialNodeWrites` 应为 0。改写相关方法时保留完整布局路径 |
| [末行基线](../packages/src/compress-text/layout/baseline.ts) | `getHeightLimit()` 在本轮排版首次需要时测量字形下伸，切换字号只重算像素值。`resetCompressionState()` 清除本轮记录 | 通用路径的短正文若还留有一整个字身和底部净空，可直接确认放得下，避免为高度检查解码大字体 |
| [字形度量](../packages/src/compress-text/glyph-metrics.ts) 和 [字形轮廓](../packages/src/compress-text/glyph-profile.ts) | 按实际加载的字体记录及特性组合复用度量和字偶距，轮廓按实际字形复用 | 同名字体可能来自不同资源目录，换字体后必须重新确定度量 |

卡内文字从[绘制上下文](../packages/src/compress-text/layout-context.ts)取得 `fontVersion` 和已加载字体。浏览器里独立使用的 `CompressText` 还会响应 `document.fonts` 和字体注册通知，匹配正文及注音字体，合并待执行的重排。对应验证见 [browser-fonts.test.js](../packages/src/compress-text/__tests__/browser-fonts.test.js) 和[字体时序验证](card-ready.md#12-回归测试与浏览器验证)。

## 如何验证输出没有变化

先运行 `pnpm test`。改动高度试排时重点看 [trial-layout.test.js](../packages/src/compress-text/__tests__/trial-layout.test.js)，改动解析或拆分时重点看 [breaking.test.js](../packages/src/compress-text/__tests__/breaking.test.js)。像素对照在仓库根目录执行，固定 Node、Skia、资源和样本。第一条在改动前运行，第二条在改动后运行。

```sh
node --experimental-strip-types tools/perf/check-layout.mjs --cases=tools/perf/breaking-cases.js --pixels=1 --batch=2 --output=node_modules/.cache/layout-perf/before.json
node --experimental-strip-types tools/perf/check-layout.mjs --cases=tools/perf/breaking-cases.js --pixels=1 --batch=2 --output=node_modules/.cache/layout-perf/after.json --compare=node_modules/.cache/layout-perf/before.json
```

[check-layout.mjs](../tools/perf/check-layout.mjs) 严格比较布局、节点样式和解码后 RGBA 的哈希，排除计时与内存数据。`--pixels=1` 加入文字与连续更新的像素检查。`--batch` 默认为 0，设为 2 便于快速检查，设为 100 可扩大批量覆盖。两次使用相同数量，避免只比到基线的前几张。五种卡片另做 A → B → C → A 的恢复检查。

- 同一输入运行两遍可以排查字体、画布和图片解码的波动。改动本身需要改变排版时，按样本核对预期差异，再用同一份代码比较源码与发布包。
- [入口选择](../tools/perf/runtime-entry.js) 默认从 `packages` 加载源码，`--entry=dist` 可检查构建目录。资源从当前工作目录的 `src/assets/yugioh-card` 读取，对照时应使用同一份字体和图片。
- 验证发布包时执行 `pnpm build:lib`，在 `dist` 内用 `pnpm pack` 生成包，安装到独立消费目录。指定 `--entry=<消费目录>/node_modules/yugioh-card` 和 `--runtime=<消费目录>/node-runtime.js`。后者从消费目录的 `@leafer/node` 导出 `Leafer`、`useCanvas`，从 `skia-canvas` 导出默认值并命名为 `skia`，让绘制和初始化共用引擎。浏览器验证入口从 `leafer` 导出 `Leafer`。检查安装包保留了 [条件导入](../packages/package.json) 和 `#leafer` 引用，浏览器产物只包含 Web 入口。
- 对照历史基线时运行 `node tools/perf/prepare-baseline.mjs`。断行和排版重构的样本分别追加 `--breaking` 和 `--refactor`。[准备脚本](../tools/perf/prepare-baseline.mjs)在测试缓存中将快照的引擎导入改为 `#leafer`，其余排版逻辑取自指定提交。

### 浏览器对照

运行 `pnpm test:pages`，打开[浏览器验证页](../tools/perf/browser.html)对应的 `/tools/perf/browser.html?mode=preview`。追加 `&run=breaking` 可同时检查断行、注音标记和控制符。预览模式直接加载[源码入口](../tools/perf/browser-runtime.js)，使用项目自带的示例图片。

页面依次检查文本、连续更新、100 张 PNG 导出和五种卡片的状态恢复。等 `body[data-test-state]` 变为 `passed` 或 `failed` 后查看结果。[测试服务](../tools/perf/browser-server.mjs)把快照写入 `node_modules/.cache/layout-perf/browser-preview.json`，追加断行检查时文件名为 `browser-breaking-preview.json`。

预览模式会核对同一实例恢复到初始输入时的节点与像素。要比较两次运行，先另存第一份快照，保持浏览器、设备像素比和资源一致，再逐项核对 `text`、`updates`、`batch` 和 `classes`。像素存在差异时先检查节点坐标，再检查图片解码和画布缩放。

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

### 怎样判断耗时来自哪里

- 移动容器或更新纯色时，先看文字 Group 的重建次数。满足复用条件时应为零。
- 长词拆分看字素分段次数，长段落换行看行尾扫描次数，高度试排看节点属性写入次数。将计数与对应样例的耗时一起检查。
- 整卡导出还包括资源等待、编码和写盘。要判断排版优化对整卡的影响，需在相同输入和输出设置下复测完整流程。
