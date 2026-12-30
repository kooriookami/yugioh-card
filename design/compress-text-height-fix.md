# 行高、横向压缩与小字回退

[设计索引](README.md) · [CompressText 主流程](compress-text-refactor.md) · [高度测试](../packages/src/compress-text/__tests__/height.test.js)

**只有减少行数，压窄文字才能降低正文高度。** 如果容器连一行都放不下，或者前面的段落已经占满容器，继续收窄末段也腾不出高度。通用排版先算高度下界，再做有限次试排。现代日文效果正文若成功采用[整段排版](jp-font-sidebearings.md)，会直接提交该方案，跳过通用的 `compressRuby()`。

## 一套行框贯穿测量和输出

[CompressText](../packages/src/compress-text/compress-text.ts) 的 `getCurrentFontSize()` 在正常字号和小字号中选一档。`getLineHeight()`、`addLine()`、`getLayoutHeight()` 和 `createBounds()` 共用同一组局部坐标。

```text
H = 当前字号 × lineHeight × fontSizeScale
currentY = currentLine × H                 // 行号从 0 开始
局部高度 = 有排版项时 currentY + H，否则为 0
bounds.height = 局部高度 × Group.scaleY
```

`height` 给出局部容器高度，`getHeightLimit()` 给出允许排入的逻辑行框高度，`bounds.height` 输出应用组缩放后的逻辑高度。默认按完整行框计，前两者相同。注音、描边、阴影可能越出行框。`bodyTextFontSizeScale` 在卡片层映射为 `fontSizeScale`，不要再乘一次组倍率。

| 输入 | 字号 20、`lineHeight = 1.05`、无自动折行时 | 原因 |
| --- | --- | --- |
| `ABC\nDEF` | 42 | 控制项让游标换行，自身不占额外行高 |
| `ABC\n\nDEF` | 63 | 中间空行保留 |
| `\nABC` | 42 | 开头空行保留 |
| `ABC\n\n` | 21 | 解析时清理末尾换行 |
| 空字符串 | 0 | 没有排版项 |

显式换行不占行宽，不能推偏居中或右对齐的文字。换行的归一化和空白处理见[断行规则](text-breaking.md)。

## 现代 OCG 的末行基线

判断最后一行是否放得下，要看笔画离底线有多远。行框底部有一部分空白可以越过底线，字母 `y` 等下伸笔画也可能超过行框。[ocgTextBox](../packages/src/card/frame-layout.ts) 将纸面高度设为 `下沿 − top`，主正文与灵摆上栏都传入 `bottomClearance = 2`，即希望笔画到底线至少留 2 个设计像素。这个参数只在内部使用。卡名、种族行、第 2 期和 Rush Duel 按完整行框判断。

[基线计算](../packages/src/compress-text/layout/baseline.ts) 使用 Leafer 横排文字的首基线位置。`S` 为当前字号乘 `fontSizeScale`，`H` 为行距，`D` 为常规下伸像素，`C` 为底部净空。以下均为局部坐标。

```text
首基线 B = H / 2 + 0.35 × S
第 n 行可放下的条件为 B + (n − 1) × H + D + C ≤ height
逻辑高度上限 = height − B − D − C + H
可排整行数 = max(0, floor(逻辑高度上限 / H))
```

1. 从实际加载的正文字体读取 `Qy0123456789()（）①。` 中可用字形的下边界。取伸到基线以下的最大距离除以 `unitsPerEm`，再乘 `S` 得到 `D`。这组样字覆盖下伸字母、数字和中西文标点，避免字体中的制表线决定整栏行数。没有可用度量时按完整行框预览，字体就绪后重排。
2. 日文整段选行、通用压缩和小字号试排都用 `getHeightLimit()`。例如英文魔陷 42 px 的第九行基线在 1905.84，距下沿 1914 仅 8.16 px，字体常规下伸约 8.74 px，因而只能排 8 行。切换到 36 px 时随字号重算基线、行距和下伸。
3. 排得下的多行正文在靠近底线时复查末行字形，计入居中描边的一半。若实际下伸更深，`fitLastLine` 保持首行不动，把超出的高度均分到各个行间隙，从第二行起同步上移母字和注音。它不改变断点、字身大小、标称行高或 `bounds.height`。最多用掉行距超过字号的部分，异常描边、缺字回退或硬换行过多时仍可能越界。

英文效果怪兽有类型行、隐藏攻守栏且切到 36 px 小字时，正文从 1584 起排，第九行基线在 1902.6。常规下伸约 7.49 px，加上净空后需要到 1912.09。普通怪兽框下沿为 1914，可排 9 行。灵摆下栏下沿为 1912，只能排 8 行。这个临界值需要保留小数。

