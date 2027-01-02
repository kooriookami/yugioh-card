# 卡片渲染设计索引

这里记录卡片怎样绘制、为什么选用这些规则，以及改动后怎样验证。第一次读代码可以从[一张卡的绘制过程](#一张卡的绘制过程)开始。排查具体问题时，按下表进入专题。

## 按问题查找

| 现象或改动 | 设计说明 | 优先看哪段代码 | 对应回归 |
| --- | --- | --- | --- |
| 更换 SVG、校对插画开口和符号坐标 | [图谱接入规则](../tools/svg-atlas/INTEGRATION.md) · [实卡核对](../tools/svg-atlas/VALIDATION.md) | [卡框与取景](../packages/src/card/frame-layout.ts) | [按图谱落版核对](../tools/svg-atlas/kit/verify-render.mjs) |
| 首次显示用错字体、更新后导出旧图、加载失败后重试 | [卡片就绪、资源依赖与导出](card-ready.md) | [CardReadiness.update 和 draw](../packages/src/card/readiness.ts) | [就绪周期](../packages/src/card/__tests__/readiness.test.js) · [资源](../packages/src/card/__tests__/resources.test.js) |
| 新增罕贵度、复用材质或统一流光方向与速度 | [罕贵度材质表](name-finish.md#罕贵度材质表) · [材质复用与光效一致性规范](name-finish.md#材质复用与光效一致性规范) | [材质预设](../packages/src/card/rarity-metal.ts) · [光轴](../packages/src/card/rarity-math.ts) · [时钟](../packages/src/card/light.ts) | [光照一致性验收](name-finish.md#光照一致性验收) |
| 查找罕贵度和闪膜的参数，调整纹理间距、光强或分光角度 | [光谱与纹理取样](rarity-parameters.md#光谱与纹理取样) · [共享参数与材质差异](rarity-parameters.md#共享参数与材质差异) · [切面索引与显存](name-finish.md#切面索引与显存) | [取样预设](../packages/src/card/rarity-presets.ts) · [光照曲线](../packages/src/card/rarity-math.ts) · [CPU 合成](../packages/src/card/rarity-diffraction.ts) · [WebGL 合成](../packages/src/card/rarity-webgl.ts) | [卡面绘制](../packages/src/card/__tests__/rarity.test.js) · [压纹表](../packages/src/card/__tests__/rarity-relief.test.js) · [浏览器](../packages/src/card/__tests__/browser/index.html) |
| 调整彩虹膜的采样和十字碎闪的叠膜强度 | [连续彩虹膜](rarity-parameters.md#连续彩虹膜) · [彩虹底膜](rarity-parameters.md#彩虹底膜) · [十字纹](rarity-parameters.md#十字纹) | [彩虹膜取样](../packages/src/card/rarity-rainbow.ts) · [十字纹](../packages/src/card/rarity-parallel.ts) · [覆盖范围](../packages/src/card/rarity.ts) | [叠膜测试](../packages/src/card/__tests__/rarity.test.js) · [浏览器](../packages/src/card/__tests__/browser/index.html) |
| 金属框、钢印与防伪角标的反射参数 | [共用分光曲线](rarity-parameters.md#光滑表面的轻微分光) · [金属框](rarity-parameters.md#金属框) · [钢印](rarity-parameters.md#纸面与钢印) · [角标](rarity-parameters.md#防伪角标) | [金属框](../packages/src/card/rarity-metal.ts) · [钢印](../packages/src/card/stamp-light.ts) · [角标](../packages/src/card/corner-light.ts) | [卡面绘制](../packages/src/card/__tests__/rarity.test.js) · [角标](../packages/src/card/__tests__/corner-light.test.js) |
| 卡名箔面、描边或流光动画 | [卡名材质与光照](name-finish.md) · [普通箔面参数](rarity-parameters.md#卡名普通箔面) · [碎光参数](rarity-parameters.md#卡名碎光) | [setCardName](../packages/src/card/name-finish.ts) · [光滑箔面](../packages/src/card/foil.ts) · [切面分光](../packages/src/card/prism-light.ts) · [CardLight](../packages/src/card/light.ts) | [卡名字面](../packages/src/card/__tests__/name-finish.test.js) · [浏览器](../packages/src/card/__tests__/browser/index.html) |
| 卡面罕贵度、遮罩与动画合成 | [卡面反光](name-finish.md#卡面反光) · [素材取样与合成](name-finish.md#素材取样与合成) | [setRarity](../packages/src/card/rarity.ts) · [素材透明度](../packages/src/card/rarity-assets.ts) · [makeFilm](../packages/src/card/rarity-light.ts) | [卡面绘制](../packages/src/card/__tests__/rarity.test.js) · [浏览器](../packages/src/card/__tests__/browser/index.html) |
| 改了 JSON 字段，想追到文字节点和注音 | [卡片字段与排版流程](compress-text-refactor.md) | [CompressText.set 和 compressText](../packages/src/compress-text/compress-text.ts) | [通用排版](../packages/src/compress-text/__tests__/compress-text.test.js) |
| 注音组被拆开、长词溢出、手动换行影响段号 | [从原文到断行单元](text-breaking.md) | [parseBreakText](../packages/src/compress-text/breaking/split-break-word.ts) | [解析](../packages/src/compress-text/__tests__/split-break-word.test.js) · [换行](../packages/src/compress-text/__tests__/breaking.test.js) |
| 行首括号留白过大、句号恰好挤到下一行 | [行首行尾的标点留白](line-edge-punctuation.md) | [LinePunctuation](../packages/src/compress-text/layout/line-punctuation.ts) | [行边标点](../packages/src/compress-text/__tests__/line-punctuation.test.js) |
| 正文能放几行、末行笔画是否碰到攻守线 | [现代 OCG 的末行基线](compress-text-height-fix.md#现代-ocg-的末行基线) | [纸面范围](../packages/src/card/frame-layout.ts) · [字体下伸](../packages/src/compress-text/layout/baseline.ts) | [整卡墨迹](../packages/src/card/__tests__/node-render.test.js) |
| 正文突然变窄、切小字或超高，指定段倍率不符合预期 | [行高、横向压缩与小字回退](compress-text-height-fix.md) | [正文倍率](../packages/src/compress-text/layout/body-scale.ts) · [高度试排](../packages/src/compress-text/layout/trial-layout.ts) | [高度边界](../packages/src/compress-text/__tests__/height.test.js) · [试排一致性](../packages/src/compress-text/__tests__/trial-layout.test.js) |
| 简中卡名、魔陷标签、类型行的定位和效果栏断行 | [简中卡名、魔陷标签与类型行](compress-text-refactor.md#简中卡名魔陷标签与类型行) · [简中正文](compress-text-height-fix.md#简中正文) | [简中样式](../packages/src/yugioh-card/style/sc-style.ts) · [段落排版](../packages/src/compress-text/layout/sc-paragraph.ts) | [整卡断行与墨迹](../packages/src/card/__tests__/node-render.test.js) |
| 英文卡名、魔陷标签和类型行如何定位，类型行怎样跟随正文换档 | [英文卡名、魔陷标签与类型行](compress-text-refactor.md#英文卡名魔陷标签与类型行) | [英文样式](../packages/src/yugioh-card/style/en-style.ts) · [字体生成](../tools/fonts/build-en-race.py) | [整卡墨迹](../packages/src/card/__tests__/node-render.test.js) |
| 英文多段效果怎样共用字宽，六行何时变七行，灵摆上栏如何断行 | [英文正文](compress-text-height-fix.md#英文正文) | [分段与词空](../packages/src/compress-text/layout/en-paragraph.ts) | [临界值与断行](../packages/src/compress-text/__tests__/en-paragraph.test.js) · [整卡换档](../packages/src/card/__tests__/node-render.test.js) |
| 同一字体在不同卡片中切换字形、进宽或注音 | [字体特性](compress-text-refactor.md#字体特性) · [字体维护与复测](jp-font-sidebearings.md#字体维护与复测) | [绘制节点](../packages/src/compress-text/feature-text.ts) · [字体加载](../packages/src/utils/font-loader.ts) | [切换与绘制](../packages/src/compress-text/__tests__/font-features.test.js) · [就绪与重试](../packages/src/card/__tests__/font-registration.test.js) |
| 日文实卡的字距、断点、注音或首行位置与输出有差异 | [日文 OCG 的字距、断行与注音](jp-font-sidebearings.md) | [栏位样式](../packages/src/yugioh-card/style/jp-style.ts) · [字距](../packages/src/compress-text/jp-spacing.ts) · [整段选行](../packages/src/compress-text/layout/jp-paragraph.ts) | [字距](../packages/src/compress-text/__tests__/jp-spacing.test.js) · [断点](../packages/src/compress-text/__tests__/jp-paragraph.test.js) · [注音](../packages/src/compress-text/__tests__/jp-ruby.test.js) |
| 日文卡名首末位置、魔陷图标或种族行不齐 | [卡名单行试排](jp-font-sidebearings.md#卡名的单行试排) · [魔陷标签与种族行](jp-font-sidebearings.md#魔陷标签与种族行) | [单行跨度](../packages/src/compress-text/layout/jp-title.ts) · [标签布局](../packages/src/yugioh-card/jp-spell-trap-label.ts) · [术语](../packages/src/yugioh-card/monster-type-line.ts) | [标签](../packages/src/compress-text/__tests__/line-punctuation.test.js) · [种族行](../packages/src/compress-text/__tests__/jp-type-line.test.js) |
| 移动或改色触发整段重排、批量导出变慢 | [排版更新、缓存与性能验证](text-layout-performance.md) | [文字更新](../packages/src/compress-text/compress-text.ts) · [布局与像素对照](../tools/perf/check-layout.mjs) | [连续更新](../packages/src/compress-text/__tests__/updates.test.js) |
| 参数页、缩略图、在线编辑器显示不同，切换时旧导出干扰新卡 | [文档站与 Playground](docs-rework.md) | [示例注册表](../src/assets/demo/examples.js) · [编辑器](../src/components/YugiohCard.vue) | [导出状态](../src/components/__tests__/export-image.test.js) |

## 一张卡的绘制过程

1. **选卡种和数据。** 从[发布入口](../packages/index.ts)找到构造器。每个卡片类都定义自己的数据类型、默认值和 `draw()`。构造和后续的 `setData()` 都会触发同步预览。后续更新只合并传入且值不为 `undefined` 的字段。
2. **确定卡面。** 卡片类按版式决定可见元素和位置，有文字的栏位再选择[样式](../packages/src/card/style-types.ts)和排版参数。先在卡片的 `drawName()`、`drawCardText()` 等方法检查输入，随后再看排版器。
3. **排文字。** `CompressText` 解析文字、测量母字和读音、选择断点并定位。现代简中正文按词界和字距选行，日文有专门的母字与注音规则，英文效果段共用横向倍率。逻辑宽度决定换行，字形墨迹只占其中一部分。
4. **确认资源。** 绘制后按[可见节点](../packages/src/card/resources.ts)收集依赖。浏览器可能先显示备用字体，必需字体就绪后重测并更新相关位置。同步预览允许编辑器立即反馈，异步 `ready` 让导出等待最终排版和实际绘制。
5. **导出。** 每次更新后重新读取并等待 `card.ready`，再导出。连续更新可能共用一个待完成的 Promise。需要保留每一版图像时按顺序更新、等待、导出和保存。示例见 [Node 渲染](../src/server.js) 和 [浏览器编辑器](../src/components/YugiohCard.vue)。

### 五种卡片的入口

五种卡片共享 [Card](../packages/src/card/index.ts) 的画布、资源和就绪机制。表中尺寸为 `renderScale` 和设备像素比生效前的设计坐标。改动公共机制时可用[五类整卡渲染测试](../packages/src/card/__tests__/node-render.test.js)交叉检查。

| 卡种 | 实现与数据类型 | 设计尺寸 | 示例输入 |
| --- | --- | --- | --- |
| 现代 OCG | [YugiohCard](../packages/src/yugioh-card/index.ts) | 1394 × 2031 | [yugioh](../src/assets/demo/yugioh-demo.js) |
| 第 2 期 | [YugiohSeries2Card](../packages/src/yugioh-series-2-card/index.ts) | 1394 × 2031 | [yugioh-series-2](../src/assets/demo/yugioh-series-2-demo.js) |
| Rush Duel | [RushDuelCard](../packages/src/rush-duel-card/index.ts) | 1394 × 2031 | [rush-duel](../src/assets/demo/rush-duel-demo.js) |
| 场地中心卡 | [FieldCenterCard](../packages/src/field-center-card/index.ts) | 1488 × 2079 | [field-center](../src/assets/demo/field-center-demo.js) |
| 卡背 | [YugiohBackCard](../packages/src/yugioh-back-card/index.ts) | 1394 × 2031 | [yugioh-back](../src/assets/demo/yugioh-back-demo.js) |

## 排查示例 · 日文正文多出一行

先用同一份数据等到 `ready` 完成，核对字体、版式、正文框宽高和显式换行。通过 `pnpm play` 打开[排版调试页](../play/Play.vue)，选择 `BETB-JP060` 或 `INFO-JP057` 并切换「允许负字距」。对照[样卡实测结果](jp-font-sidebearings.md#用样卡区分字距与横压)，同时检查行数、每行字数和末段倍率。

- **第一处差异在某个词前后。** 先看原文能否在这里[断开](text-breaking.md)，再算相邻字距、[行边标点](line-edge-punctuation.md)和注音需要的空间。不能只数一行有多少字。
- **候选宽度相同，断点仍不同。** 检查[日文整段方案](jp-font-sidebearings.md)的启用条件、允许的负字距及回退原因。通用排版和整段选行的目标不同。
- **总行数相同，最后一段特别窄。** 检查显式分段、是否指定了压缩段，以及[各段怎样分配行数](jp-font-sidebearings.md#多段正文怎样分配行数)。每段的横向倍率可以不同。
- **断点相同，越往下偏得越多。** 优先核对行高和字号。各行都偏移相同距离则先看 `top`。最后检查[高度预算与压缩](compress-text-height-fix.md)，避免用移动文本框来补偿行距。

## 维护与验证

- [库清单](../packages/package.json)用包内条件导入 `#leafer` 选择引擎。浏览器和默认入口使用 `leafer`，Node 使用 `@leafer/node`，由 [Card](../packages/src/card/index.ts) 注册调用方提供的 Skia。[库构建](../vite.config.js)保留条件导入和清单映射，让源码与安装包都按实际运行环境选择入口。单一环境的调试页和 Node 工具直接导入对应的引擎。

- [矢量素材图谱](../tools/svg-atlas/README.md)维护 SVG 源件和落版数据。用 `pnpm atlas` 打开，更新源件后运行 `pnpm atlas:sync --write` 将运行时清单同步到 [静态资源目录](../src/assets/yugioh-card/)。`pnpm atlas:check` 核对内容与配方，`pnpm atlas:render` 用真实卡片类检查坐标和必需资源。应用只需部署运行时资源。
- 设计文档只说明当前实现、设计依据和验证方法。按 [AGENTS.md](../AGENTS.md) 在代码变更时同步改写受影响的内容，核对源码入口、公式、示例和测试。版本变化见 [CHANGELOG.md](../CHANGELOG.md)，对外用法和迁移说明在[三语文档站](../docs/)维护。
- 修改日文字体或排版参数后，按[字体维护与复测](jp-font-sidebearings.md#字体维护与复测)核对字形度量、样卡断点和注音位置。
- 源码回归用 `pnpm test`，修改库后用 `pnpm build:lib`。浏览器资源时序按[受控验证步骤](card-ready.md#12-回归测试与浏览器验证)检查。修改文档后执行 `pnpm build` 和 `pnpm preview`。`design/` 由仓库直接展示，站点构建只覆盖 `docs/`，设计文档的相对链接需另行检查。
