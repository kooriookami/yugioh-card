# 游戏王矢量素材图谱

在仓库根目录运行 `pnpm atlas` 打开[素材库](index.html)。也可以从 `pnpm test:pages` 首页进入。图谱直接读取仓库里的 SVG 与配方。导出的 SVG 可独立打开。

[SVG 接入说明](INTEGRATION.md)给出五类卡片的图层顺序、取景与坐标。「全部用途」可筛选 210 件运行时素材和 238 件参考素材。详情给出相对 `resourcePath` 的路径。图谱由开发工具维护，渲染库和文档站只读取[运行时资源](../../src/assets/yugioh-card/)。另见[实卡对照与待核实项](VALIDATION.md)。

如需双击 `index.html` 打开，请先在根目录运行 `pnpm atlas:offline`。首次克隆或更新图谱后重新执行即可。生成的 `output/svg-atlas.js` 仅供本机预览，不提交。保留仓库目录结构，以便读取 SVG、测量记录和样式。使用 `pnpm atlas` 无需生成这个文件。

## 素材库

- 按系列、分类、字样、字体或编号搜索。点击素材查看 SVG、画布大小、整卡坐标和分层部件。
- [全部属性球](index.html#attributes)可查看 82 件成品。另有[第 11 期球面放大对照](preview/attribute-faces.png)，每组左侧为 PSD 智能对象，右侧为 SVG。
- [Rush Duel 属性球](index.html#rush-attributes)包含九种属性的日文、简中成品。编号 318–335 为完整图标，373–381 为主字。主字采用 FOT-キアロ Std B。另见[九字放大对照](preview/rd-font.png)。
- 灵摆刻度可放大查看[蓝宝石](index.html#asset-236)和[红宝石](index.html#asset-237)。两枚刻度均为 90 × 70 px，明暗分界与两端尖角位于 y = 35，高光中心位于 y = 34。[灵摆罩层](index.html#asset-235)支持原图对照。
- [场地中心卡](index.html#field-center)包含简中、繁中、日文、英文金框、背景和两种卡背徽标。卡背默认使用普通版。
- 点击“下载 SVG”保存当前文件。滚轮或双指缩放，拖动画面平移，双击切换原大，左右方向键切换素材，Esc 关闭。

## 原图对照

193 件项目对应素材保留接入前的位置和尺寸。要和历史图片对照，点击「选择原素材目录」，选择本机另存的原素材目录，目录下应包含 `yugioh/image/` 等路径。左侧显示本机原图，右侧显示当前 SVG，拖动中线调整比例。当前运行时目录仅含新版素材。

| 对齐方式 | 适用场景 |
| --- | --- |
| 图案对齐 | 默认选项。对齐可见图案中心，属性球按球心对齐，保留外伸笔画 |
| 原尺寸居中 | 两张图按各自像素尺寸居中，检查尺寸与留白 |
| 整卡坐标 | 保留原图与新图在卡片上的实际位置差 |

## 拼装台

在[拼装台](index.html#studio)选择卡型、语言和部件。现代 OCG 和灵摆可以选择 [20 周年](index.html#asset-115)、[25 周年](index.html#asset-445)或 [10000](index.html#asset-446) 钢印。Rush Duel 的「版权行」默认选「无」。选择「日文」可单独叠加 [448 号版权行](index.html#asset-448)，切换卡片语言不改变这项选择。可在本机加载插画检查比例。导出 SVG 保留插画开口，保存配方可在本机重建。独立素材均按自身尺寸导出。

整卡采用 59 × 86 mm、600 ppi，项目画布为 1394 × 2031 px。左上角为原点，坐标向右、向下递增。场地中心卡画布为 1488 × 2079 px。位置与尺寸差值见 [项目对照表](data/positions.csv)，表中差值为当前值减项目值。

## 系列索引

[素材索引](data/grid-index.csv)列出 448 件 SVG。素材按网格顺序从 001 连续编号到 448。搜索时可输入 1、001 或 No.1。没有对应编号的数字会按字样搜索，例如输入 10000 可以找到 [446 号钢印](index.html#asset-446)。详见[数据说明](data/README.md)。

| 系列 | 编号 | 件数 |
| --- | --- | ---: |
| [现代 OCG](index.html#asset-1) | 001–222、[445](index.html#asset-445)–[447](index.html#asset-447) | 225 |
| [灵摆](index.html#asset-223) | 223–237 | 15 |
| [第 2 期](index.html#asset-238) | 238–299 | 62 |
| [Rush Duel](index.html#asset-300) | 300–404、[448](index.html#asset-448) | 106 |
| [可组合卡背](index.html#asset-405) | 405–413 | 9 |
| [场地中心卡](index.html#asset-414) | 414–444 | 31 |

各系列先排透明框、底纸和插画框，接着排图标、标记等成品，分层部件排在系列末尾。各组都按通常、效果、仪式、融合、同调、超量、连接、衍生物、魔法、陷阱的顺序排列，跳过该系列没有的卡种。第 2 期的天空龙、巨神兵、翼神龙排在融合之后。

属性按地、水、炎、风、光、暗、神、魔、陷排列，同一属性按简中、繁中、日文、韩文、英文、德文、星光体排列。箭头从正上方起顺时针排列，每个方向先暗后亮。

## 维护流程

1. 先用[复用表](data/reuse.csv)查源件与衍生关系。图谱有 227 件源件和 221 件衍生成品。源件可直接编辑。调整衍生图时编辑源件、[清单](data/manifest.json)的 `reuse.rules` 或[组合逻辑](kit/compose.mjs)中的 `sharedIconPlan`。更改运行时范围时同步[路径规则](kit/integration.mjs)、[校验](kit/verify.mjs)和[接入说明](INTEGRATION.md)。
2. 在仓库根目录运行 `pnpm atlas:sync` 预览变更，确认后运行 `pnpm atlas:sync --write`。同步会重建受影响的独立成品，复制运行时资源，更新清单和五份 CSV 中的摘要或字节数。遇到衍生成品的独立修改或未登记的尺寸变化会停止写入。
3. 更改了位置、视口、轮廓或用字时，按[数据说明](data/README.md)复核相应测量表、定位条件、配方与比对图。同步命令不会重新测量或生成新的渲染基线。
4. 运行 `pnpm atlas:check` 核对文件、配方、路径及运行时副本，再执行 `pnpm atlas:render` 校验实际落版。用 `pnpm atlas` 检查原大、缩放、对照及拼装。修改脚本后执行 `pnpm exec eslint tools/svg-atlas`。

要从命令行导出，先确保目标目录存在且文件名未占用。在仓库根目录可执行以下示例。

```sh
node tools/svg-atlas/kit/render.mjs rush output/rush.svg
node tools/svg-atlas/kit/render.mjs asset-328 output/attribute.svg
node tools/svg-atlas/kit/render.mjs output/recipe.json output/composed.svg
```

第三条命令使用拼装台保存的配方，按实际文件名替换 `output/recipe.json`。
