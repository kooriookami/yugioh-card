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

全息与浮雕效果根据平面卡图的明暗模拟。以下介绍游戏王卡片的加工效果，超速决斗请参阅[对应的罕贵度与搭配](#rush-pairings)。

### 无罕贵度、平卡与银字 {#n-r}

默认的「无罕贵度」（`rarity: ''`）适合导出不带纸面高光的卡片。要得到完全未加工的静态图，请关闭流光，并将 `rarity`、`nameFinish`、`parallel` 和 `stamp` 都设为 `''`。

平卡（`n`）和银字（`r`）仅适用于游戏王。两者共用纸面反光，关闭流光后仍能看到固定的高光。Playground 为平卡搭配普通印色，为银字搭配银箔。直接调用库时，用 `card.setData({ rarity: 'r', nameFinish: 'silver' })` 同时指定银字和银箔卡名。

### 面闪、金闪与黄金 {#sr-ur}

`sr` 的彩虹膜只覆盖可见卡图、属性球、等级星、阶级星、魔法与陷阱图标、灵摆菱形和点亮的连接箭头。卡名栏、底框、效果正文和刻度数字不覆彩虹膜。

`sr`、`ur` 和 `gr` 共用连续彩虹膜。光带扫过时，红、绿、蓝三色在不同的入射角下最亮，仍能看清插画的线条和暗部细节。`gr` 另加光滑金框，金框底色与 `gser` 一致。

### 立体与收藏家 {#relief}

`utr` 模拟日版第 13 期的立体加工。底框带有颗粒压纹，外沿和图框呈现连续高光。卡图主体有光油质感，背景带有弯曲的细刻线。属性球、等级星和阶级星上有同心环纹，亮带随光位转动。

`cr` 模拟日版 LIMIT OVER COLLECTION 的收藏家加工。彩色底框和图标覆盖碎片闪膜，外沿分成更小的晶面，每个晶面内都有平行细刻线。卡图背景的刻线方向随碎片变化。

两种加工都根据卡图自动估计主体范围，分区效果因插画而异。魔法与陷阱图标按自身轮廓反光，旁边的文字和注音保留原色。卡名材质由 `nameFinish` 单独设置。

### 银碎、镜碎与黄金碎 {#secret}

`ser`、`pser` 和 `gser` 都有独立的罕贵度预设，十字纹与 `cross` 相同，横向光带里能看到细竖纹。以下说明均以未叠加全卡闪膜为准。

三种罕贵度都在可见卡图和图标上叠加彩虹底膜与十字碎闪。底膜沿用面闪（`sr`）的连续彩虹分光，彩色反射强度为 55%。两层膜共用一道光带，白色高光只由上层十字膜提供。`ser` 只覆盖这些区域，保留原卡框。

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

千年（`millennium`）在整张卡上铺满竖排的古埃及象形文字。流光扫过时，文字和分栏线在白色高光处最亮，光带两侧泛出不同的彩色反光，细小颗粒随光位闪烁。仅选择千年膜时，才会加载 `resourcePath` 下的 `yugioh/image/parallel-millennium.svg`。

闪膜覆盖普通印色的卡名、魔法与陷阱文字和效果正文。箔面卡名与防伪角标位于闪膜上方。全卡闪膜与基础罕贵度共用一道光带。叠加时，共用的白色高光只绘制一次，纸面不再单独反光。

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

`nameFinish` 和卡面罕贵度 `rarity` 分开设置。选择箔面时，材质决定母字颜色并自动加深描边，注音颜色、字距与横压保持原样。清空材质会恢复 `nameColor`。两者都为空时，游戏王和第 2 期按卡框选择黑色或白色，超速决斗使用黑色。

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

所有钢印使用相同的半透明浅灰底色，能透出纸张的颜色和纹理。设置有效罕贵度时，静态钢印与卡面共用同一光位。开启流光后，高光扫过钢印时会从暖银色逐渐变为冷银色，镂空部分保持透明。

```js
card.setData({ rarity: 'pser', nameFinish: 'red-prism', stamp: '20th', animateLight: true });
await card.ready;

card.setData({ stamp: '10000' }); // 只切换钢印
await card.ready;

card.setData({ stamp: '' }); // 只移除钢印，保留镜碎和红色碎光卡名
await card.ready;
```

## 流光动画 {#animate-light}

`animateLight` 控制光线是否移动，默认为 `false`。游戏王和超速决斗设置有效的 `rarity` 后，静态图中的裸露纸面、箔面卡名和防伪角标按同一固定光位反光。游戏王的钢印也跟随这一光位。`rarity` 为空时，这些区域没有额外的静态高光。游戏王第 2 期的纸面、卡名和角标只在流光开启时叠加高光。

在浏览器中开启流光后，即使没有选择罕贵度，也会有一道宽光带每五秒向右下方扫过一次。光带中心最亮，向两侧平滑渐弱。

平卡、银字和闪卡上裸露的纸面都呈现平滑的反光，不额外叠加颗粒。纸面的白色高光在光带中心达到峰值 13.5%。漫反射只照亮中心以外的区域，强度最高为 1.5%。静态图和动画使用相同的反光强度。

闪膜的纹样和闪点随光带一起亮起。光带边缘的漫反射也会照亮膜纹，强度最高为主光的 12%。光带移开后，最高 8% 的环境光让暗处仍能隐约看到纹样，例如千年膜的象形文字。环境光只作用于膜纹，不增加闪点。实际亮度取决于材质、底色和透光率。

闪膜的公共白色高光峰值为 20%，与彩色反射分别计算。所有闪膜共用一道光带，光线方向固定。刻纹、切面和浮雕的局部角度决定红、绿、蓝三色分别在何处最亮。比如[方块膜](#parallel)的四条边可以同时呈现不同的颜色，方块中央仍能看清底图。

闪膜、金属框和浮雕等已有反光的区域不再叠加纸面高光。金银边框在光带两侧略有色差，亮处仍能看清压边和刻纹。箔面卡名和防伪角标位于纸面高光上方。角标上的眼纹、字母和星纹随光线呈现不同的反射色。

银箔、金箔、蓝箔和红箔卡名的高光沿笔画平滑移动，亮部仍能看出金属底色和笔画的明暗。光带两侧的色调略有不同，例如金箔会从琥珀金过渡到浅金色。

碎光卡名的切面会错时闪烁，反射的颜色随光线角度变化。银色碎光能看到完整的彩虹色，金色偏暖，红色和蓝色分别保留红底和青蓝底。

属性球和星星与卡图共用光位，反光纹样随[卡面加工](#relief)变化。

动画跟随浏览器刷新，最高 120 帧/秒，掉帧不改变播放速度。关闭后恢复静态正面光。切换设置后照常等待 `card.ready`，后续动画帧共用同一个就绪周期。

浏览器导出的 PNG 是单帧。需要固定结果时先关闭动画。Node.js 始终按静态正面光渲染。销毁卡片会停止动画。

## 罕贵度搭配 {#rarity-pairings}

在 [Playground](../playground/) 选择卡面罕贵度时，编辑器会将 `rarity` 和推荐的 `nameFinish` 一起写入 JSON。之后仍可手动调整卡名材质。清空罕贵度会恢复普通印色。使用游戏王卡片时，选择或清空罕贵度都会移除全卡闪膜（`parallel: ''`），流光开关保持不变。直接编辑 JSON 或调用 `setData()` 时，各字段独立设置。

### 游戏王 {#ocg-pairings}

下表参考日版实卡，按 Playground 中从低到高的顺序排列。收藏家用银箔近似实卡卡名的反光。

| 罕贵度 | `rarity` | `nameFinish` | `stamp` |
| --- | --- | --- | --- |
<!-- rarity-rows:yugioh -->

表末三项是 Playground 的快捷选项。选择其中一项会自动设置镜碎（`rarity: 'pser'`）、卡名材质和[钢印](#stamp)。编辑 JSON 时，只有 `rarity`、`nameFinish` 和 `stamp` 都与表中某一行匹配，菜单才会选中对应的快捷选项。

从这三个快捷选项直接切回常规罕贵度时，编辑器会清除配套钢印。如果选「红碎 · 20th」后先把卡名改为蓝色碎光，菜单会显示「镜碎 · PSER」。此时再切换到其他常规罕贵度，20 周年钢印会保留。

### 全卡闪膜搭配 {#parallel-pairings}

任意基础罕贵度都可以叠加一层[全卡闪膜](#parallel)。在 Playground 中先选罕贵度，再选闪膜图案。单独切换或清空 `parallel` 会保留当前罕贵度、卡名材质和钢印。

### 超速决斗 {#rush-pairings}

`sr` 在可见卡图、属性球和等级标上使用与[游戏王面闪](#sr-ur)相同的连续彩虹膜。`rr` 的卡图按浮雕坡度分光，图标按平面反光。

`pser` 与[游戏王镜碎](#secret)共用十字纹理和强度为 55% 的彩虹底膜，外沿覆银。正文区域的闪膜反光较弱，攻守和极限攻击力文字不覆闪膜。

| 罕贵度 | `rarity` | `nameFinish` |
| --- | --- | --- |
<!-- rarity-rows:rush-duel -->
