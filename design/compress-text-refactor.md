# 卡片字段与 CompressText 排版流程

[设计索引](README.md) · [卡片参数](../docs/reference/cards/yugioh.md) · [日文专用排版](jp-font-sidebearings.md)

改卡面位置先看具体卡片的 `draw…` 和样式表，改跨卡种的测量、断行、注音再进入 [CompressText](../packages/src/compress-text/compress-text.ts)。两层之间传递的是本次排版需要的字号、宽高和行为选项。用户 JSON 不直接控制内部的测量模式和搜索参数。

## 从卡片字段找到代码

以 [YugiohCard](../packages/src/yugioh-card/index.ts) 为例，`YugiohCardData` 定义输入，类上的 `data` 给出默认值，`style` 选择语言或预设，`draw()` 依次更新卡片元素。其他四种卡片的入口见[索引](README.md)。

| 要改的内容 | 对外字段 | 进入渲染器的位置 |
| --- | --- | --- |
| 名称、颜色、对齐、材质 | `name`、`nameColor`、`nameTextAlign`、`nameFinish`、`animateLight` | `drawName` 传入名称样式，`setCardName` 根据母字排版生成[材质层](name-finish.md)。基础罕贵度 `rarity`、全卡闪膜 `parallel` 与卡名共用光照时钟和入射光方向，不参与排版 |
| 文本框与排版 | `cardText`、`cardTextAlign`、`compressCardTextSegments` | `drawCardText` 传入 `text`、`textAlign` 和 `compressSegments`。按版式和类型行选择起点，按纸面下沿或攻守线确定高度 |
| 灵摆区 | `pendulumEffect`、`pendulumScale` | `drawPendulumEffect` 与 `drawPendulumScale` 分开。效果栏不接收主正文的指定段列表 |
| 文字大小和描边 | `bodyTextFontSizeScale`、`bodyTextStrokeWidth` | 主正文和灵摆效果共用倍率。描边还传给种族类型行，对应注音也有 `rtStrokeWidth` |
| 类型和底框 | `monsterTypeLine`、`cardLayout`、`monsterFrame`、`pendulumFrame` | `drawMonsterTypeLine` 接收整行文字。`cardFrameUrl` 负责选底图 |
| 卡面实际尺寸 | `renderScale` | [Card.applyCardScale](../packages/src/card/index.ts) 调整 Leafer 的尺寸与缩放。浏览器还处理设备像素比 |

样式定义见 [style-types.ts](../packages/src/card/style-types.ts)。`inheritProp` 使栏位可继承公共文字选项。现代 OCG 的 `cardText.top` 表示有类型行时的坐标，灵摆下栏可用 `pendulumTop` 覆盖，无类型行取 `topWithoutTypeLine`。魔陷可覆盖 `spellTrapTop`、`spellTrapLineHeight` 和 `spellTrapRtOffsetY`。各个起点由样式单独指定，类型行的实测高度不参与正文定位。

## 样式的字号和行距

[现代 OCG](../packages/src/yugioh-card/style/)、[第 2 期](../packages/src/yugioh-series-2-card/style/)和 [Rush Duel](../packages/src/rush-duel-card/style/) 的样式用印刷 pt 声明字号和基线间距。实卡校准优先取整数或一位小数。只有跨样本复核能稳定改善基线或断行时才细分。扫描值的小数位不能证明原稿的输入精度。

[换算函数](../packages/src/card/style-types.ts)以 0.0001 pt 为单位做整数运算，允许等值换算的样式保留四位小数。按 600 ppi 换算时，1 pt 对应 `600 / 72` 个逻辑像素，布局保留小数像素。

