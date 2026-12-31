# 卡片就绪、资源依赖与导出

[设计索引](README.md) · [调用示例](../src/server.js) · [排版更新与缓存](text-layout-performance.md)

`setData()` 同步更新预览，`await card.ready` 等待当前卡片所需的字体、图片、最终排版和一次实际渲染。**一次等待可以包含多次修改。** 要按顺序导出多张图，每张都要等到导出完成再写入下一份数据。

## 1. 调用方能观察到什么

五种卡片共用 [Card](../packages/src/card/index.ts)。构造时子类先建立 Leafer，再调用 `setData(data.data)`。后续补丁只合并自身可枚举且值不为 `undefined` 的字段，未写的字段沿用上一版。复用实例时，上一张卡需要清空的字段也应显式传入。

```js
const card = new YugiohCard(options);
try {
  for (const data of cards) {
    card.setData(data);
    await card.ready;
    const result = await card.leafer.export('png', { screenshot: true });
    await saveImage(result.data);
  }
} finally {
  card.leafer.destroy(true);
}
```

这里的 `options`、完整数据列表 `cards` 和保存函数 `saveImage` 由调用方提供。`ready` 不冻结数据，也不等待自定义异步任务。PNG 编码、跨域限制和文件写入仍可能单独失败。

## 2. 一轮更新经过哪些代码

