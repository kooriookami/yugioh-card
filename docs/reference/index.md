# 公共 API

从 `yugioh-card` 导入以下类。各类接受 `CardOptions<TData>`，卡片字段通过 `data` 提供。

| 卡片 | 类 |
| --- | --- |
| [游戏王](./cards/yugioh.md) | `YugiohCard` |
| [超速决斗](./cards/rush-duel.md) | `RushDuelCard` |
| [游戏王卡背](./cards/yugioh-back.md) | `YugiohBackCard` |
| [场地中心卡](./cards/field-center.md) | `FieldCenterCard` |
| [游戏王第 2 期](./cards/yugioh-series-2.md) | `YugiohSeries2Card` |

## 构造选项 {#card-options}

| 选项 | 类型 | 用法 |
| --- | --- | --- |
| `view` | `ILeaferInputData['view']` | 浏览器传入承载画布的 DOM 元素。Node.js 中可省略。 |
| `data` | `Partial<TData>` | 要覆盖的卡片默认字段。 |
| `resourcePath` | `string` | 承载卡模、图标和字体的[资源根目录](../guide/resources.md)。 |
| `skia` | `SkiaCanvas` | Node.js 传入从 `skia-canvas` 导入的对象。 |
| `readyTimeout` | `number` | 每个就绪周期的超时，单位毫秒，默认 `30000`。 |

## 更新和等待 {#updates-and-ready}

`card.setData(patch)` 合并提供的字段，值为 `undefined` 的字段跳过。清除文本或卡图时可显式传 `''`。浏览器在字体准备好前可以使用回退字体预览。

`await card.ready` 等待当前卡片所需的字体、图片、最终排版和一次绘制。每次 `setData()` 后重新读取。必需资源出错或超时时，Promise 会拒绝。处理错误后，可以发起一次新的更新重试。

## 卡名材质与流光 {#name-finish}

游戏王、第 2 期和超速决斗共用 `NameFinishData`。示例卡默认使用普通印色。在 [Playground](../playground/) 选择箔面后，可开启流光动画观察反射。

| `nameFinish` | 卡名字面 |
| --- | --- |
| `''` | 普通印色，沿用 `nameColor` 或卡框默认色 |
| `silver` | 银箔，适合 R、HR |
| `gold` | 金箔，适合 UR、UTR |
| `silver-prism` | 银色碎光，适合 SER、PSER |
| `gold-prism` | 金色碎光，适合 25 周年字面 |
| `red-prism` | 红色碎光，适合 20 周年字面 |

`nameFinish` 和卡面罕贵度 `rarity` 分开设置。选择箔面时，材质决定母字颜色并自动加深描边，注音颜色、字距与横压保持原样。清空材质会恢复 `nameColor`。两者都为空时，游戏王和第 2 期按卡框选择黑色或白色，超速决斗使用黑色。

`NameFinish` 包含表中六个值。`resolveNameFinish(data)` 返回实际使用的材质，缺省或无效时返回空字符串。

实验选项 `animateLight` 默认为 `false`。开启后，箔面反光持续向右下方移动，每四秒循环一次。银、金、红三种碎光的彩色切面会随光带经过依次闪亮。关闭后恢复静态正面光。切换动画或材质后照常等待 `card.ready`，后续动画帧共用同一个就绪周期。

```ts
import { resolveNameFinish } from 'yugioh-card';

card.setData({ nameFinish: 'silver-prism', animateLight: true });
await card.ready;
resolveNameFinish(card.data); // 'silver-prism'

card.setData({ nameFinish: '' });
await card.ready;
```

浏览器导出的 PNG 是单帧。需要固定结果时先关闭动画。Node.js 始终按静态正面光渲染。销毁卡片会停止动画。

## Leafer 导出和销毁 {#export-and-destroy}

`card.leafer` 是当前卡片的 Leafer 实例。导出和销毁都通过这个实例调用。

- 用 `card.leafer.export()` 导出卡片。Node.js 传入 `'png'` 和 `{ screenshot: true, blob: true }` 后，成功结果的 `data` 为 PNG `Buffer`。文件格式和完整参数见 LeaferJS 官方文档。 [浏览器下载示例](../guide/browser.md) · [Leafer 导出 API](https://www.leaferjs.com/ui/reference/UI/export.html)
- 组件卸载或脚本结束时调用 `card.leafer.destroy(true)`。参数 `true` 表示同步销毁。 [Leafer 销毁 API](https://www.leaferjs.com/ui/reference/display/Leafer.html#destroy-sync-boolean)

## 术语参考 {#terminology}

字段说明中的卡片术语参考简中 OCG、英文 TCG、日文 OCG 和日文超速决斗官方数据库。相同的字段名和枚举可直接用于各语言版本。 [简中 OCG](https://db.yugioh-card-cn.com/card_search.action.html) · [英文 TCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=en) · [日文 OCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=ja) · [超速决斗](https://www.db.yugioh-card.com/rushdb/?request_locale=ja)
