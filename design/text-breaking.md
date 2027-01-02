# 从原文到可换行的单元

[设计索引](README.md) · [排版主流程](compress-text-refactor.md) · [行边标点](line-edge-punctuation.md)

**一个绘制节点不一定能独立换行。** 例如 `[甲(こう)]。` 可有两个正文节点，断行仍要让句号跟随前文。排查禁则时先看解析出的断行单元，再看容器宽度和超宽回退。改字距只能改变一行放得下多少内容。

## 解析入口

[split-break-word.ts](../packages/src/compress-text/breaking/split-break-word.ts) 中三个入口共享 `segmentText`。选择入口取决于是否需要保留输入原貌。

| 函数 | 注音与样式 | 换行和返回值 |
| --- | --- | --- |
| `splitBreakWord` | 全部按纯文本处理 | 原文片段，拼接后还原输入 |
| `splitBreakWordWithBracket` | 识别注音分组，保留原始括号标记 | 同样可拼回原文 |
| `parseBreakText` | 识别注音、`<b>` 和 `</b>`、独立测量符号 | 归一化后返回分组的 `TextPart[][]`，供 `CompressText.getParseList()` 使用 |

排版入口把 CRLF、CR、LF、FF、VT、NEL、LS 和 PS 统一成 `\n`，再用 `trimEnd()` 清理末尾空白。中间的空行、开头的换行和行内空格仍保留。`groupByHardBreaks()` 把换行控制项放入前一段，再建立下一段。`compressCardTextSegments` 按这些显式段编号，自动折行不会改变段号。

[现代简中正文](compress-text-height-fix.md#简中正文)按开、闭标点判断弯引号的断点，允许在 `“` 前和 `”` 后折行，绘制仍用原字。两端对齐时避开相邻圈号之间和圆点之后。中文分词和常用术语用于给合法断点评分，尽量保持“攻击力”“守备力”等词完整。句读后和新效果前优先折行。素材、降临说明、效果编号和圆点都不会自行生成段落。

[英文正文](compress-text-height-fix.md#英文正文)在折行时把独立的普通空格留给前一行清理。一个词刚好放下而词后空格超宽时，下一行从下一个词起排。数值试排、真实布局和带注音的排版共用[词空判断](../packages/src/compress-text/layout/en-paragraph.ts)。

英文测宽后，独立的 `1`、单个普通空格和后面的英文词或引号开头的名称一起断行。例如 `Draw 1 card` 可在 `Draw` 后换行。三个节点仍分别绘制，空格也能伸展。整组超过栏宽时保留原断点。显式换行、连续空格、原子分组、不换行空格及 `11`、`1+` 等写法保持原有约束。

## 实现

1. **读标记。** `readAtoms` 保存正文、原始片段、读音和粗体状态。`[正文(注音)]` 和 `[正文()]` 都设置 `atomic`，正文须非空，语法不跨硬换行，不嵌套方括号或圆括号。未匹配的部分仍作为普通文字。对象保存分组，原文中的 `__RB0__` 无需转义。
2. **用真正显示的文字找断点。** `visible` 只拼接正文。`start/end` 是这个字符串中的 UTF-16 偏移。`cutOffsets` 使用 `LineBreaker` 的 `strict + normal` 模式，逐片累加 `slice().length`。直接把码点序号传给 JS 的 `slice` 会在补充平面字符后错位。
3. **保留允许的边界。** 硬换行前后加入断点，普通空格按合法片段末端回溯。固定符号两侧只有在应急规则也允许时才增加候选。最后用 [graphemeBoundaries](../packages/src/compress-text/breaking/text-graphemes.ts) 过滤字素内部断点，并排除注音分组内部的断点。
4. **按绘制需要拆项。** `splitPlain` 将需要独立测量的分隔符、固定符号、ZWSP 和 WJ 放进同一断行单元的不同项。粗体切换不额外制造断点。ZWSP（U+200B）和 WJ（U+2060）保留各自的断行作用，布局中零宽且隐藏。

例如 `A[日(にち)]B` 用 `A日B` 决定候选边界。注音会影响测宽和能否放入当前行，但标记本身不会把两侧英文连成一个词。

## 整个单元放不下一行时

[CompressText.createRuby()](../packages/src/compress-text/compress-text.ts) 先测量正文。`applyOverflowFallbackToItemList()` 只在有宽度限制、计入可收回的标点留白后仍然超宽、且含可拆纯文本时回退。当前行剩余空间不足而空行能放下时，无需拆词。

- `isSplittablePlainTextItem` 排除原子项、带读音项、换行和单码点项。`getTextCharList` 按字素取片段。
- `findLargestFittingTextFragment` 二分试测可容纳的前缀，计入行边留白。`splitPlainTextItemIntoFittingFragments` 将切点往前退到合法位置。如果没有更早的切点，向后取下一个合法位置，允许该片段超宽以保证前进。
- `emergencyBreakOffsets` 使用 `strict + break-all` 并保留字素保护。仅由 ASCII 字母、数字、下划线构成的单词返回 `null`，含义是所有边界都可应急切分。
- `splitOversizedItemList` 再按整个单元的可见正文检查跨项切点，把被禁则隔开的片段接回去。`applyOverflowFallback` 重建段、解析列表和平铺列表，随后再处理字偶距和注音。

不可拆的长分组仍可超出通用容器。显式换行后的标点按原文另起一行。日文整段优化在既有单元之间选择断点，详见[日文排版](jp-font-sidebearings.md)。

## 用输入定位回归

以下条件取自[真实 Skia 断行测试](../packages/src/compress-text/__tests__/breaking.test.js)。默认字号 20、注音字号 6、左对齐，具体行数也取决于字体和样式。

| 输入或操作 | 期望行为 | 首先检查 |
| --- | --- | --- |
| `前前A[日(x)]B`，宽 80 | 与 `前前A日B` 一样在 `日` 后换行 | 标记是否错误进入 `visible` |
| `X 100\u00A0ATK`，`ygo-en`，宽 75 | 第一行 `X`，下一行保留整个 `100 ATK` | NBSP 的测量项与断点是否混淆 |
| `前甲 ，乙`，宽 48 | 三行依次为 `前`、`甲 ，`、`乙` | 空格前后的禁则 |
| `甲。乙。` 或 `[甲(こう)]。乙`，宽 25 | 自动换行后句号不出现在行首 | 超宽回退是否重新检查跨项边界 |
| `[很长的文字()]。` | 空读音仍保留分组，句号跟随前文 | `atomic` 是否保留到回退 |
| IVS、组合浊点、复合 emoji | 不在字素内部换行 | UTF-16 坐标和 `Intl.Segmenter` |

[解析单测](../packages/src/compress-text/__tests__/split-break-word.test.js) 检查原文往返、非法括号、控制符和字素边界。[试排回归](../packages/src/compress-text/__tests__/trial-layout.test.js) 检查断点进入高度搜索后是否一致。

## 断行规则与字素边界

`css-line-break` 根据[行分隔数据](https://github.com/niklasvh/css-line-break/blob/master/src/LineBreak.txt)给出候选断点，`Intl.Segmenter` 排除字素内部的断点。遇到特殊 Unicode 字符时，先固定运行环境和最小输入，分别检查候选断点和字素边界，再检查标记分组与超宽回退。

将最小输入加入 [breaking-cases.js](../tools/perf/breaking-cases.js)，用[布局对照工具](text-layout-performance.md)同时核对断点和实际输出，确认没有拆开组合字符或丢失控制符。
