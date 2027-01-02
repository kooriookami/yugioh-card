# 行首行尾的标点留白

[设计索引](README.md) · [断行](text-breaking.md) · [日文字距](jp-font-sidebearings.md) · [标点测试](../packages/src/compress-text/__tests__/line-punctuation.test.js)

排查句号和括号时，先区分三件事。**字体前进宽度**来自字体文件，**逻辑占宽**由字距模式决定，**行边调整量**只作用在候选行的两端。同一个全角句号在行中、行末可以占不同的空间，轮廓无需改变。

## 哪些栏位启用

[样式类型](../packages/src/card/style-types.ts) 用 `punctuationTrim` 表示是否启用。[inheritProp](../packages/src/utils/index.ts) 把顶层值传给栏位，允许栏位显式覆盖。卡片绘制时再选 `start`、`end` 或 `both`。字距模式和行边挤压是两项独立设置。

| 卡片入口 | 采用的样式开关 | 两侧挤压的栏位 | 魔法、陷阱标签的锚点 |
| --- | --- | --- | --- |
| [现代 OCG](../packages/src/yugioh-card/index.ts) | 读取语言样式。日文选择自定义文字预设时仍按语言判断 | 正文、灵摆效果、种族类型行 | 日文默认右边界 `1394 − 146 = 1248`，图标和左段独立落位 |
| [第 2 期](../packages/src/yugioh-series-2-card/index.ts) | 读取日文基础样式的栏位开关 | 正文、种族类型行 | 从右向左。有图标时，右括号的右边界 `1394 − 167 = 1227`。无图标时向内收 6 |
| [Rush Duel](../packages/src/rush-duel-card/index.ts) | 使用当前语言的栏位样式 | 日文正文、种族类型行 | 从左向右，从 `x = 105` 起排，有图标时按对应语言和类别给左段限定宽度 |

