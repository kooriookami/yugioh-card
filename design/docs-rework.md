# 文档站与 Playground 的实现

[设计索引](README.md) · [站点配置](../docs/.vitepress/config.js) · [卡片就绪](card-ready.md)

参数页、在线编辑器和静态预览图要呈现同一张示例卡。三者共用[示例注册表](../src/assets/demo/examples.js)，但加载时机不同。排查“示例不一致”时，先确认看到的是预生成的 WebP、参数页实时画布，还是编辑器中的卡片。

## 目录与发布边界

| 入口 | 维护位置 | 输出或用途 |
| --- | --- | --- |
| 项目简介 | [中文 README](../README.md)、[英文 README](../README.en.md) | 介绍项目并引导到文档站 |
| 使用指南、API、升级说明 | [简中](../docs/)、[英文](../docs/en/)、[日文](../docs/ja/) | `pnpm build` 从 `docs/` 构建到 `docs/.vitepress/dist/` |
| 可视化编辑 | [Playground 外层](../docs/.vitepress/components/Playground.vue)、[编辑器](../src/components/YugiohCard.vue) | 公开路由 `/playground/`，支持 JSON、实时预览和 PNG |
| 排版实验 | [Play.vue](../play/Play.vue) | `pnpm play`，直接观察 `CompressText` 的内部参数 |
| 发布库 | [入口](../packages/index.ts)、[Vite 库配置](../vite.config.js) | `pnpm build:lib` 从 `packages/` 生成 `dist/`，与站点分开 |

[VitePress 配置](../docs/.vitepress/config.js) 共用导航结构，为根路径、`/en/`、`/ja/` 提供各自文案、编辑链接和本地搜索。页面路径按语言镜像。文档语言控制界面标签，卡片数据的 `language` 控制卡面，二者可以不同。

API 参考中，[公共 API](../docs/reference/index.md) 说明卡片的构造、更新、等待、导出和销毁。紧随其后的[卡面特效](../docs/reference/effects.md)按 Playground 的控件顺序介绍罕贵度、全卡闪膜、卡名材质、钢印和流光动画，页末列出推荐搭配。各卡种的参数表保留字段、默认值和可选值，特效字段链接到对应章节。

## 一份数据怎样进入三个视图

[examples.js](../src/assets/demo/examples.js) 中 `cardTypes[type]` 是库导出的构造器名，`cardExamples` 每项提供 `id`、`type` 和 `data`。`findExample` 对未知 ID 回退到第一项。排查卡种错误时先看 ID 是否拼错。三类正面示例省略 `nameFinish` 和光效字段，默认使用普通印色并关闭流光。编辑器按卡种显示材质控件。切换或重置示例时恢复示例的卡面、字面和流光开关。默认示例满足 `id === type`，缩略图脚本只选择这些条目。

| 示例键 | 示例数据 | 参数页与检查重点 |
| --- | --- | --- |
| `yugioh` | [现代 OCG](../src/assets/demo/yugioh-demo.js) | [卡面](../docs/reference/cards/yugioh.md)的版式、怪兽类型、注音与 LINK 数值 |
| `rush-duel` | [超速决斗](../src/assets/demo/rush-duel-demo.js) | [最大攻击力和 LEGEND](../docs/reference/cards/rush-duel.md) |
| `yugioh-back` | [卡背](../src/assets/demo/yugioh-back-demo.js) | [卡背与标志开关](../docs/reference/cards/yugioh-back.md) |
| `field-center` | [场地中心](../src/assets/demo/field-center-demo.js) | [卡图、语言、底纹与正反面](../docs/reference/cards/field-center.md) |
| `yugioh-series-2` | [第 2 期](../src/assets/demo/yugioh-series-2-demo.js) | [旧卡框与日文文字](../docs/reference/cards/yugioh-series-2.md) |

### 参数页先有静态图，再接管为画布

