---
outline: [2, 3]
---

# 卡面特效

想复现实卡效果，可以先查[罕贵度搭配](#rarity-pairings)，再到 [Playground](../playground/) 试用。下方示例中的 `card` 是一个[游戏王卡片实例](./cards/yugioh.md)。

| 特效 | 字段 | 支持的卡片 |
| --- | --- | --- |
| [卡面罕贵度](#rarity) | `rarity` | 游戏王、超速决斗 |
| [全卡闪膜](#parallel) | `parallel` | 游戏王 |
| [卡名材质](#name-finish) | `nameFinish` | 游戏王、超速决斗、游戏王第 2 期 |
| [钢印](#stamp) | `stamp` | 游戏王 |
| [流光动画](#animate-light) | `animateLight` | 游戏王、超速决斗、游戏王第 2 期 |

## 卡面罕贵度 {#rarity}

`rarity` 设置卡片的基础罕贵度。通过 `setData()` 单独修改或清空 `rarity` 时，卡名材质、闪膜和钢印保持不变。Playground 会按所选罕贵度自动套用[推荐搭配](#rarity-pairings)。

以下介绍游戏王的卡面效果。超速决斗请参阅[罕贵度与搭配](#rush-pairings)。

### 无罕贵度、平卡与银字 {#n-r}

Playground 默认不选罕贵度（`rarity: ''`），适合导出不带纸面高光的卡片。点击「罕贵」框中的清除按钮即可恢复「请选择罕贵」提示。要得到完全未加工的静态图，请关闭流光，并将 `rarity`、`nameFinish`、`parallel` 和 `stamp` 都设为 `''`。

平卡（`n`）和银字（`r`）仅适用于游戏王。两者共用纸面反光，关闭流光后仍能看到固定的高光。Playground 为平卡搭配普通印色，为银字搭配银箔。直接调用库时，用 `card.setData({ rarity: 'r', nameFinish: 'silver' })` 同时指定银字和银箔卡名。

### 面闪、金闪与黄金 {#sr-ur}

`sr` 的彩虹膜只覆盖可见卡图、属性球、等级星、阶级星、魔法与陷阱图标、灵摆菱形和点亮的连接箭头。卡名栏、底框、效果正文和刻度数字不覆彩虹膜。

`ur` 和 `gr` 的彩虹反光范围与 `sr` 相同。`gr` 还有光滑的金色边框。

### 立体与收藏家 {#relief}

`utr` 模拟日版第 13 期的立体加工。底框带有颗粒压纹，外沿和图框呈现连续高光。卡图主体有光油质感，背景带有弯曲的细刻线。属性球、等级星和阶级星上有同心环纹，亮带随光位转动。

`cr` 模拟日版 LIMIT OVER COLLECTION 的收藏家加工。彩色底框和图标覆盖碎片闪膜，外沿分成更小的晶面，每个晶面内都有平行细刻线。卡图背景的刻线方向随碎片变化。

两种加工的效果因卡图而异。魔法与陷阱图标会反光，旁边的文字和注音保留原色。卡名材质由 `nameFinish` 单独设置。

### 银碎、镜碎与黄金碎 {#secret}

`ser`、`pser` 和 `gser` 的卡图与图标都有彩虹反光和十字碎闪。`ser` 保留原卡框。

`pser` 和 `gser` 的十字膜还延伸到底框和金属边，效果正文、攻守数值和灵摆刻度数字不覆膜。`gser` 使用金色碎纹框。`pser` 的外边和图框为银色，非灵摆卡的效果框与 `gser` 共用金色碎纹框，灵摆卡的框线统一为银色。

### 斜钻与全息 {#esr-hr}

`esr` 的细斜纹从左下延伸到右上，连续覆盖底框和整幅插画，随光位成束亮起。外沿和图框为银色。与 `pser` 一样，正文、攻守数值、灵摆效果和刻度数字不覆膜，红蓝菱形仍会反光。非灵摆卡的效果框保留原色，不覆斜纹。

`hr` 的卡图在银蓝色底版上保留部分原色，浮雕的明暗和颜色随光位变化。外沿和图框与 `pser` 共用银色底材，并叠加全息分光。

```js
card.setData({ rarity: 'esr', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
```

## 全卡闪膜 {#parallel}

游戏王卡片可以在任意基础罕贵度上叠加一层全卡闪膜。即使 `rarity` 为空，单独设置 `parallel` 也会显示闪膜的静态反光。用 `setData({ parallel: '' })` 单独移除闪膜。

十字（`cross`）对应实卡的 PR 加工。平卡叠加十字就是平爆（NPR），金闪叠加十字时会保留卡图和图标的彩虹反光。圆点（`dot`）、碎片（`shard`）和方块（`square`）对应 DUEL TERMINAL（DT）的错列圆点、多边形碎片和空心方块图案。

千年（`millennium`）在整张卡上铺满竖排的古埃及象形文字。

闪膜会覆盖普通印色的卡名、魔法与陷阱标签和效果正文。箔面卡名和防伪角标仍清晰可见。

镜碎（`pser`）有自己的金属框，十字纹避开正文。银碎叠加十字（`ser` + `cross`）时保留原框，闪膜经过正文。镜碎也可以叠加十字（`pser` + `cross`），移除闪膜后仍保留镜碎本身的加工。

```ts
import { resolveParallel } from 'yugioh-card';

card.setData({ rarity: 'ur', nameFinish: 'gold', parallel: 'cross' });
await card.ready;
resolveParallel(card.data); // 'cross'

card.setData({ parallel: 'millennium' }); // 改为千年膜，保留金闪与金箔卡名
await card.ready;

card.setData({ parallel: '' }); // 只移除全卡闪膜
await card.ready;
```

`resolveParallel(data)` 返回当前的闪膜图案。`parallel` 为空、未指定或值无效时返回 `''`。

## 卡名材质 {#name-finish}

游戏王、游戏王第 2 期和超速决斗共用 `NameFinishData`。示例卡默认使用普通印色。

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

`nameFinish` 和卡面罕贵度 `rarity` 分开设置。箔面会改变卡名的颜色和描边，注音保留原色。清空材质会恢复 `nameColor`。两者都为空时，游戏王和第 2 期按卡框选择黑色或白色，超速决斗使用黑色。

`NameFinish` 的可选值见上表。`resolveNameFinish(data)` 返回实际使用的材质，缺省或无效时返回空字符串。

```ts
import { resolveNameFinish } from 'yugioh-card';

card.setData({ rarity: 'pser', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
resolveNameFinish(card.data); // 'silver-prism'

card.setData({ nameFinish: 'blue-prism' }); // 只将卡名改为蓝色碎光，卡面仍为镜碎
await card.ready;

card.setData({ nameFinish: '' }); // 卡名恢复普通印色，卡面镜碎继续流动
await card.ready;

card.setData({ rarity: 'n' }); // 切换到平卡，保留纸面反光
await card.ready;
```

## 钢印 {#stamp}

`stamp` 控制效果框正文下方的钢印。可选值为 <!-- rarity-options:stamp -->。万碎的钢印值是字符串 `'10000'`。

在 Playground 中单独切换或清空钢印时，`rarity`、全卡闪膜、卡名材质和流光开关都会保留。罕贵度菜单会根据当前搭配显示相应的[快捷选项](#ocg-pairings)。

钢印呈半透明的浅灰色，能透出纸张的颜色和纹理。开启流光后，钢印会泛出银色高光。

```js
card.setData({ rarity: 'pser', nameFinish: 'red-prism', stamp: '20th', animateLight: true });
await card.ready;

card.setData({ stamp: '10000' }); // 只切换钢印
await card.ready;

card.setData({ stamp: '' }); // 只移除钢印，保留镜碎和红色碎光卡名
await card.ready;
```

## 流光动画 {#animate-light}

`animateLight` 默认为 `false`。在浏览器中设为 `true` 后，光带每五秒向右下方扫过一次。即使没有选择罕贵度，也能开启流光。

游戏王和超速决斗设置 `rarity` 后，关闭流光仍可看到静态高光。游戏王第 2 期的纸面、卡名和防伪角标只在开启流光时反光。

浏览器导出的 PNG 只保留当前一帧。要固定导出效果，请设置 `animateLight: false` 并等待 `card.ready`。Node.js 始终导出静态图。

## 罕贵度搭配 {#rarity-pairings}

在 [Playground](../playground/) 选择卡面罕贵度时，编辑器会将 `rarity` 和推荐的 `nameFinish` 一起写入 JSON。之后仍可单独调整卡名材质。清空罕贵度会恢复普通印色。选择或清空罕贵度都不会改变流光开关。直接编辑 JSON 或调用 `setData()` 时，各字段独立设置。

### 游戏王 {#ocg-pairings}

下表参考日版实卡，按 Playground 中从低到高的顺序排列。收藏家用银箔近似实卡卡名的反光。

| 罕贵度 | `rarity` | `nameFinish` | `stamp` |
| --- | --- | --- | --- |
<!-- rarity-rows:yugioh -->

在 Playground 中，选择常规罕贵度或清空罕贵度都会移除全卡闪膜和[钢印](#stamp)，即使之前手动调整过搭配。选择表末三个纪念快捷项之一也会移除闪膜，并按表设置镜碎（`rarity: 'pser'`）、卡名材质和对应的钢印。

编辑 JSON 时，只有 `rarity`、`nameFinish` 和 `stamp` 都与表中某一行匹配，菜单才会选中对应的快捷选项。

### 全卡闪膜搭配 {#parallel-pairings}

任意基础罕贵度都可以叠加一层[全卡闪膜](#parallel)。在 Playground 中先选罕贵度，再选闪膜图案。单独切换或清空 `parallel` 会保留当前罕贵度、卡名材质和钢印。

### 超速决斗 {#rush-pairings}

`sr` 的卡图、属性球和等级标会像[游戏王面闪](#sr-ur)一样泛出彩虹色。`rr` 的卡图带有浮雕质感。

`pser` 使用与[游戏王镜碎](#secret)相似的十字碎闪和彩虹反光，外沿为银色。正文区反光较弱，攻守和极限攻击力文字不覆膜。

| 罕贵度 | `rarity` | `nameFinish` |
| --- | --- | --- |
<!-- rarity-rows:rush-duel -->
