# 行高、横向压缩与小字回退

[设计索引](README.md) · [CompressText 主流程](compress-text-refactor.md) · [高度测试](../packages/src/compress-text/__tests__/height.test.js)

横压能减少自动折行，保留显式换行。通用路径只自动压缩末段，英文正文按整栏压缩效果段。[简中正文](#简中正文)和[日文正文](jp-font-sidebearings.md)有各自的段落排版规则。

## 一套行框贯穿测量和输出

[样式中的字号和行距](compress-text-refactor.md#样式的字号和行距)先换算为逻辑 px 字号和行高倍率。[CompressText](../packages/src/compress-text/compress-text.ts) 的 `getCurrentFontSize()` 在正常字号和小字号中选一档。`getLineHeight()`、`addLine()`、`getLayoutHeight()` 和 `createBounds()` 共用同一组局部坐标。

```text
H = 当前字号 × 当前档行高倍率 × fontSizeScale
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

[基线计算](../packages/src/compress-text/layout/baseline.ts)取实际字体中 `Qy0123456789()（）①。` 的最大下伸，按当前字号换算。没有可用度量时按完整行框预览，字体就绪后重排。例如英文魔陷第九行常规基线在 1907.33，距下沿 1914 仅 6.67 px，连 8.67 px 的下伸也放不下。

`fitLastLine` 复查末行实际笔画和描边半宽。需要时把超出量均摊到行间余白，首行不动，后续母字和注音同步上移。行距最多收至字号大小，断点和 `bounds.height` 保持不变。异常描边、缺字回退或硬换行过多时仍可能越界。

[日文正文](jp-font-sidebearings.md#先定位到栏位)和简中正文按首行基线反推顶部。核对容量时比较 `getLayoutHeight()` 与 `getHeightLimit()`，导出后另查首行注音和末行笔画。

## 简中正文

[现代简中样式](../packages/src/yugioh-card/style/sc-style.ts)的正文与灵摆上栏共用 4.5 pt 字号和 5.3 pt 行距。下表采用 1394 × 2031 卡面坐标。怪兽有类型行和攻守栏，无类型行的自定义怪兽仍从 `top = 1528` 起排。

| 区域 | 左界 | 栏宽 | 首基线 | 自然字距 | 容量 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 怪兽 | 110.5 | 1172 | 1612.75 | 0 | 6 行 |
| 灵摆下栏 | 110.5 | 1172 | 1611.5 | 0 | 6 行 |
| 魔法与陷阱 | 110.5 | 1172 | 1562.5 | 0 | 8 行 |
| 灵摆上栏 | 229 | 940 | 1316 | −0.01 em | 5 行 |

[简中段落排版](../packages/src/compress-text/layout/sc-paragraph.ts)在 `ygo-sc` 度量可用后修正五个标点。逗号、句号按全角框保留左右各半留白，进宽分别为 0.5665、0.602 em。冒号宽 0.528 em，上移 0.118 em。顿号和中点均占半角，前者保持原位，后者居中。其余字沿用字体进宽。

默认两端对齐时，每段独立选择[合法断点](text-breaking.md)。满行把余量平分到相邻字之间，连续数字和字母内部也分配字距。段末保留自然字距，放不下时才收紧。相对自然字距，常规范围为 −0.047 至 +0.07 em，新效果前可放宽到 +0.095 em。选行兼顾词界和后文，后续每行的代价依次减半。

按最多收紧 0.075 em 估算各段至少需要的行数。仍超高时以 0.001 为步长搜索全栏能容纳的最大倍率，再为各段单独恢复可用宽度。指定压成一行的段和空行都预留一行。带注音、含零宽断行控制符、非两端对齐或显式段数超过容量时走通用布局。硬换行过多时可能超高。

## 英文正文

[现代卡](../packages/src/yugioh-card/index.ts)使用默认英文样式时给 `cardText` 和 `pendulumEffect` 分别传入 `enParagraph`。同一栏的效果段共用横向倍率，两栏独立试排。

灵摆上栏从 `(223, 1279)` 起排，宽 946，下沿为 1505。字号 5 pt，行距 5.1 pt，词空另加 0.5 px，默认容纳五行。所有段都按效果排版，不识别素材，不切小字。

下栏从 `x = 112.5` 起排，宽 1170。怪兽正体和斜体共用起点 1584.5，灵摆下栏从 1583.25 起排，无类型行时从 1527 起排，魔陷从 1531.5 起排。[怪兽类型行](compress-text-refactor.md#英文卡名魔陷标签与类型行)跟随下栏的字号档。

| 字号档 | 字号 | 基线间距 | 有类型行和攻守栏的怪兽 | 魔法、陷阱 |
| --- | --- | --- | --- | --- |
| 常规 | 5 pt | 5.1 pt | 6 行 | 8 行 |
| 小字 | 4.2 pt | 4.4 pt | 7 行 | 10 行 |

行数按纸面高度和当前档行距计算，隐藏栏位或调整字号后会变化。英文试排最多借用 2 px 净空。若原本可排 `n` 行，多一行就有 `n` 个间隙，借用量不超过 `min(C, n × max(0, H − S))`。七行小字斜体以 `y` 收尾时，下伸为 0.256 em，六个间隙各收约 0.17 px。末行只有 `Ace.` 时无需收紧。

1. [英文分段](../packages/src/compress-text/layout/en-paragraph.ts)将融合、同调、超量、连接及相应灵摆框型下栏的独立首段视为素材。只有一段、首段为空或以 `●` 开头时跳过。
2. 下栏常规原宽超高时先试 70%，恰好放得下就保留常规档。独立段的倍率不参与切档。
3. 无额外字距的原生文字用邻近整数 px 字号测量，再按实际字号还原进宽并绘制。这样可减少浏览器和 Skia 对小数字号取整造成的断点分歧。
4. 上下栏都在试排前给英文逗号、句号、冒号和分号后的单个普通词空增加 0.035 em。附加量随字号和横向倍率缩放。[独立的 1 和后词](text-breaking.md#解析入口)共用一个断行单元，中间的空格仍参与两端对齐。段尾最多将词空总宽放宽 20%，余量均分。
5. 段首 `●` 保持常规字号，左侧墨迹对齐，首词从一个常规字身处开始。手写空格时保留原间隔，不参与两端对齐。

### 实卡核对

DUAD、DOOD、BPRO 和 BLZD 英文首版扫描中，排除文案或分段不符、斜体及特殊字形后有 388 张，其中 86 张多段效果，3 张小字魔陷。常规和小字行距中位数约为 5.097 pt 和 4.393 pt。用前三个商品定值，在 BLZD 上将步长从 0.1 pt 细分到 0.01 pt 未降低末行平均误差，故两档都采用一位小数以内的拟合值。

等 `card.ready` 后按 `rubyLineMap` 核对每段行数，再比较去空白后的各行累计字符数。DOOD-EN002 常规六行为 `1 + 1 + 2 + 2`，DUAD-EN001 小字七行为 `1 + 2 + 1 + 3`。另用 DUAD-EN031 检查独立素材行，DUAD-EN076 检查十行陷阱卡，BLZD-EN010 检查灵摆上栏带两个项目符号的 `1 + 1 + 2 + 1`。

对比同一行的相邻单词，四种标点后的词空比普通词空宽约 0.035 em，BLZD 约为 0.034 em。388 张中的 1874 处段内折行和另选 30 张临界样本中的 153 处折行都没有以独立的 `1` 收尾，其他数字有反例。核对换档时，DOOD-EN036、BLZD-EN012 排小字七行，BLZD-EN022 保持常规六行。

## 两种不同的横向压缩

| | 指定段压成一行 | 高度不足时自动压缩 |
| --- | --- | --- |
| 入口 | `#measureSegmentScales()` → `calculateSegmentScaleX()` | `findScaleXForHeight()` → `measureLayoutHeight()` |
| 范围 | 现代简中和英文卡名首段、`compressCardTextSegments` 指定的显式段及识别出的英文素材行 | 英文效果段按栏共享倍率，通用路径只改变末段 |
| 精度 | 按 0.001 的步长寻找可用倍率，最大为 1 | 每档最多 32 次。可行解的上下界差在英文正文取 0.00001，通用路径取 0.01 |
| 无可用倍率 | 不登记该段的指定倍率，保留常规折行 | 返回 `null`，交给小字选择和最终回退 |

输入段号从 1 开始。只保留正整数，去重、排序，内部 `segmentScaleX` 用从 0 开始的段索引。简单段直接用剩余宽度除以原宽并向下取整到千分位。有字偶距、注音借位或行边标点时，使用与简中正文共用的 [fitSegmentScale](../packages/src/compress-text/layout/body-scale.ts) 搜索倍率，每次按候选倍率重算整行宽度。

[getBodyScaleX](../packages/src/compress-text/layout/body-scale.ts) 优先采用独立段倍率。自动压缩的各段保留 `●`、`①` 至 `⑩` 的原倍率。这个保护集合不同于[带圈数字的留白分类](jp-font-sidebearings.md)，后者覆盖 `①` 至 `⑳`。显式指定整段压缩时，保护符号也服从该段倍率。

## 高度搜索怎样结束

`findScaleXForHeight()` 在当前字号溢出时先检查最少行数。英文每个显式段至少一行，通用路径保留末段之前的实际折行。下界已超高时直接返回 `null`。

[数值试排](../packages/src/compress-text/layout/trial-layout.ts)在 0 和当前倍率之间二分，记录最大可行倍率。试排和定位共用换行、行边标点与注音借位规则。`compressRuby()` 只写回最终倍率。覆写布局方法时改用完整 `relayoutBody()`。

### 小字何时生效

启用 `autoSmallSize`、`fontSizeScale <= 1` 且 `0 < smallFontSize < fontSize` 时，常规档无解或自动倍率低于 70% 才试小字。`updateFontSize()` 从原宽重算文字和注音，改用 `smallLineHeight ?? lineHeight`，重新计算各独立段倍率。

优先使用可行的小字结果。小字无解时恢复常规档的可行倍率。两档都无解则保留最后一档，自动倍率回到 1，独立段倍率保留。文字和真实边界继续可见，`card.ready` 成功不保证内容未越界。

[单行日文卡名](jp-font-sidebearings.md#卡名的单行试排)另查墨迹占宽。通用路径的 `#fitTitleWidth()` 在未超高时也检查宽度。

## 小数与像素为什么不能混用

`exceedsHeight` 仅当 `actual − limit > 8 × Number.EPSILON × max(1, |actual|, |limit|)` 时判定超高。`57.120000000000005` 与 `57.12` 的尾差不能触发压缩，真实的高度不足仍须处理。试排保留 `line × H + H` 的运算顺序，避免临界值和最终布局分歧。

行高为 43.2 时，1 倍 PNG 上相邻行可能相隔 43 或 44 像素，2 倍可能相隔 86 或 87 像素。只把换行步长取整会改变可容纳行数。例如 `18 × 1.2 × 3 = 64.8`，每行先取整为 22 则需要 66。布局、溢出判断和边界计算都保留小数逻辑坐标。

## 回归验证

- [简中整卡测试](../packages/src/card/__tests__/node-render.test.js)核对首基线、末行墨迹、五个标点、段内断点、多段横压和样式切换。用同一份输入验证显式空行与指定单行段，避免把分段差异计入自动断行误差。
- [英文正文测试](../packages/src/compress-text/__tests__/en-paragraph.test.js)核对 70% 临界值、段尾词空、空行和带注音的试排。整卡测试检查六行与七行之间的切换、手动段和素材行，以及灵摆上栏独立排成五行。
- [height.test.js](../packages/src/compress-text/__tests__/height.test.js) 覆盖空行、浮点临界、固定前缀、字号切换和无解退出。[trial-layout.test.js](../packages/src/compress-text/__tests__/trial-layout.test.js) 检查试排与实际布局是否一致。
- [整卡渲染测试](../packages/src/card/__tests__/node-render.test.js) 核对各语种及预设的行数、深下伸字形和注音实际墨迹。[日文浏览器测试](../packages/src/compress-text/__tests__/browser/jp-spacing.html) 核对字体到达前后的预算和带素材行的断点。
- 运行 `pnpm test:pages` 打开[高度验证页](../packages/src/compress-text/__tests__/browser/height.html)，对照橙色容器、逻辑边界和 1 倍、2 倍导出。比较同一实例反复更新后的结果与新实例。
- 用[布局与像素对照工具](text-layout-performance.md)核对行号、最终倍率和导出结果。对无解样例还要检查文字是否可见、试排是否在次数上限内结束。
