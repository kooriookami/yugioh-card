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

## 卡面罕贵度、闪膜、卡名材质与流光 {#name-finish}

游戏王、第 2 期和超速决斗共用 `NameFinishData`。示例卡默认使用普通印色。可在 [Playground](../playground/) 试用[罕贵度与卡名材质搭配](#rarity-pairings)，开启流光动画观察反射。

| `nameFinish` | 卡名字面 |
| --- | --- |
| `''` | 普通印色，沿用 `nameColor` 或卡框默认色 |
| `silver` | 银箔 |
| `gold` | 金箔 |
| `blue` | 蓝箔 |
| `red` | 红箔 |
| `silver-prism` | 银色碎光 |
| `gold-prism` | 金色碎光 |
| `blue-prism` | 蓝色碎光 |
| `red-prism` | 红色碎光 |

`nameFinish` 和卡面罕贵度 `rarity` 分开设置。选择箔面时，材质决定母字颜色并自动加深描边，注音颜色、字距与横压保持原样。清空材质会恢复 `nameColor`。两者都为空时，游戏王和第 2 期按卡框选择黑色或白色，超速决斗使用黑色。

`NameFinish` 的可选值见上表。`resolveNameFinish(data)` 返回实际使用的材质，缺省或无效时返回空字符串。

游戏王和超速决斗用 `rarity` 设置基础罕贵度。罕贵加工的反光强度系数固定为 85%。游戏王的[镜碎](./cards/yugioh.md#secret)使用银色碎纹外边，黄金和黄金碎闪共用金框底色。全息与浮雕效果根据平面卡图的明暗模拟。第 2 期支持卡名材质，无法设置 `rarity`。

仅现代游戏王 OCG 支持 `parallel`，可在基础罕贵度上再加一层 [PR 或 DT 全卡闪膜](./cards/yugioh.md#parallel)。用 `setData({ rarity: '' })` 移除基础罕贵度时，显式设置的闪膜和卡名材质都保留。用 `setData({ parallel: '' })` 单独移除闪膜。

`animateLight` 是浏览器实验功能，默认为 `false`。开启后，光线每五秒向右下方扫过一次。平卡和闪卡的裸露纸面共用一条白色光带，中心峰值不透明度为 28%。闪膜、金属框和浮雕等已有反光的区域不会再叠加纸面高光。箔面卡名和防伪角标位于纸面高光上方。

闪膜自身的白色高光与彩虹反射分别计算。白光与纸面光带的中心对齐，在静态正面光和流光中都能看到。

银箔、金箔、蓝箔和红箔卡名保留静态底色与笔画内部的阴影，只有高光随卡面光线移动。属性球和星星与卡图共用光位，反光纹样随[卡面加工](./cards/yugioh.md#relief)变化。碎光卡名保留静态底色，切面随机闪烁，受光处的闪点更亮。

动画跟随浏览器刷新，最高 120 帧/秒，掉帧不改变播放速度。关闭后恢复静态正面光。切换设置后照常等待 `card.ready`，后续动画帧共用同一个就绪周期。

```ts
import { resolveNameFinish } from 'yugioh-card';

card.setData({ rarity: 'pser', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
resolveNameFinish(card.data); // 'silver-prism'

card.setData({ nameFinish: 'blue-prism' }); // 只将卡名改为蓝色碎光，卡面仍为镜碎
await card.ready;

card.setData({ nameFinish: '' }); // 卡名恢复普通印色，卡面镜碎继续流动
await card.ready;

card.setData({ rarity: '' }); // 移除镜碎，保留平卡的纸面反光
await card.ready;
```

浏览器导出的 PNG 是单帧。需要固定结果时先关闭动画。Node.js 始终按静态正面光渲染。销毁卡片会停止动画。

### 罕贵度与卡名材质搭配 {#rarity-pairings}

在 [Playground](../playground/) 选择卡面罕贵度时，编辑器会将 `rarity` 和推荐的 `nameFinish` 一起写入 JSON。之后仍可手动调整卡名材质。清空罕贵度会恢复普通印色。上述操作都会保留已选的全卡闪膜和[钢印](./cards/yugioh.md#stamp)。直接编辑 JSON 或调用 `setData()` 时，各字段独立设置。

#### 游戏王 OCG {#ocg-pairings}

下表参考日版实卡。平卡 N 和银字 R 是 Playground 的快捷选项，两者的 `rarity` 都是空字符串。收藏家 CR 用银箔近似实卡卡名的反光。

| 罕贵度 | `rarity` | `nameFinish` | 卡名效果 | `stamp` |
| --- | --- | --- | --- | --- |
| N 平卡 | `''` | `''` | 普通印色 | `''` |
| R 银字 | `''` | `silver` | 银箔 | `''` |
| SR 面闪 | `sr` | `''` | 普通印色 | `''` |
| UR 金闪 | `ur` | `gold` | 金箔 | `''` |
| UTR 立体 | `utr` | `gold` | 金箔 | `''` |
| CR 收藏家 | `cr` | `silver` | 银箔 | `''` |
| SER 银碎 | `ser` | `silver-prism` | 银色碎光 | `''` |
| ESR 斜钻 | `esr` | `silver-prism` | 银色碎光 | `''` |
| PSER 镜碎 | `pser` | `silver-prism` | 银色碎光 | `''` |
| HR 全息 | `hr` | `silver-prism` | 银色碎光 | `''` |
| GR 黄金 | `gr` | `gold-prism` | 金色碎光 | `''` |
| GSER 黄金碎闪 | `gser` | `gold-prism` | 金色碎光 | `''` |
| 20th 红碎 | `pser` | `red-prism` | 红色碎光 | `'20th'` |
| 25th 金碎 | `pser` | `gold-prism` | 金色碎光 | `'25th'` |
| 10000SE 万碎龙 | `pser` | `red-prism` | 红色碎光 | `'10000'` |

在 Playground 中搭配 20th、25th 或万碎龙（万物创世龙）时，先选「镜碎 · PSER」，再按表设置卡名材质和钢印。全卡闪膜选「无闪膜」（`parallel: ''`）。

#### PR 与 DUEL TERMINAL 闪膜搭配 {#dt-pairings}

在 Playground 的「全卡闪膜」里选择、切换或清空 `parallel` 时，当前罕贵度和卡名材质都会保留。下表列出几种组合，三种 DT 图案可互换。

| 组合示例 | `rarity` | `parallel` | `nameFinish` |
| --- | --- | --- | --- |
| N + PR（平爆 NPR） | `''` | `pr` | `''` |
| SR + PR | `sr` | `pr` | `''` |
| UR + PR | `ur` | `pr` | `gold` |
| SER + PR | `ser` | `pr` | `silver-prism` |
| PSER + PR | `pser` | `pr` | `silver-prism` |
| DT-N | `''` | `dt-dot` | `''` |
| DT-R | `''` | `dt-shard` | `silver` |
| DT-SR | `sr` | `dt-square` | `''` |
| DT-UR | `ur` | `dt-dot` | `gold` |
| DT-SER | `ser` | `dt-shard` | `silver-prism` |

#### 超速决斗 {#rush-pairings}

| 罕贵度 | `rarity` | `nameFinish` | 卡名效果 |
| --- | --- | --- | --- |
| SR 面闪 | `sr` | `''` | 普通印色 |
| RR 超速 | `rr` | `gold-prism` | 金色碎光 |
| PSER 镜碎 | `pser` | `silver-prism` | 银色碎光 |

## Leafer 导出和销毁 {#export-and-destroy}

`card.leafer` 是当前卡片的 Leafer 实例。导出和销毁都通过这个实例调用。

- 用 `card.leafer.export()` 导出卡片。Node.js 传入 `'png'` 和 `{ screenshot: true, blob: true }` 后，成功结果的 `data` 为 PNG `Buffer`。文件格式和完整参数见 LeaferJS 官方文档。 [浏览器下载示例](../guide/browser.md) · [Leafer 导出 API](https://www.leaferjs.com/ui/reference/UI/export.html)
- 组件卸载或脚本结束时调用 `card.leafer.destroy(true)`。参数 `true` 表示同步销毁。 [Leafer 销毁 API](https://www.leaferjs.com/ui/reference/display/Leafer.html#destroy-sync-boolean)

## 术语参考 {#terminology}

字段说明中的卡片术语参考简中 OCG、英文 TCG、日文 OCG 和日文超速决斗官方数据库。相同的字段名和枚举可直接用于各语言版本。 [简中 OCG](https://db.yugioh-card-cn.com/card_search.action.html) · [英文 TCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=en) · [日文 OCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=ja) · [超速决斗](https://www.db.yugioh-card.com/rushdb/?request_locale=ja)