| 阶段 | 入口 | 完成后能依赖的结果 |
| --- | --- | --- |
| 同步预览 | [CardReadiness.update / draw](../packages/src/card/readiness.ts) | 已执行具体卡片的 `draw()`，浏览器可先用备用字体 |
| 发现依赖 | [collectResources / CardImages.sync](../packages/src/card/resources.ts) | 按预览的可见节点收集最新字体和图片，释放已移除的图片 |
| 检查与重排 | [schedule / check](../packages/src/card/readiness.ts) | 微任务合并通知，核对必需资源及本次测量用的字体身份 |
| 准备卡面反光 | [prepareImages](../packages/src/card/readiness.ts) | 图片齐备后生成当前版式的[卡面蒙版](name-finish.md#卡面反光)，按当前光位补绘钢印、角标和纸面高光。图片已缓存时同步准备 |
| 确认渲染 | [waitForView / finish](../packages/src/card/readiness.ts) | 当前修订的渲染已发生且 `imageReady` 成立，或本轮已明确失败 |

字体到齐后若身份变化，`check()` 会回到 `draw()`，再同步图片并安排下一轮检查。文字变宽可能改变后续节点的位置和依赖，因此不能在字体回调里直接解决 Promise。

## 3. Promise 与修订号

| 事件 | `ready` 的身份 | 调度行为 |
| --- | --- | --- |
| 构造 | `begin()` 创建待定 Promise | 启动本轮计时 |
| 等待中再次更新 | 复用同一个 Promise | `revision++`，取消旧视图等待，按新数据同步预览。超时计时不重置 |
| 成功或失败后显式更新 | 新 Promise | 重新取得字体资源，允许重试已失败的依赖 |
| 当前绘制环境注册了本卡使用的同名字体 | 等待中复用，已经结束则另起一轮 | 递增修订号并重新检查字体 |
| 销毁 | 已结束的 Promise 不变 | 拒绝仍待定的 Promise，后续更新同步抛错 |

`revision` 用于淘汰旧帧，`fontVersion` 用于淘汰旧测量。二者都不同于 Promise 身份。连续输入时，第一次读取的 Promise 可能最终对应最后一次输入。调用方每次更新后都应重新读取 `card.ready`。

## 4. 如何判断哪些资源必需

[visitVisible](../packages/src/card/resources.ts) 跳过隐藏或透明度为零的子树。非空 `Text` 的字体列表按逗号拆分。节点使用 OpenType 特性时，同时按原始家族收集特性组合，忽略空节点和隐藏栏位。图片依赖包括两类，按 URL 去重。

- 节点的 `fill` 和 `stroke` 支持多层画笔。收集时跳过不可见、透明度为零和空地址的项，保留各图片对应的目标节点及属性。
- [千年膜](name-finish.md#千年膜)通过 `registerImageSample` 在膜层 Canvas 上登记[象形文字纹样](../src/assets/yugioh-card/yugioh/image/parallel-millennium.svg)。采样图按所属节点的可见性收集，共用 `CardImages` 的加载、失败、重试和释放机制。它不增加 `fill` 或 `stroke` 刷新目标，原图也不会直接显示在卡面上。

[fontPathMap](../packages/src/card/index.ts) 把现代 OCG 和第 2 期指向 `/yugioh/font`，Rush Duel 指向 `/rush-duel/font`。卡背和场地中心卡不建立字体目录依赖。有字体目录的卡会检查清单。命中清单的字体按清单名称加载，清单缺少 `ygo-`、`rd-` 开头或 `custom1`、`custom2` 的必需字体会报错，普通系统字体无需列入清单。

## 5. 字体缓存为什么分两层

[font-loader.ts](../packages/src/utils/font-loader.ts) 要回答两个不同的问题。

| 问题 | 键 | 用途 |
| --- | --- | --- |
| 这个目录的资源是否已经加载 | `FontFaceSet` 或 `FontLibrary` ＋规范化目录 | 共享清单、加载任务和失败状态 |
| 此时用哪份字节测量这个字体 | 同一绘制环境＋归一化家族名 | 找到实际注册的 `FontEntry`，供 [font-info.ts](../packages/src/utils/font-info.ts) 读取 |

匹配时忽略外层引号、首尾空白和大小写，文件路径、清单键和注册名保留原样。目录 A、B 都有 `ygo-jp` 时，B 加载中或失败不会顶替 A。B 注册成功后，重新命中 A 的路径缓存也不会自动重新注册 A。按目录成功加载不代表该目录仍拥有同名字体的度量。

- 浏览器先请求 `font-list.json`，可见节点用到的条目才从 `idle` 开始加载。一次下载的字节同时用于 `FontFace` 和轮廓解析。`document.fonts.ready` 可能在清单返回前就已完成。
- Node 按绝对目录同步读取清单、注册所有字体并保存字节，以传入的 Skia `FontLibrary` 区分环境。图片和视图仍需异步等待。
- 独立布局可用内部 `loadFontBrowser()` 显式预载整个目录。它对各字体任务使用 `allSettled`，单个字体的成败仍要查对应记录。

浏览器为当前注册的 `FontEntry` 按[特性组合](compress-text-refactor.md#字体特性)缓存独立的 `FontFace`，直接使用该条目已有的二进制数据。内部绘制名不会进入字体清单、文件路径或调用方的 `fontFamily`。例如现代卡和第 2 期都只需 `ygo-jp.woff2`，只有第 2 期默认日文样式的可见文字需等待 `OLDS`。同名注册变化时，特性缓存随字体记录切换。

`requiredFonts()` 跟随当前可见节点，等待所需特性加载、重新测量和绘制。若特性已缓存，本轮同步排版即可使用。特性失败时，错误保留原字体 URL 和原因，基础字体仍可用，显式新周期只重试失败的特性。独立 `CompressText` 另行请求所用特性，完成回调只更新仍在使用的文字组。Node 用 Skia 直接选择特性，无额外异步字体依赖。

## 6. 字体变化如何传给排版

`currentFonts()` 取得当前注册的已加载条目。集合或对象身份变化时，下一次 `draw()` 会增加 `fontVersion`，并对普通 `Text` 调用 `forceUpdate('fontFamily')`，包括暂时隐藏的节点。

[withTextLayoutContext](../packages/src/compress-text/layout-context.ts) 仅在同步 `draw()` 内提供版本和字节记录，在 `finally` 中恢复旧上下文。内置 [CompressText](../packages/src/compress-text/compress-text.ts) 即使收到相同参数也能重新测量。独立实例另行监听相关字体加载与注册变化。修改字体加载时要同时验证这两条路径。

## 7. 图片引用与重试

[CardImages](../packages/src/card/resources.ts) 使用 Leafer 的 `ImageManager.get`。图片加载成功时只刷新当前目标的相关属性。更新了卡图地址后，旧回调先核对 `records.get(url) === record`，即使地址先从 A 变成 B 又变回 A，旧 A 也不能替代新 A。

内置图片按[运行时清单](../tools/svg-atlas/INTEGRATION.md)使用独立 SVG。用户提供的卡图仍由 `artwork` 指定。`collectResources` 只登记当次绘制使用的图片。现代 OCG 与第 2 期按版式选择底纸和插画罩层。Rush Duel 加载所选整框，底部徽标随框绘制。仅当 `copyrightLanguage` 为 `jp` 时加载左下角的 `copyright-jp-white.svg`。该字段默认为空，切换卡片语言保留选择，清空字段后隐藏版权行并移除该依赖。场地中心卡正面使用外圈、卡图和语言金框，背面使用外圈、中心底纹、魔法阵、背标和金框。切换正反面后，隐藏的图层不再要求加载其图片。

显式的新周期可以重试失败记录。移除依赖时取消本卡的加载回调并调用 `ImageManager.recycle`，其他卡仍可使用同一张图片。

## 8. 为什么还要等一帧

`draw()` 修改场景树，旧的 `imageReady` 可能仍为真。`waitForView()` 同时挂接 `nextRender` 和 `VIEW_COMPLETED`，只有在前者已经执行、当前修订仍有效且 `imageReady` 成立时才成功。若帧回调里条件已经满足，无需等另一个事件。取消时延后移除尚未运行的帧回调，避免修改正在遍历的队列。

Leafer 的资源队列跨实例共享，其他卡的任务可能延迟本卡视图完成。显式预载可以把资源任务加入 `Resource.tasker`。**不能把整个 `card.ready` 放进该队列**，否则队列等待视图，视图又等待队列清空。升级引擎后应重测这条边界。

[卡名箔面](name-finish.md)与母字在同一次同步绘制中生成。透明母字保留字体依赖，字体版本改变后按新布局重建箔面。

整卡材质需要卡图、图标和当前加工使用的采样图。[setLightLayers](../packages/src/card/index.ts) 在有膜层、钢印或防伪角标时登记 `afterImages`。单独清空 `rarity` 后仍须准备选中的千年膜。若在加载时切走千年膜，下一次依赖同步会移除其专用图案，待执行的回调也随当前图层更新。全部图片已缓存时，`update` 在 `images.sync` 后同步准备。其余情况由 `check` 在依赖就绪、进入 `waitForView` 前准备。两条路径都消费当前回调并将错误交给本次就绪周期。销毁时丢弃未执行的回调。

膜层准备完成后，`CardLight.paint()` 按当前光位补绘反光。局部膜的覆盖率决定裸露纸面的范围。图片可能先于 Leafer 节点就绪，`#loadedImage` 按本轮 URL 从 `CardImages` 取得已解码的原图。[钢印](name-finish.md#钢印)需要同时取得素材和效果栏底纸，采样后的覆盖率供纸面裁切复用。[防伪角标](name-finish.md#防伪角标)受光时由反射画布登记原图依赖，隐藏原图不会中断订阅。静态预览和 Node 首次导出都在 `ready` 完成前得到这些图层。单独使用 `n` 或 `r` 时纸面覆盖整卡，可直接同步绘制。

`animateLight` 的逐帧重绘不进入 `update()`，等待 `ready` 不需要等一个动画周期。`LeaferEvent.END` 同时停止本卡的光照时钟并释放材质纹理。

## 9. 失败、超时与恢复

错误构造见 [resource-error.ts](../packages/src/utils/resource-error.ts)。`check()` 优先检查当前已知失败，例如清单仍在加载时，已失败的必需图片也能立刻结束等待。

| 可观察结果 | 成因与处理 |
| --- | --- |
| `RESOURCE_FAILED` | 查看 `resourceType`、`resource`、`cause`，区分清单、字体、图片。修复后显式更新可重试 |
| `cause.code === 'RESOURCE_TIMEOUT'` | 浏览器清单或单个字体各有 30 秒加载上限，超时会中止请求 |
| `READY_TIMEOUT` | 整个周期超时。`readyTimeout` 默认 30000 ms，必须是正有限数，不会修改单个资源的时限 |
| `CARD_DESTROYED` | 待定期间销毁，或销毁后仍调用 `setData()` |
| 同步异常 | Node 注册字体、创建 Leafer 或同步绘制都可能直接抛错。调用方应把构造和更新放进异常处理范围 |

两个计时器独立，先到达的失败决定本轮结果。内部对 Promise 挂接空的拒绝处理，避免只看预览的调用方遇到未处理拒绝。外部读取的仍是原 Promise。

## 10. 生命周期的清理责任

创建 Leafer 失败由 `Card.initLeafer()` 清理。首次绘制同步失败时调用方拿不到实例，`update()` 清理订阅、图片和 Leafer 后重新抛出。后续绘制失败也结束本轮并重新抛出，但保留实例供修复数据后更新。正常销毁通过 `LeaferEvent.END` 触发 `CardReadiness.destroy()`，清除计时、视图等待、订阅和图片引用。

## 11. 在编辑器里跟踪异步任务

[演示组件](../src/components/YugiohCard.vue) 的 `trackReady()` 比较实例和 Promise，`exportImage()` 用独立请求标记防止旧任务覆盖当前按钮和错误提示。切换或卸载时取消结果接收，当前实例的真实错误仍需展示。界面细节见 [Playground](docs-rework.md)。

## 12. 回归测试与浏览器验证

回归时以可控的资源信号推进流程。一次延时后的截图无法区分字体已到、测量已更新和新帧已绘制。

| 要验证的行为 | 入口与观察点 |
| --- | --- |
| 等待中更新、超时、同步失败和销毁 | [readiness.test.js](../packages/src/card/__tests__/readiness.test.js) 与 [resources.test.js](../packages/src/card/__tests__/resources.test.js) |
| 清单、字体注册、同名替换和独立文本 | [font-loader.test.js](../packages/src/utils/__tests__/font-loader.test.js)、[font-registration.test.js](../packages/src/card/__tests__/font-registration.test.js)、[browser-fonts.test.js](../packages/src/compress-text/__tests__/browser-fonts.test.js) |
| 同一字体的特性切换、进宽、同宽异形与重试 | [特性测试](../packages/src/compress-text/__tests__/font-features.test.js)、[注册测试](../packages/src/card/__tests__/font-registration.test.js)和[浏览器日文字距页](../packages/src/compress-text/__tests__/browser/jp-spacing.html) |
| 真实 Skia、五种卡片导出、箔面描边与光向 | [node-render.test.js](../packages/src/card/__tests__/node-render.test.js) · [name-finish.test.js](../packages/src/card/__tests__/name-finish.test.js) |
| 千年膜的采样图按需加载 | [rarity.test.js](../packages/src/card/__tests__/rarity.test.js) 按闪膜图案检查图片清单，[浏览器测试](../packages/src/card/__tests__/browser/index.html)检查未选千年膜时没有请求纹样 |
| 切换、卸载、实际失败和重复点击 | [export-image.test.js](../src/components/__tests__/export-image.test.js) |

运行 `pnpm test` 检查上述回归。浏览器运行 `pnpm test:pages`，从[测试首页](../test-pages/index.html)打开以下两个页面。[受控服务](../packages/src/card/__tests__/browser/server.mjs) 负责按信号释放资源。

1. [就绪测试](../packages/src/card/__tests__/browser/index.html) 的路由是 `/ready-fixture`。先观察备用字体，待状态为 `waiting` 后点击释放并验证。检查真实 FontFace、母字和注音测量、箔面替换、连接和灵摆切换时的静态与动画遮罩、钢印与纸面光的覆盖范围、角标换图与停播还原、动画中导出与停用复原、失败重试和销毁，最终读取 `body[data-test-state]`。
2. [导出取消测试](../src/components/__tests__/browser/export.html) 的路由是 `/export-fixture`。先点导出，再切换卡片或卸载并释放资源。旧请求不应增加错误提示。此页以交互观察为准，`released` 只表示已释放清单。

相关引擎接口可查 [FontFaceSet.ready](https://developer.mozilla.org/en-US/docs/Web/API/FontFaceSet/ready)、[Leafer 视图](https://www.leaferjs.com/ui/reference/display/Leafer.html) 和 [资源队列](https://www.leaferjs.com/ui/reference/resource/Resource.html)。