- `pt(4.5)` 得到 37.5 px。母字、注音和小字共用这个换算。
- `textLinePt(5, 5.1)` 表示字号 5 pt、基线间距 5.1 pt，行高倍率为 1.02。按首行基线定位的[日文正文](jp-font-sidebearings.md#先定位到栏位)先把字号和行距分别换成 px，再计算行框顶部与行高倍率。
- 文本框、基线位置、注音偏移、固定字距和描边使用逻辑 px。排版器和调试页读取换算后的数值。`bodyTextFontSizeScale` 由排版器应用，`renderScale` 和设备像素比只影响整卡输出。

[单位回归](../packages/src/card/__tests__/style-units.test.js)核对分数字号、四位小数行距和倍率。[行高与小字回退](compress-text-height-fix.md#一套行框贯穿测量和输出)说明切换字号后怎样计算每行的高度。

## 简中卡名、魔陷标签与类型行

[现代简中默认样式](../packages/src/yugioh-card/style/sc-style.ts)使用 `ygo-sc` 的原生进宽。以下坐标和固定字距用逻辑 px 表示。

| 栏位 | 字号 | 定位与字距 |
| --- | --- | --- |
| 卡名 | 13 pt | 带属性球时从 `(115, 95)` 起排，宽 1025。隐藏属性球时从 `x = 116` 起排，宽 1161。首段[单行适配](compress-text-height-fix.md#两种不同的横向压缩)，只在超宽时横压 |
| 魔陷标签 | 9.5 pt | 顶部为 251，右括号固定在 `x = 1224`。六种图标共用圆心 `(1191, 297)`，显示图标时左段从 `x = 947` 移到 `868`，约让出一个全角字 |
| 怪兽类型行 | 5.5 pt | 从 `(110.25, 1528.5)` 起排，字距 0.9，行框高 6.3 pt。类型行基线在正文首行上方约 42 px，灵摆卡两者一起上移 1.25 px |

[绘制类型行](../packages/src/yugioh-card/index.ts)时，简中和英文默认样式把 `／`、`/` 及紧邻的半角和全角空格统一成 `/`。保留词内空格和原始数据。自定义文字预设沿用输入。

校准卡名和魔陷标签时按卡名框四边定位，类型行按正文框定位。卡名只取普通印刷，排除压印、缺字和特殊字距。批量测量采用同印次样图，平卡扫描可用 NE02-SC030 和 BB01-SC046 复核。[整卡测试](../packages/src/card/__tests__/node-render.test.js)覆盖短名与长名、图标切换、类型行分隔符和灵摆位置。

## 英文卡名、魔陷标签与类型行

[默认英文样式](../packages/src/yugioh-card/style/en-style.ts)按栏位声明字号。[卡片绘制](../packages/src/yugioh-card/index.ts)先排[下栏正文](compress-text-height-fix.md#英文正文)，再用正文实际选中的字号档排类型行。上栏和自定义文字预设不参与这个选择。

| 栏位 | 字号 | 定位与字距 |
| --- | --- | --- |
| 卡名 | 19.2 pt | 使用 `ygo-en-name` 原生字距。有属性球时从 `(105, 53)` 起排，宽 1035。隐藏属性球时从 `x = 116` 起排，宽 1161。首段按单行适配，短卡名不拉伸 |
| 魔陷标签 | 8.7 pt | 顶部为 254.5，右括号从 `x = 1220` 起排。图标中心在 `(1187, 299)`，出现图标时左段向左移 75 px，右括号不动 |
| 怪兽类型行 | 常规 6.6 pt，小字 6.3 pt | 左端为 105，顶部为 1528.5，灵摆为 1527。两档行距都为 6.6 pt |

魔陷标签和类型行共用 [`ygo-en-race`](../src/assets/yugioh-card/yugioh/font/ygo-en-race.woff2) 的原生进宽和字偶距。两处实卡的大写比例略有差异，字体采用统一的字高，在 1000 UPM 下 `H` 高 651，`h` 对应的小型大写高 550。方括号和斜杠的留白、连字符的收紧都在字体内完成。类型行与[简中](#简中卡名魔陷标签与类型行)共用分隔符处理，保留 `Winged Beast` 等词内空格。

[生成脚本](../tools/fonts/build-en-race.py)从固定的 Git 版本读取原字体。运行 `python tools/fonts/build-en-race.py` 重建，追加 `--check` 可只核对成品。浅克隆可传入原版 WOFF2 路径。更新字体时同步[素材表](../tools/svg-atlas/data/fonts.csv)中的 SHA-256。

实卡核对时按卡框定位，卡名只取普通印刷样本。DUAD、DOOD、BPRO 和 BLZD 的 200 张普卡中，9 张卡框定位不稳，DUAD-EN007 的 `@` 和 BPRO-EN076 的 `★` 单独核对。其余 189 张中，88 张自然排开，101 张受宽度限制。[整卡测试](../packages/src/card/__tests__/node-render.test.js)检查卡名宽度、图标切换、类型行分隔符和换档后的实际墨迹。

## 字体特性

[样式表](../packages/src/card/style-types.ts)和 `CompressText` 分别用 `fontFeatures`、`rtFontFeatures` 控制母字与注音。两者都是区分大小写的四字符 OpenType 标签到布尔值的映射。值为 `true` 开启，`false` 关闭，未指定的标签沿用引擎默认值。栏位可覆盖整张特性表。样式切换显式传入两个属性，避免旧预设遗留特性。卡片数据由样式选择，不需要在 JSON 中配置特性。

```ts
// 单独排版时，切换同一字体中的早期字形。
const text = new CompressText({ text: 'αⅢ', width: 300, fontFamily: 'ygo-jp', fontFeatures: { OLDS: true } });
text.set({ color: 'red' });           // 省略属性，保留选择
text.set({ fontFeatures: undefined }); // 回到字体默认值
```

[特性规范化](../packages/src/utils/font-features.ts)保留有效标签，按标签排序并复制为不可变对象。相同开关换序无需重新测量。字形度量、字偶距和注音轮廓按字体和特性组合隔离。原生片段、逐字节点和注音统一经 [createTextLeaf](../packages/src/compress-text/feature-text.ts) 创建。

- 浏览器将同一份字体字节交给带 `featureSettings` 的 `FontFace`。Leafer 生成测量和绘制所用的字体串时才选取内部名称，样式和节点保留原 `fontFamily`。[字体就绪](card-ready.md#5-字体缓存为什么分两层)覆盖该步骤。
- Skia 设置 `font` 会重置特性，故在同步量宽和绘制时分别在指定字体后设置 `fontFeatureSettings`。结束后恢复画布状态与测量方法。未选取特性的节点直接使用 Leafer `Text`。

## 一次完整排版

`CompressText` 是 Leafer `Group`。入口 `set()` 先判断是否能复用结果，详见[更新与性能](text-layout-performance.md)。需要重新测量时，`compressText()` 依次执行下列步骤。

| 阶段 | 主要方法 | 此后可以使用的结果 |
| --- | --- | --- |
| 准备 | `resetCompressionState`、`rebuildParseCache`、`scGlyphs` 或 `getGlyphMetrics`、`resetGroup` | 本轮字体、标点规则、解析项和新绘制组，清除上一轮的倍率 |
| 先测正文 | `createRubyNode` → `applyOverflowFallback` | 用真实宽度决定是否拆超宽纯文本，得到最终的相邻项关系 |
| 再测读音 | `createRuby` 内计算 `pairGapEm`、创建 `rtNode`、`fitAnnotationWidths` | 母字与读音的试排宽度 |
| 选择布局 | `#layoutText` | [简中正文](compress-text-height-fix.md#简中正文)在段内选行并定位。日文整段排版同时定位读音。通用路径用 `compressRuby` 和 `alignRuby` 定位正文，再放置读音 |
| 输出 | 现代 OCG 正文按需调用 `fitLastLine`，然后 `createBounds` → `add` | 核对末行下伸，输出逻辑边界和子节点。随后卡片收集实际可见资源 |

正文在前，读音在后，原因是超宽回退会改变谁与谁相邻。断行前就把字偶距或读音位置写死，换行后容易把上一行的间隔带到行首。

### 看懂调试器里的对象

[layout/types.ts](../packages/src/compress-text/layout/types.ts) 定义了数据结构。代码中 `ruby` 保存**母字或普通正文**，`rt` 才是上方读音。没有读音的正文也有 `ruby`。

| 层级 | 例子与不变量 |
| --- | --- |
| `TextItem` | 一个 `ruby` 配一个 `rt`。`atomic` 表示被注音语法分组，即使 `rt.text` 为空也不可拆 |
| `BreakUnit = TextItem[]` | 同一个断行单元可以包含母字、句号和多个测量节点 |
| `HardBreakSegment = BreakUnit[]` | 按显式换行分段。内部段索引从 0 开始，传入的段号从 1 开始 |
| `parseList`、`flatItemList`、`rubyList` | 分别按断行单元、全部文字项、全部正文遍历。超宽回退后要一起刷新 |
| `rubyLineMap` | 按实际视觉行分组。一段可排成多行，行号为负的项不参与对齐 |

`normalWidth` 保存初始进宽，`originalWidth` 保存当前字号横压前的进宽，`width` 是实际占宽。两侧补白另存。`pairGapEm` 是原始字偶距，`gapBefore` 是同行确认后的实际间隔。整行高度由 `getLineHeight()` 给出，原生 `Text` 和 [BodyRun](../packages/src/compress-text/body-run.ts) 共用。

### 断行、对齐和边界各自决定什么

- [断行单元](text-breaking.md)决定允许换行的位置。[行边标点](line-edge-punctuation.md)与同一行的读音共同影响可容纳宽度。
- `rebuildParseCache()` 确定母字和硬换行段。单行日文卡名用所有可见母字的原生进宽计算[整名收紧量](jp-font-sidebearings.md#卡名的轮廓采样)，不把本次结果写回共享字偶缓存。固定的魔陷标签只使用基础字距。
- 带属性、左齐的[现代日文卡名](jp-font-sidebearings.md#卡名的单行试排)和[魔陷标签左段](jp-font-sidebearings.md#魔陷标签与种族行)可直接按首末位置排成一行。其余文本由[高度与横向压缩](compress-text-height-fix.md)确定独立段和字号档。`relayoutBody()` 在实际布局时恢复行尾空格并重置坐标。
- `alignRuby()` 先收行首空白，再按各行余量对齐。居中和右齐包含末行。通用两端对齐跳过硬换行，末行仅在末段已横压或启用 `textJustifyLast` 时拉开。[英文正文](compress-text-height-fix.md#英文正文)只调整词空。
- 对齐和 `createBounds()` 共用 `#lineEnd()` 读取末项、右补白和行末挤量。右对齐的 `bounds.width` 包含左侧空白。

## 注音排版

`[正文(注音)]` 的读音和母字一起换行。内部 `rtScaleXOverride` 为 `null` 时自动适配，数值表示固定倍率，`1` 表示固定原宽。固定倍率不进入通用读音宽度搜索。

现代日文 OCG 的卡名、魔陷标签左段、效果正文和灵摆上栏先排母字，再按可用空间横压读音。[日文专用注音](jp-font-sidebearings.md#卡名与效果正文的注音)在 `fitAnnotationWidths()` 中将 `rt.minWidth` 设为 0，母字两侧不为读音增加占宽。正文两端的读音可各伸出 `0.75 × rtFontSize × fontSizeScale`，伸出部分不计入 `bounds.width`。

现代日文卡名、正文和灵摆栏按[母字与注音的基线差](jp-font-sidebearings.md#先定位到栏位)设置 `rtOffsetY`。母字横压时，假名先按自己的字号、轮廓和笔画净距计算组宽，再在同行内避让和局部收窄。正文中的[独立字母](jp-font-sidebearings.md#带读音的独立字母)按读音长度和正文字身留位，通过 `pairGapEm` 分别调整两侧间距。这些间隔随母字横压，换行后只保留同行一侧。`rt.spacedLetter` 使注音优先按字母原宽试排，并影响组间避让权重。

下面的通用规则适用于其他自动注音场景，例如第二期卡名和未启用日文专用排版的 `CompressText`。

### 从自然宽度到借位

令 `B` 为已计入正文横压的母字宽，`R` 为读音测量宽，`E = rtFontSize × fontSizeScale`。宽度函数见 [body-scale.ts](../packages/src/compress-text/layout/body-scale.ts)。

1. 长读音若 `R > B`，通常压至 `max(B, 0.6 × R)`。短读音若小于 `0.9 × B`、母字和读音都至少两个字素且未指定注音字距，则尝试增加字距到该目标。每个间隔上限为 `(当前正文字号 − rtFontSize / 2) × fontSizeScale`。
2. 令 `A` 为适配及拉开字距后的读音宽度。单侧伸出量为 `(A − B) / 2 + 描边外扩量`。正值需要空间，负值表示这侧能让给邻字的空白。
3. [AnnotationLine](../packages/src/compress-text/layout/annotation-overhang.ts) 将每侧的借位需求限制在 `E` 内。两组读音之间可借的空间来自中间正文和两侧短读音的余白。空间不足按各自需求比例分配。负字距导致两组读音相撞时，先回收必要的负间隔。
4. 每组取左右可借宽度中较小者，两侧对称借位，仍不足的部分等量写入 `paddingLeft` 和 `paddingRight`。首末读音不能借走行边已收掉的标点空白或待清理的行尾空格。

例如母字宽 20 px、读音宽 100 px、无描边时，读音压至 60 px 后每侧仍伸出 20 px。若左侧可借 13 px、右侧可借 8 px，为了让读音居中，两侧各借 8 px、各补 12 px。

### 为什么放不下时还会再试一个字

右边追加一个字，可能让最后一组读音借到更多空间，从而同时减少左右补白。`layoutAnnotationLines` 用 `minimumWidth` 判断继续试探是否有意义，行确定后才写入具体补白。指定段压缩和高度试排沿用同一规则。

不可拆分组独占一行仍超宽时，通用路径可减少为读音预留的宽度。令 `B₀` 为未横压的母字宽度，对 `0.6R > B₀` 的读音，把下限改为 `B₀ + (0.6R − B₀) × k`。同一组共用 `k`，在 0 到 1 之间最多二分 32 次。通用绘制在这种情况下可以低于 60% 横向倍率。

通用 `placeRt()` 以母字逻辑中心定位，纵向偏移 `rtOffsetY × fontSizeScale`。增加读音字距时额外补偿半个间隔，抵消引擎把末字之后的字距也计入宽度的影响。

## 公开参数的含义

字段按渲染职责命名。`cardText` 可容纳召唤条件、效果或背景文字。`monsterTypeLine` 表达完整的「龙族／灵摆／效果」，`cardLayout` 选择版式，`monsterFrame` 选择底框。`show…` 控制显隐，`animateLight`、`roundCorners` 和 `renderBackSide` 描述绘制行为。`cardNumber` 和 `password` 分别保存印刷编号和密码，后者用字符串保留前导零。

- 卡名按模板与属性球预留宽度横压。各语言的起点、可用宽度及遮罩位置见[卡框与取景](../tools/svg-atlas/INTEGRATION.md)。
- 现代 OCG 正文和灵摆效果按[末行基线](compress-text-height-fix.md#现代-ocg-的末行基线)计算容量。怪兽与魔陷可各用自己的行高。英文通常怪兽按实际斜体度量，自动切小字时随字号重算。第 2 期正文从 `x = 149` 起排，有攻守栏时宽 704，通栏宽 1096。Rush Duel 的类型行与正文左对齐在 `x = 105`，正文宽 1184，下沿在 `y = 1890`。
- `custom1`、`custom2` 按各自的字面和注音高度排版。现代框的灵摆上栏容纳 5 行，带类型与攻守栏的下栏容纳 6 行。二期带类型行的正文容纳 3 行。切换卡面语言时继续测量所选预设的字体。
- `bodyTextFontSizeScale` 影响文字测量和换行，`renderScale` 缩放整张卡片。
- `compressCardTextSegments: [1]` 选择首个显式段，`[]` 表示未指定。段号与自动折出的视觉行号相互独立。
- `cardTextAlign` 默认值为 `justify`，还可选 `left`、`center`、`right`。
- `linkArrows` 只接受 1 到 8 的整数方向。去重后的方向集合决定点亮状态和 LINK 数值。[八个落点](../packages/src/card/frame-layout.ts)在亮暗切换时不移动。四支正向箭头的 1 px 底边与插画内框共线，四角箭头镜像排布。

### 中日英字段对照

规则书、卡片详情和检索页面的标签随用途而异。[简中规则书](https://source.windoent.com/yugioh/rulebook_2020_SC_ver7.pdf) · [日文规则书](https://img.yugioh-card.com/japan/howto/data/rulebook_masterrule20200401_ver1.0.pdf) · [英文规则书](https://img.yugioh-card.com/en/downloads/rulebook/SD_RuleBook_EN_10.pdf)

| 字段 | 简体中文 OCG | 日文 OCG | 英文 TCG |
| --- | --- | --- | --- |
| 卡名和属性 | 卡名、属性 | カード名、属性 | Card Name、Attribute |
| 等级和阶级 | 等级、阶级 | レベル、ランク | Level、Rank |
| 攻守数值 | 攻击力、守备力 | 攻撃力、守備力 | ATK、DEF |
| 主文本 | 怪兽信息、效果说明（规则书），效果文本（大陆卡查） | モンスター情報、効果説明（规则书），カードテキスト（Neuron） | Card Description（规则书），Card Text（Neuron） |
| 种族（检索） | 种族 | 種族 | Monster Type |
| 种族后的分类（检索） | 其他项目 | その他項目 | Card Type |
| 灵摆效果和刻度 | 灵摆效果、灵摆刻度 | ペンデュラム効果、ペンデュラムスケール | Pendulum Effect、Pendulum Scale |
| 魔法、陷阱图标 | 效果标记（规则书）、效果图标（官网） | 効果アイコン | Icon |
| 连接箭头和数值 | 连接标记、连接数值 | リンクマーカー、LINKの数値 | Link Arrows、LINK Rating |
| 印刷编号 | 卡编号（规则书）、卡片编号（赛事公告） | カードナンバー | Card Number |

## 回归验证

查[通用排版测试](../packages/src/compress-text/__tests__/compress-text.test.js)、[日文注音测试](../packages/src/compress-text/__tests__/jp-ruby.test.js)和[连续更新测试](../packages/src/compress-text/__tests__/updates.test.js)。同一输入应分别核对新建和更新后的行号、正文补白、读音位置和边界。

排查指定段压缩时，对照[段倍率与高度搜索](compress-text-height-fix.md)检查 `segmentScaleX` 的段索引。`lastSegmentScaleX` 记录末段自动倍率。简中各段可单独收窄，核对前段时查看该段节点的 `scaleX`。英文正文所有未独立指定的效果段共享自动倍率。