三种卡片的日文种族类型行左锚点依次为 `111`、`149`、`105`。现代 [简中](compress-text-refactor.md#简中卡名魔陷标签与类型行)和[英文](compress-text-refactor.md#英文卡名魔陷标签与类型行)类型行分别从 `110.25` 和 `105` 起排，保留字体原生的括号留白。卡名没有传入行边挤压方向。现代日文左齐卡名有属性时单独按[首字原点和末字墨迹](jp-font-sidebearings.md#卡名的单行试排)确定跨度。

魔陷标签由左段、可选图标和右括号构成。左段只收 `start`，右括号只收 `end`。若把两个文本节点都设成 `both`，就会误收图标两侧的内部间距。现代日文默认样式的[左段](jp-font-sidebearings.md#魔陷标签与种族行)按卡名单行算法量到末笔，图标坐标不随左段测宽变化。

## 从字形边界算可用空白

[getPunctuationSpacing](../packages/src/compress-text/layout/line-punctuation.ts) 查看首尾字素。共用表覆盖日文句读、括号、中点、弯引号等，另识别 U+FF01–FF60 和 U+FFE0–FFE6 中属于标点或符号的字符。ASCII 标点、普通汉字和全角字母数字不走该分支。带选择符的组合字素、缺字和无法读取的字体不使用推测的边界。

设 `U` 为每 em 的字体单位数，`A` 为原始前进宽度，`L = minX`，`R = A − maxX`。`w` 和 `o` 分别是[单字度量](../packages/src/compress-text/glyph-metrics.ts)返回的逻辑宽度和绘制偏移，单位为 em。没有单字调整时用 `w = A / U`、`o = 0`。

```text
可收左侧 = L / U + o
可收右侧 = R / U + w − o − A / U
```

下表使用 [ygo-jp.woff2](../src/assets/yugioh-card/yugioh/font/ygo-jp.woff2) 的字体单位，未计入描边、注音、额外字距和缩放。

| 字符和外侧 | 文件占宽 | 原生模式可收 | `title` 或 `optical` 单字框 | 单字框中还可收 |
| --- | ---: | ---: | ---: | ---: |
| `【` 左 | 1000 | 726 | 500，向左移 500 | 226 |
| `】` 右 | 1000 | 733 | 500，原点不变 | 233 |
| `。` 右 | 1000 | 732 | 500，原点不变 | 232 |
| `、` 右 | 1000 | 695 | 500，原点不变 | 195 |

因此，日文效果正文中 `。` 的单字框从 1000 收到 500 后，行末最多再收右侧 232 个单位。若直接再扣 732，就会把已经移除的半个字身扣第二次。日文种族行使用 `native`，它仍可收掉 `【` 的完整外侧留白。

## 为什么要在候选行上计算

假设先尝试 `甲。`，然后再追加 `乙`。第一步的句号可收右侧留白，第二步句号回到行中，新行末由 `乙` 决定。只在最终绘制时左移标点会漏掉本来可以放入的字，累计每次试探的挤量又会让行中标点过紧。

[LinePunctuation](../packages/src/compress-text/layout/line-punctuation.ts) 的 `add`、`append`、`reduction` 分别更新单项、合并摘要和试算候选宽度。`reduction(next)` 不提交候选。行首取首个有效项，行末取最后一个有效项，连续标点也只处理最外侧。独占一行的符号可以同时处理两侧。

```text
有效宽度 = 已占宽度 − 行首挤量 − 行末挤量 − 本次可清理的尾随空格宽度
```

- 通用路径中，换行、ZWSP 和 WJ 不接管行缘。保留的前导空格占据行首。普通非原子尾随空格暂存，当行末标点有正挤量时可随它一并扣除。后接正文时恢复占宽。
- [日文整段排版](jp-font-sidebearings.md#从字形生成候选行)按首字原点和末字墨迹计算行宽。开括号留 0.1 em，带圈数字对齐左墨迹，居中标点 `・：；` 在行尾留 0.22 em。`lineEdges` 对可测单字返回带符号的扣量，负值表示还要补白。例如行首 `【` 从逻辑框剩余的 226u 中扣除 126u。其他边界可沿用通用标点度量。
- 日文整段排版在行首和行末都扣除独立半角空格的宽度。全角空格和注音组内空格保留原宽。
- 通用路径用当前字号换算，减去描边外扩后应用横向倍率。行尾可计入正的额外字距。挤量不小于零，也不能超过正文宽度和注音让出的空间。短注音已经分散的部分不再当作空白。
- 通用路径由 `alignRuby()` 移动行首，日文整段路径由 `planRow` 按实际段倍率和固定字形的位置直接落字。两者都把行尾扣量传给 `getLineRemainWidth()` 和 `createBounds()`。移动后的逻辑框起点可以为负，核对时观察字面和最终边界。

## 修改一条规则要核对的路径

| 路径 | 对照位置 | 容易漏掉的情况 |
| --- | --- | --- |
| 通用断行与高度搜索 | [CompressText](../packages/src/compress-text/compress-text.ts)、[trialLayoutHeight](../packages/src/compress-text/layout/trial-layout.ts) | 首次测量、超宽回退、指定段压缩、小字切换、最终对齐 |
| 注音和字偶距 | [AnnotationLine](../packages/src/compress-text/layout/annotation-overhang.ts) | 行边已经收掉的空白不能再借给长读音 |
| 日文整段排版 | [jp-effect.ts](../packages/src/compress-text/layout/jp-effect.ts)、[jp-paragraph.ts](../packages/src/compress-text/layout/jp-paragraph.ts) | 复用首尾度量，在候选行中扣除，按固定字符与缩放字符分别换算，另算读音所需边距 |

用 `甲。乙` 改变容器宽度，观察句号从行末回到行中。再试 `【甲】`、`[甲(こう)]。`、尾随空格和带图标的魔陷。切换日文和简中时复用同一实例，确认日文行边挤量已清除。[现代简中正文](compress-text-height-fix.md#简中正文)的五个标点在行中和行边共用同一套进宽。相关断行禁则见 [text-breaking.md](text-breaking.md)。

行边位置的设计参考 [JLReq 开括号](https://www.w3.org/TR/jlreq/#positioning_of_opening_brackets_at_line_head)与[闭括号、句读和中点](https://www.w3.org/TR/jlreq/#positioning_of_closing_brackets_full_stops_commas_and_middle_dots_at_line_end)。更换字体后按[字体复测步骤](jp-font-sidebearings.md#字体维护与复测)核对表中的留白和挤量。
