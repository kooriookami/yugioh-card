# 卡片字段与 CompressText 排版流程

[设计索引](README.md) · [2.0 字段迁移](../docs/migration/index.md) · [日文专用排版](jp-font-sidebearings.md)

改卡面位置先看具体卡片的 `draw…` 和样式表，改跨卡种的测量、断行、注音再进入 [CompressText](../packages/src/compress-text/compress-text.ts)。两层之间传递的是本次排版需要的字号、宽高和行为选项。用户 JSON 不直接控制内部的测量模式和搜索参数。

## 从卡片字段找到代码

以 [YugiohCard](../packages/src/yugioh-card/index.ts) 为例，`YugiohCardData` 定义输入，类上的 `data` 给出默认值，`style` 选择语言或预设，`draw()` 依次更新卡片元素。其他四种卡片的入口见[索引](README.md)。

| 要改的内容 | 对外字段 | 进入渲染器的位置 |
| --- | --- | --- |
| 名称、颜色、对齐、渐变 | `name`、`nameColor`、`nameTextAlign`、`applyNameGradient`、`nameGradientColor1`、`nameGradientColor2` | `drawName` 设置卡名容器和渐变，名称样式决定是否走日文单行适配 |
| 文本框与排版 | `cardText`、`cardTextAlign`、`compressCardTextSegments` | `drawCardText` 传入 `text`、`textAlign` 和 `compressSegments`。选择有无类型行或魔陷的起点，再扣除实际占用高度 |
| 灵摆区 | `pendulumEffect`、`pendulumScale` | `drawPendulumEffect` 与 `drawPendulumScale` 分开。效果栏不接收主正文的指定段列表 |
| 文字大小和描边 | `bodyTextFontSizeScale`、`bodyTextStrokeWidth` | 主正文和灵摆效果共用倍率。描边还传给种族类型行，对应注音也有 `rtStrokeWidth` |
| 类型和底框 | `monsterTypeLine`、`cardLayout`、`monsterFrame`、`pendulumFrame` | `drawMonsterTypeLine` 接收整行文字。`cardFrameUrl` 负责选底图 |
| 卡面实际尺寸 | `renderScale` | [Card.applyCardScale](../packages/src/card/index.ts) 调整 Leafer 的尺寸与缩放。浏览器还处理设备像素比 |

样式定义见 [style-types.ts](../packages/src/card/style-types.ts)。`inheritProp` 使栏位可继承公共文字选项。现代 OCG 的 `cardText.top` 表示有类型行时的坐标，`topWithoutTypeLine` 用于无类型行，魔陷可覆盖 `spellTrapTop`、`spellTrapLineHeight`。不要再通过类型行高度推算正文起点。

## 一次完整排版

`CompressText` 是 Leafer `Group`。入口 `set()` 先判断是否能复用结果，详见[更新与性能](text-layout-performance.md)。需要重新测量时，`compressText()` 依次执行下列步骤。

| 阶段 | 主要方法 | 此后可以使用的结果 |
| --- | --- | --- |
| 准备 | `getGlyphMetrics`、`resetCompressionState`、`rebuildParseCache`、`resetGroup` | 本轮字体、标点规则、解析项和新绘制组，清除上一轮的倍率 |
| 先测正文 | `createRubyNode` → `applyOverflowFallback` | 用真实宽度决定是否拆超宽纯文本，得到最终的相邻项关系 |
| 再测读音 | `createRuby` 内计算 `pairGapEm`、创建 `rtNode`、`fitAnnotationWidths`、`relayoutBody` | 母字与读音的试排宽度、初步行数和位置 |
| 选择布局 | `#layoutJpParagraphs` 或 `compressRuby` → `alignRuby` | 成功的日文整段方案已定位正文和读音。其余情况先定正文位置，再用 `#layoutJpReadings` 或 `placeRt` |
| 输出 | `createGradient` → `createBounds` → `add` | 最终样式、逻辑边界和子节点。随后卡片收集实际可见资源 |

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

`normalWidth` 保留初始字号的测量，`originalWidth` 是当前字号尚未横压的宽度，`width` 是本轮正文实际占宽。两侧补白另存。`pairGapEm` 以 em 保存原始字偶距，`gapBefore` 是同行确认后的实际间隔。原生 `Text` 和 [BodyRun](../packages/src/compress-text/body-run.ts) 都要让节点位置与这些数值一致。

### 断行、对齐和边界各自决定什么

- [断行单元](text-breaking.md)决定允许换行的位置。[行边标点](line-edge-punctuation.md)与同一行的读音共同影响可容纳宽度。
- [高度与横向压缩](compress-text-height-fix.md)决定指定段、末段和小字号。`relayoutBody()` 在每次试排时恢复上次隐藏的行尾空格并重置坐标。
- 通用 `alignRuby()` 先收行首空白。居中、右对齐包含末行。两端对齐只分配正的剩余宽度，至少需要两项，显式换行结尾不拉开。末行通常保留自然宽度，末段已横压或启用内部 `textJustifyLast` 时也会尝试分配。
- `createBounds()` 读取各行最后有效项的右边界，计入右补白和行末挤量，再应用组缩放。右对齐文本的 `bounds.width` 可以包含左侧空白，不能当成字形墨迹之和。

