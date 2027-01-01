# SVG 资源接入

五种卡片从 `resourcePath` 加载独立的 SVG。仓库的运行时目录是 [src/assets/yugioh-card](../../src/assets/yugioh-card/)。[图谱](README.md)负责维护源件、组合配方与测量记录，发布库不依赖图谱网页。

## 资源选择

`pnpm atlas` 中将「全部用途」切到「运行时」，可查看 [路径规则](kit/integration.mjs)选出的 210 件素材。另有 238 件用于制作与对照。「有原图记录」表示留有接入前尺寸记录的 193 件。图谱编号用于浏览，资源按相对路径识别。

| 系列 | 运行时数量 | 绘制方式与示例 |
| --- | ---: | --- |
| [现代 OCG](../../packages/src/yugioh-card/index.ts) | 98 | 10 种底纸共用一个插画框。通常怪兽用 [011 底纸](assets/yugioh/image/card-normal.svg)、卡图、[021 插画框](assets/yugioh/image/card-mask.svg)。[001 整框](frames/modern/normal.svg)用于对照。 |
| 灵摆 | 7 | 6 种底纸共用 [235 罩层](assets/yugioh/image/card-mask-pendulum.svg)。刻度宝石已画在罩层里，刻度数字和说明仍由卡片类绘制。沿用现代 OCG 的属性、星位和文字资源。 |
| [第 2 期](../../packages/src/yugioh-series-2-card/index.ts) | 31 | 9 种底纸共用 [256 罩层](assets/yugioh-series-2/image/card-mask.svg)。属性球、等级星和魔陷图标按二期尺寸独立导出。 |
| [Rush Duel](../../packages/src/rush-duel-card/index.ts) | 39 | 6 张异形透明整框（[通常怪兽示例](frames/rush/normal.svg)）和 33 件图标、铭牌、版权行等。保留空盾牌与动态等级数字。 |
| [可组合卡背](../../packages/src/yugioh-back-card/index.ts) | 9 | 4 张旋纹底纸、厂标、注册标志和 3 张游戏徽标。沿用各自独立开关及位置。 |
| [场地中心卡](../../packages/src/field-center-card/index.ts) | 26 | 18 种背景、4 种语言金框和 4 件可组合卡背部件。固定配色的合成图仅用于核对。 |

[同步脚本](kit/sync.mjs)通常移除图谱路径的 `assets/` 前缀。Rush Duel 整框与场地中心卡背走独立映射。供对照的合成卡背、出血图和制作部件不进入运行时目录。用户提供的插画单独由 `artwork` 加载。

### Rush Duel 的右上角