1. [缩略图脚本](../tools/docs/generate-thumbnails.mjs) 在 Node 中把卡图 URL 转成本地文件路径，用 Skia 绘制，等 `ready` 后导出到 [card-previews](../docs/public/card-previews/)，最后销毁实例。
2. [CardExample.vue](../docs/.vitepress/components/CardExample.vue) 的初始 HTML 使用这张 WebP。挂载后通过 `IntersectionObserver` 提前 120 px 触发一次动态导入，避免服务端渲染访问浏览器画布。
3. 实时卡片使用 `0.25 × devicePixelRatio` 作为 `renderScale`，使 CSS 尺寸接近缩略图。`ready` 成功才切换显示，失败时保留静态图并展示错误。卸载时停止观察、销毁实例，并用 `disposed` 忽略迟到结果。

初始图旧而实时图新，先重新生成缩略图。两者都错，再核对数据、字体和对应卡片类。只有线上画布缺资源时，检查 `base` 与复制目录。

### 在线编辑器如何管理状态

[外层组件](../docs/.vitepress/components/Playground.vue) 在挂载后读取 `?example=rush-duel` 这样的查询参数，异步加载编辑器。三语界面标签来自 [card-playground-labels.js](../src/components/card-playground-labels.js)，罕贵度、全卡闪膜和钢印的选项来自[搭配配置](../src/config/rarity-pairings.js)。

| 操作 | [YugiohCard.vue](../src/components/YugiohCard.vue) 中的处理 | 设计原因 |
| --- | --- | --- |
| 选择或重置示例 | `changeCard` 取消旧导出状态、销毁旧画布、重建卡片和编辑器状态 | 不让上一张卡的可选字段残留 |
| 修改 JSON | `updateJson` 要求顶层是对象，排除 `null` 和数组。先用 [surfaceData](../src/components/card-playground-rarity.js) 补齐特效字段，再调用 `setData` 合并补丁 | 语法错误保留上一次预览。删除罕贵度字段后，游戏王和超速决斗均恢复 `rarity: ''`，避免残留上一次的静态高光 |
| 选择场地中心卡语言、底纹和背标 | `centerPickers` 从 [fieldCenterBackgrounds](../packages/src/field-center-card/index.ts) 生成外圈和中心选项。`patchData` 将选项写回 JSON，`fieldCenter` 按当前实例的数据刷新 | 正面显示语言，背面显示中心底纹和普通、20 周年标志。切回正面时保留语言和卡图。两面共用外圈选项 |
| 选择罕贵度 | [rarityChoices](../src/components/card-playground-rarity.js) 按卡种读取 `rarityPairings`。`rarityPatch` 复制选中项的 `data`，`applyControl` 先清空游戏王的闪膜和钢印，再应用所选搭配。`patchData` 一次写入 JSON 并调用 `updateJson` | 仅游戏王与超速决斗显示该选择器。清除罕贵度时恢复 `rarity: ''` 和普通印色，游戏王同时清空闪膜和钢印 |
| 选择全卡闪膜 | 现代 OCG 的 `finishPickers` 为 `parallel` 提供十字、圆点、碎片、方块和千年，`resolveParallel` 回显实际选择 | 选择、切换或清空闪膜均保留基础罕贵度、卡名材质、钢印和流光开关 |
| 选择钢印 | 仅现代 OCG 的 `finishPickers` 按纪念搭配顺序列出钢印，`patchData` 只写入 `stamp` | 切换或清除钢印时保留基础罕贵度、全卡闪膜、卡名材质和流光开关。罕贵度菜单根据当前搭配更新显示 |
| 选择卡名材质或开关流光动画 | 单独更新 `nameFinish` 或 `animateLight`，用 `resolveNameFinish` 和 `selectedRarity` 回显实际字面与卡面 | 游戏王、超速决斗和第 2 期均可开启流光。设置有效罕贵度后，关闭流光仍保留固定光位的反射。JSON 无效时禁用控件 |
| 适应窗口、100%、展开预览 | `ResizeObserver`、`previewScale` 和预览中心定位 | 只改变查看方式，不改 JSON 中的 `renderScale` |
| 观察加载 | `trackReady` 同时检查实例、Promise 和销毁状态 | 上一轮结果不能关闭新一轮的加载提示 |
| 导出 PNG | `exportImage` 等待当前 `ready`，再次检查实例和输入，调用 `leafer.export`。用请求身份清理按钮状态 | 等待或编码期间防止重复操作。切换和卸载后忽略旧任务，保留当前实例的真实报错 |