核对时用 `getLayoutHeight()` 和 `getHeightLimit()` 比较局部逻辑量。再在输出图上分别检查类型行和首行注音、末行笔画和攻守线的距离。日文各栏的坐标与容量见[日文样式](jp-font-sidebearings.md#先定位到栏位)。

## 两种不同的横向压缩

| | 指定段压成一行 | 高度不足时自动压缩 |
| --- | --- | --- |
| 入口 | `updateSegmentScales()` → `calculateSegmentScaleX()` | `findScaleXForHeight()` → `measureLayoutHeight()` |
| 范围 | `compressCardTextSegments` 指定的显式段，映射为 `compressSegments` | 只改变最后一个显式段的可压缩正文 |
| 精度 | 按 0.001 的步长寻找可用倍率，最大为 1 | 每档字号最多 32 次，试到可行解且上下界相差不超过 0.01 时提前停止 |
| 无可用倍率 | 不登记该段的指定倍率，保留常规折行 | 返回 `null`，交给小字选择和最终回退 |

输入段号从 1 开始。只保留正整数，去重、排序，内部 `segmentScaleX` 用从 0 开始的段索引。简单段直接用剩余宽度除以原宽并向下取整到千分位。有字偶距、注音借位或行边标点时，需要按候选倍率重新算整行宽度。

[getBodyScaleX](../packages/src/compress-text/layout/body-scale.ts) 优先采用指定段倍率。没有指定时，末段的 `●`、`①` 至 `⑩` 在通用自动缩放中保留原倍率。这个保护集合不同于[带圈数字的留白分类](jp-font-sidebearings.md)，后者覆盖 `①` 至 `⑳`。显式指定整段压缩时，保护符号也服从该段倍率。

## 高度搜索怎样结束

1. 没有高度限制、没有正文项或已经放得下时保留当前倍率。
2. `getMinimumLayoutHeight()` 用最后一个硬换行所在的视觉行号加 2，计算固定前缀加末段至少一行的高度。没有硬换行且有正文时，下界是一行。前缀已发生的软折行也要计入。
3. 下界已超高时直接返回 `null`。否则在 0 和当前倍率之间二分，记录已试过的最大可行倍率。候选必须为正且能推进区间。固定符号过多时，即使下界放得下也可能找不到解。
4. 标准方法走 [trialLayoutHeight](../packages/src/compress-text/layout/trial-layout.ts)，只算行数和局部高度。存在注音借位时共用 `layoutAnnotationLines`，普通路径也按最终顺序累计宽度、换行和标点收缩。方法被覆写时走真实 `relayoutBody()` 以保留自定义行为。
5. 数值试排结束后同步最后一次候选节点，`compressRuby()` 再应用选中的倍率。不能直接把最后一次失败的候选当成最终结果。

### 小字何时生效

同时满足 `autoSmallSize`、`fontSizeScale <= 1`、当前未用小字和 `0 < smallFontSize < fontSize` 时，正常档无解或可行倍率**小于** 0.7 才触发小字。比如[英文正文](../packages/src/yugioh-card/style/en-style.ts)配置了 42 和 36 两档。

`updateFontSize()` 从原字号度量重算宽度、行高、注音可用宽度和指定段倍率，避免反复切换引入累计缩放。

| 正常档 | 小字档 | 最终选择 |
| --- | --- | --- |
| 有解且未触发小字 | 未尝试 | 正常档的可行倍率 |
| 触发小字 | 有解 | 使用小字及其倍率 |
| 有解但太窄 | 无解 | 恢复正常字号及先前的可行倍率 |
| 无解 | 不可用或也无解 | 保留最后使用的字号档，末段自动倍率回到 1，指定段倍率独立保留 |

无解时保留可见文字及真实边界，允许越过容器。`card.ready` 成功只表明排版和绘制已完成。[日文卡名单行试排](jp-font-sidebearings.md#卡名的单行试排)优先按首字原点到末字墨迹的跨度计算横压，适用于带属性的左齐标题。其他单行日文卡名走通用排版，`#fitTitleWidth()` 在不超高时也检查实际占宽。读音使用排定后的母字位置，按可用空间横压，保持注音字号。

## 小数与像素为什么不能混用

`exceedsHeight` 仅当 `actual − limit > 8 × Number.EPSILON × max(1, |actual|, |limit|)` 时判定超高。`57.120000000000005` 与 `57.12` 的尾差不能触发压缩，真实的高度不足仍须处理。试排保留 `line × H + H` 的运算顺序，避免临界值和最终布局分歧。

行高为 43.2 时，1 倍 PNG 上相邻行可能相隔 43 或 44 像素，2 倍可能相隔 86 或 87 像素。只把换行步长取整会改变可容纳行数。例如 `18 × 1.2 × 3 = 64.8`，每行先取整为 22 则需要 66。布局、溢出判断和边界计算都保留小数逻辑坐标。

## 回归验证

- [height.test.js](../packages/src/compress-text/__tests__/height.test.js) 覆盖空行、浮点临界、固定前缀、字号切换和无解退出。[trial-layout.test.js](../packages/src/compress-text/__tests__/trial-layout.test.js) 检查试排与实际布局是否一致。
- [整卡渲染测试](../packages/src/card/__tests__/node-render.test.js) 核对各语种及预设的行数、深下伸字形和注音实际墨迹。[日文浏览器测试](../packages/src/compress-text/__tests__/browser/jp-spacing.html) 核对字体到达前后的预算和带素材行的断点。
- 运行 `pnpm test:pages` 打开[高度验证页](../packages/src/compress-text/__tests__/browser/height.html)，对照橙色容器、逻辑边界和 1 倍、2 倍导出。比较同一实例反复更新后的结果与新实例。
- 用[布局与像素对照工具](text-layout-performance.md)核对行号、最终倍率和导出结果。对无解样例还要检查文字是否可见、试排是否在次数上限内结束。