1. [通常怪兽整框](frames/rush/normal.svg)对应 `rush-duel/image/card-normal.svg`。所有六种整框都含折角、阴影和效果栏。整框从 (0, 0) 覆盖到 (1394, 2031)，属性球、等级、攻守铭牌和文字独立绘制。
2. 白色占位底位于插画下方。插画按 `cover` 顶部居中，放在整框下方。右上斜边与纸面共享连续底纹。外沿圆角由 `roundCorners` 控制。
3. [闪膜采样](../../packages/src/card/rarity.ts)在插画取景矩形内读取整框透明度的补值，扣除独立图标、数值栏、极限攻击力铭牌和 LEGEND 的遮挡。彩虹膜还乘以插画自身透明度。PSER 在卡纸上另有十字膜。详见[卡面反光](../../design/name-finish.md#卡面反光)。

### 版权行与底部字标

- 现代 OCG 和灵摆按 `copyrightLanguage` 选择版权行。日文黑、白两版共用左上角 (517, 1939)，右端 x = 1259。简中和英文右端 x = 1256。三种文字的垂直中心均取 y = 1955。
- Rush Duel 的 [404 号底部字标](layers/rush/wordmark.svg) 已包含在整框内，局部画布左上角在 (544, 1937)。[448 号日文白色版权行](assets/rush-duel/image/copyright-jp-white.svg) 独立绘制在 (76, 1915)，宽 449 px、高 32 px。与二期一样，`copyrightLanguage` 可选空字符串或 `jp`，RD 默认为空。拼装台对应 `copy`，独立于卡片语言。

### 拼装与语言

- 制作端可按 [配方](kit/compose.mjs)共用轮廓。交付时同一图标按现代、二期、RD 各自的尺寸和目录保留独立 SVG。属性球交付含主字、注音和反光的成品，标准字保留字体提取的轮廓。外伸笔画保留扩展视口，禁止再按球形裁字。
- 现代属性球按当前语言分支，简繁共用简中成品。繁中补充图和德文样例留在图谱。二期用日文版，RD 用简中与日文版。用户可编辑的卡名、效果、数值和注音继续采用项目排版。
- 现代 OCG 与灵摆的 `stamp` 默认为空。三款钢印的主体均以 70% 不透明度将 `#eae8e6` 正片叠底到效果文字下方，素材本身不带固定高光。
  - `'20th'` 使用 [115 号钢印](assets/yugioh/image/stamp-20th.svg)，落版为 (472, 1532, 445, 358)。
  - `'25th'` 使用 [445 号钢印](assets/yugioh/image/stamp-25th.svg)，落版为 (532, 1523, 372, 385)。两款周年钢印按字样中线对齐，右侧星芒不参与居中。
  - `'10000'` 使用 [446 号钢印](assets/yugioh/image/stamp-10000.svg)，落版为 (195, 1565, 1011, 302)。按万物创世龙实卡的攻守分隔线校准位置，四个 0 的下沿略低于分隔线。
- 现代 OCG 与灵摆选择 `parallel: 'millennium'` 时才加载 [447 号千年纹样](assets/yugioh/image/parallel-millennium.svg)。[千年膜](../../packages/src/card/rarity-millennium.ts)只采样其透明度，从 (−489.5, −208) 开始，以 1382.5 px 为周期在全卡平铺。图谱记录的是 1400 × 1400 的原生视口。
- 场地中心卡正面按 `card-mask-{sc,tc,jp,en}.svg` 选择金框。正面默认 `language: 'sc'`、`background: 'silver'`，英文金框选 `en`。背景用具名色样，主键由 [清单](data/manifest.json) 的 `standard.fieldCenterPSD.backgrounds` 提供。
- 场地中心卡背面默认普通标志，可选 20 周年。外圈有 18 色，中心有 17 种彩色底纹。用 `standard.fieldCenterPSD.opening` 裁切中心，按顺序叠魔法阵、所选标志和金框。使用 441–444 号部件（[魔法阵](layers/field-center/medallion.svg)、[普通标志](layers/field-center/crest.svg)、[20 周年标志](layers/field-center/crest-20th.svg)、[金框](layers/field-center/frame-edge.svg)），目标放在 `field-center/image/`。正面共 72 种、背面共 612 种组合，按需拼装。

## 落版坐标

按 59 × 86 mm、600 ppi 采用项目既有 1394 × 2031 画布。场地中心卡使用 1488 × 2079。[取景与锚点](../../packages/src/card/frame-layout.ts)使用设计像素。下表四元组依次为左、上、宽、高。接入前坐标和差量见[插画与开口](data/artwork.csv)、[项目对应表](data/positions.csv)和[条件位置](data/variants.csv)。

| 版式 | 插画取景 | 上层框 | 落版说明 |
| --- | --- | --- | --- |
| 现代 | 170, 375, 1054, 1054 | 91, 296, 1212, 1212 | 罩层含阴影留白，插画位置保持原值 |
| 灵摆 | 94, 364, 1206, 1206 | 68, 338, 1258, 1600 | 插画宽高各加 1，延伸到半透明下窗。双刻度中心为 (144, 1355)、(1250, 1355) |
| 第 2 期 | 202, 468, 990, 1100 | 126, 397, 1142, 1242 | 保留上下压线余量，魔陷图标改为 88 × 88，重算括号与文字位置 |
| Rush Duel | 70, 200, 1254, 1260 | 0, 0, 1394, 2031 | 插画高度加 2，LEGEND 的 y 改为 214，极限攻击力铭牌移到 (190, 1254) |
| 场地中心卡 | 90, 86, 1308, 1907 | 0, 0, 1488, 2079 | 插画下移 1。通光截线是测量记录，实际裁切取异形轮廓 |

落版坐标和字号用整数，曲线控制点及字形内部变换保留精度。以裁切外沿建立对称轴，共用位置取统一锚点，避免把扫描倾斜、套印偏移或网点当作设计差异。现代与灵摆的属性球中心都为 (1230, 159)，宽视口按球心补偿。星位按 `standard.anchors` 及条件表选取，先把项目的右锚点换算为左上角，避免重复偏移。图谱拼装台为了导出透明开口可以用完整框，运行时按照表中的顺序分层绘制。

## 文字与标记

可编辑文字继续按字体排版。带属性球时，现代日文默认左齐卡名从 x = 112 起，末笔最远到 1144。[现代英文](../../design/compress-text-refactor.md#英文卡名魔陷标签与类型行)卡名从 x = 105 起，宽 1035。其他现代卡名取 116、1033。第 2 期取 147、953，Rush Duel 取 71、1025。

现代日文魔陷图标左上角为 (1156, 261)，圆心为 (1192, 297)。英文左上角为 (1151, 263)，圆心为 (1187, 299)。灵摆数字以宝石中线为轴。日文类型行和正文的行数预算见[日文排版](../../design/jp-font-sidebearings.md)。

- 现代卡片的星位与阶级左右对称。连接箭头的直向底边与插画内框共线，斜向箭头跨过开口。局部闪膜先扣除完整箭头，只给点亮的红色内芯补回反光。双刻度的宝石从罩层透明度中分离，文字保持独立。
- Rush Duel 的魔陷标签从 x = 105 开始。图标位置由语言、魔法或陷阱、标记类型决定，文字在图标前的可用宽度内排成一行。

## 验证

- `pnpm atlas:sync` 预览源件、组合图和运行时副本的差异。`pnpm atlas:sync --write` 写入更新。`pnpm atlas:check` 校验清单、依赖、SVG 与副本摘要。
- `pnpm atlas:render` 通过五个卡片类逐项切换数据，等待 [card.ready](../../design/card-ready.md)，核对可见图层的路径、视口尺寸、左上坐标、插画取景和 127 组条件位置。千年纹样没有独立的图片节点，另行核对原生尺寸和切换闪膜前后的资源依赖。
- `pnpm test` 覆盖取景、遮罩、长文本、罕贵度和切换后的导出。浏览器入口为 `pnpm test:pages`。核对 [Edge 与 Skia 渲染基线](data/frame-checks.csv)时还需检查最终整卡导出。扫描实测、适用范围和待核实项见[实卡对照](VALIDATION.md)。