### 罕贵度与卡名的搭配

只有操作罕贵度下拉框时，Playground 才会按[搭配表](../docs/reference/effects.md#rarity-pairings)应用推荐的卡名材质。游戏王选择或清空罕贵度时移除全卡闪膜，钢印由新搭配决定，保留 `nameColor` 和流光开关。需要叠加闪膜时，先选罕贵度，再选全卡闪膜。手动改卡名、选择闪膜或钢印、编辑 JSON、载入示例和调用库的 `setData` 都不会重新套用推荐值。

[特效控件](../src/components/card-playground-rarity.js)常显「罕贵」「闪膜」「印色」「钢印」和「流光」标签。下拉框为空时显示对应的「请选择…」提示，选中后可用清除按钮恢复空值。共享配置保留空值供参数表和清除逻辑使用，`finishPickers` 生成菜单时跳过空值。悬停「印色」可查看「卡名印色」提示，流光开关的提示说明 PNG 导出当前帧。

游戏王默认[无罕贵度](../docs/reference/effects.md#n-r)。未选择或清空罕贵度时，JSON 中的 `rarity` 为空字符串，`rarityValue` 向选择器传入 `undefined`，显示「请选择罕贵」。菜单从平卡和银字开始，`n` 和 `r` 分别搭配普通印色与银箔，共用[纸面反光](name-finish.md#纸面反光)。单独改变 `nameFinish` 不会在这三种状态间切换。超速决斗不提供 `n` 和 `r`。

游戏王编辑器按整份 JSON 解析特效。省略 `nameFinish`、`animateLight` 时分别使用 [nameDefaults](../packages/src/card/name-finish.ts) 中的普通印色和关闭流光，省略 `parallel`、`stamp` 时分别清除闪膜和钢印。直接调用库的 `setData` 时，省略字段仍保留原值。

[搭配配置](../src/config/rarity-pairings.js)按罕贵度由低到高排列，特殊工艺的相对顺序只用于展示。`value` 是菜单选项，`data` 是选择时写入的卡片字段。OCG 与超速决斗共用面闪和镜碎的搭配。库中的 [ocgRarities、rushRarities 和 parallelFilms](../packages/src/card/rarity-light.ts) 决定支持的枚举，菜单顺序由配置决定。

[OCG 表末的三种纪念搭配](../docs/reference/effects.md#ocg-pairings)共用镜碎卡面，按搭配写入 `nameFinish` 和 `stamp`。钢印菜单直接显示这些搭配的钢印值。

`parallelOptions` 按菜单顺序配置闪膜图案的字段值和三语名称。所有图案均可搭配任意基础罕贵度。[全卡闪膜搭配](../docs/reference/effects.md#parallel-pairings)说明选择顺序和切换时保留的字段。

[VitePress 的 Markdown 规则](../docs/.vitepress/rarity-markdown.js)在解析表格前把 `rarity-rows` 标记展开为搭配行，跳过「无罕贵度」，保留纪念搭配。`rarity-options` 生成游戏王的罕贵度参数列表时只列实际字段值，包含空字符串、`n` 和 `r`。搭配表和菜单共用 `optionLabel`，参数页与[迁移说明](../docs/migration/index.md#ygo)共用闪膜枚举值和图案名。生成的内容直接进入静态 HTML 和本地搜索索引。

`selectedRarity` 只在现代 OCG 的 `rarity`、`nameFinish` 和 `stamp` 完整匹配时回显纪念搭配。`ElSelect` 按 `choice` 标识菜单项，比较选中值时还包括卡名材质、闪膜和钢印。例如选择红碎后改用蓝色碎光，菜单回显镜碎，钢印仍为 `20th`。此时重选镜碎会恢复银色碎光并清空钢印和闪膜。

印色菜单依次列出银金蓝红四种光滑箔面和同色碎光。清空后卡名恢复普通印色。[三语标签](../src/components/card-playground-labels.js)的选项顺序与库中的 [foilFinishes](../packages/src/card/foil.ts) 一致。现代 OCG 的斜钻（`esr`）与银碎、镜碎共用 `silver-prism` 卡名材质。手动改成蓝箔、红箔或蓝色碎光时，罕贵度选择器仍显示斜钻。

[全卡闪膜](name-finish.md#全卡闪膜)只读取 `parallel`。编辑器加载整份 JSON 时，缺省、空字符串或无效值都显示「请选择闪膜」。单独修改钢印、卡名或流光开关时，`applyControl` 保留闪膜设置。

## 修改时要一起核对什么

- **新增罕贵度**。在[搭配配置](../src/config/rarity-pairings.js)中指定顺序、三语名称和字段。运行[搭配测试](../src/components/__tests__/card-playground-rarity.test.js)和[三语文档测试](../src/__tests__/rarity-docs.test.js)，在 Playground 核对选择、手动覆盖、清空和切换卡种后的 JSON 与预览。
- **新增字段**。对照[卡片类型和默认数据](compress-text-refactor.md)、[公共 API](../docs/reference/index.md) 和对应卡种的三语参数页。改变既有字段含义时同步[迁移说明](../docs/migration/index.md)，把转换规则放在调用方能够查到的地方。
- **更换示例或影响默认卡面**。检查注册表、三语标签和缩略图。更新示例数据后运行 `node --experimental-strip-types tools/docs/generate-thumbnails.mjs`。单改说明文字无需重绘。
- **新增站点页面**。三个语言目录保持相同的相对路径，更新导航和站内链接。`design/` 供维护者查阅，不参与 VitePress 导航。
- **变更资源路径**。插件将 [卡模与字体](../src/assets/yugioh-card/) 复制到 `card-assets`。组件用 `withBase('/card-assets')` 拼接站点前缀 `/yugioh-card/`。`docs/public/card-previews/` 则由 VitePress 的公共目录提供。

## 验证和部署

```sh
pnpm build
pnpm preview
```

按终端提示访问带 `/yugioh-card/` 前缀的地址。检查三语下的参数页直达、刷新、切换语言和搜索。打开示例后分别确认静态图、实时画布、无效 JSON、重置和 PNG。切换卡片与异步导出交错时，使用[受控导出测试](card-ready.md#12-回归测试与浏览器验证)和[组件回归](../src/components/__tests__/export-image.test.js)。

在游戏王默认示例中保持流光关闭，依次选择平卡、银字并清空。核对 JSON 中的 `rarity` 依次为 `"n"`、`"r"` 和 `""`，前两次纸面高光位置一致，清空后导出恢复默认外观。再粘贴 `{"nameFinish":"silver"}`，确认罕贵框仍显示「请选择罕贵」，印色框显示「银箔」。

[文档工作流](../.github/workflows/docs.yml) 对 PR 执行构建。只有主仓库 `master` 的非 PR 运行才上传站点产物并部署到 GitHub Pages。库发版和站点发布各有独立入口。

浏览器测试页通过 [Vite 配置](../test-pages/vite.config.js) 将 `yugioh-card` 排除出预构建。编辑器使用工作区源码，独立消费项目按自己的安装路径导入发布包，两者不会命中同一份预构建缓存。

相关设计依据见 [VitePress 的 SSR 边界](https://vitepress.dev/guide/ssr-compat)、[国际化](https://vitepress.dev/guide/i18n)和 [GitHub Pages 部署](https://vitepress.dev/guide/deploy#github-pages)。