## 注音排版

`[正文(注音)]` 的读音和母字一起换行。下面描述通用路径。日文卡名和效果正文还可以在最终母字位置上按[假名轮廓和相邻读音](jp-font-sidebearings.md)调整。内部 `rtScaleXOverride` 为 `null` 时自动适配，数值表示固定倍率，`1` 表示固定原宽。固定倍率不进入通用读音宽度搜索。

### 从自然宽度到借位

令 `B` 为已计入正文横压的母字宽，`R` 为读音测量宽，`E = rtFontSize × fontSizeScale`。宽度函数见 [body-scale.ts](../packages/src/compress-text/layout/body-scale.ts)。

1. 长读音若 `R > B`，通常压至 `max(B, 0.6 × R)`。短读音若小于 `0.9 × B`、母字和读音都至少两个字素且未指定注音字距，则尝试增加字距到该目标。每个间隔上限为 `(当前正文字号 − rtFontSize / 2) × fontSizeScale`。
2. 令 `A` 为适配及拉开字距后的读音宽度。单侧伸出量为 `(A − B) / 2 + 描边外扩量`。正值需要空间，负值表示这侧能让给邻字的空白。
3. [AnnotationLine](../packages/src/compress-text/layout/annotation-overhang.ts) 将每侧的借位需求限制在 `E` 内。两组读音之间可借的空间来自中间正文和两侧短读音的余白。空间不足按各自需求比例分配。负字距导致两组读音相撞时，先回收必要的负间隔。
4. 每组取左右可借宽度中较小者，两侧对称借位，仍不足的部分等量写入 `paddingLeft` 和 `paddingRight`。首末读音不能借走行边已收掉的标点空白或待清理的行尾空格。

例如旧样本 `の[X(エクシーズ12121212)][素(そ)]` 中，`X` 宽约 18.82 px，读音压至 60% 后仍约 81.43 px。忽略描边，每侧需要 31.31 px。左右分别可借 13.00 和 8.22 px，所以两侧各借 8.22 px、各补 23.09 px。这组数值用来说明通用公式，换字体或改用日文专用定位后需重新测量。

### 为什么放不下时还会再试一个字

右边追加一个字，可能让最后一组读音借到更多空间，从而同时减少左右补白。`layoutAnnotationLines` 用 `minimumWidth` 判断继续试探是否有意义，行确定后才写入具体补白。指定段压缩和高度试排沿用同一规则。

不可拆分组独占一行仍超宽时，`fitAnnotationWidths()` 允许突破常规 60% 的下限。令 `B₀` 为未横压的母字宽度，对 `0.6R > B₀` 的读音，把下限改为 `B₀ + (0.6R − B₀) × k`。同一组共用 `k`，在 0 到 1 之间最多二分 32 次。单行日文卡名在所有母字本身放得下时，会合并检查所有读音，防止一组读音独占整行。

通用 `placeRt()` 以母字逻辑中心定位，纵向偏移 `rtOffsetY × fontSizeScale`。增加读音字距时额外补偿半个间隔，抵消引擎把末字之后的字距也计入宽度的影响。

## 2.0 公开参数命名

字段按渲染职责命名。`cardText` 可容纳召唤条件、效果或背景文字。`monsterTypeLine` 表达完整的「龙族／灵摆／效果」，`cardLayout` 选择版式，`monsterFrame` 选择底框。`show…` 控制显隐，`applyNameGradient`、`roundCorners` 和 `renderBackSide` 描述绘制行为。`cardNumber` 和 `password` 分别保存印刷编号和密码，后者用字符串保留前导零。

迁移完整列表维护在[升级指南](../docs/migration/index.md)。追查旧代码时尤其注意这些需要转换值的字段。

| 旧输入 | 当前输入 | 容易误解的地方 |
| --- | --- | --- |
| `descriptionZoom` 与 `scale` | `bodyTextFontSizeScale` 与 `renderScale` | 一个影响测量和换行，另一个改变整个画布 |
| `firstLineCompress` | `true` 转为 `compressCardTextSegments: [1]`，`false` 转为 `[]` | 选的是首个显式段 |
| `descriptionAlign` | `true` 转为 `cardTextAlign: 'center'`，`false` 转为 `'justify'` | 还可选 `left`、`right` |
| `arrowList` | `linkArrows` | 只用 1 到 8 的有效整数方向，去重后既画箭头又计算 LINK |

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

## 回归与沿革

查[通用排版测试](../packages/src/compress-text/__tests__/compress-text.test.js)、[日文注音测试](../packages/src/compress-text/__tests__/jp-ruby.test.js)和[连续更新测试](../packages/src/compress-text/__tests__/updates.test.js)。同一输入应分别核对新建和更新后的行号、正文补白、读音位置和边界。

[Issue #35](https://github.com/kooriookami/yugioh-card/issues/35) 对应的内部整理与 2.0 字段迁移分属不同阶段。历史提交 `0b3d305` 中的 `firstSegmentScaleX` 已扩展为按段索引的 `segmentScaleX`。`descriptionZoom`、`firstLineCompress` 等旧名只用于读旧数据和历史对照。
