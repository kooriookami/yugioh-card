# 游戏王

<script setup>
import CardExample from '../../.vitepress/components/CardExample.vue';
</script>

从 `yugioh-card` 导入 `YugiohCard`。各字段可通过构造选项的 `data` 或 `setData()` 提供。

<CardExample type="yugioh" />

## 示例数据 {#example}

```json
{
  "language": "sc",
  "name": "青眼白龙",
  "cardLayout": "monster",
  "monsterFrame": "normal",
  "attribute": "light",
  "level": 8,
  "monsterTypeLine": "龙族/通常",
  "atk": 3000,
  "def": 2500,
  "cardText": "以高攻击力著称的传说之龙。任何对手都能将之粉碎，其破坏力不可估量。"
}
```

## 参数 {#parameters}

| 字段 | 类型 | 默认值 | 说明与可选值 |
| --- | --- | --- | --- |
| `language` | `enum` | `'sc'` | `sc` 简体中文、`tc` 繁体中文、`jp` 日文、`kr` 韩文、`en` 英文、`astral` 星光界文 |
| `textStylePreset` | `enum` | `''` | 字体与文字排版预设。`''` 使用语言默认样式，`custom1` 和 `custom2` 使用对应的自定义预设 |
| `name` | `string` | `''` | 卡名 |
| `nameColor` | `string` | `''` | 普通印色，空字符串使用卡框默认色 |
| `nameFinish` | `enum` | `''` | [卡名材质](../index.md#name-finish)。`''`、`silver`、`gold`、`blue`、`red`、`silver-prism`、`gold-prism`、`blue-prism`、`red-prism` |
| `animateLight` | `boolean` | `false` | 流光动画仅在浏览器中播放。[纸面、卡面加工、钢印和卡名的反光](../index.md#name-finish)共用五秒周期，最高 120 帧/秒 |
| `nameTextAlign` | `enum` | `'left'` | `left` 左对齐、`center` 居中、`right` 右对齐 |
| `cardLayout` | `enum` | `'monster'` | `monster` 怪兽、`spell` 魔法、`trap` 陷阱、`pendulum` 灵摆 |
| `attribute` | `enum` | `'dark'` | 怪兽属性可选 `dark` 暗、`light` 光、`earth` 地、`water` 水、`fire` 炎、`wind` 风、`divine` 神、`''` 隐藏属性 |
| `spellTrapIcon` | `enum` | `''` | `''` 无图标、`equip` 装备、`field` 场地、`quick-play` 速攻、`ritual` 仪式、`continuous` 永续、`counter` 反击 |
| `artwork` | `string` | `''` | 卡图 URL 或本地绝对路径 |
| `monsterFrame` | `enum` | `'normal'` | 怪兽卡框可选 `normal` 通常、`effect` 效果、`ritual` 仪式、`fusion` 融合、`synchro` 同步、`xyz` 超量、`link` 连接、`token` 衍生物 |
| `pendulumFrame` | `enum` | `'normal-pendulum'` | 灵摆版式的卡框可选 `normal-pendulum` 通常灵摆、`effect-pendulum` 效果灵摆、`ritual-pendulum` 仪式灵摆、`fusion-pendulum` 融合灵摆、`synchro-pendulum` 同步灵摆、`xyz-pendulum` 超量灵摆 |
| `level` | `number` | `0` | 怪兽等级 |
| `rank` | `number` | `0` | 超量怪兽的阶级 |
| `pendulumScale` | `number` | `0` | 灵摆刻度，两侧共用 |
| `pendulumEffect` | `string` | `''` | 灵摆效果文本 |
| `monsterTypeLine` | `string` | `''` | 怪兽的种族与类型行 |
| `showBattleStats` | `boolean` | `true` | 显示 ATK / DEF 或 ATK / LINK 栏的分隔线、标签和数值 |
| `atk` | `number` | `0` | 攻击力。`-1` 显示 `?`，`-2` 显示 `∞` |
| `def` | `number` | `0` | 守备力。`-1` 显示 `?`，`-2` 显示 `∞` |
| `linkArrows` | `number[]` | `[]` | [连接标记位置](#link-arrows) |
| `cardText` | `string` | `''` | 卡片正文，`\n` 分段 |
| `compressCardTextSegments` | `number[]` | `[]` | 指定段各压成一行，段号从 `1` 开始 |
| `cardTextAlign` | `enum` | `'justify'` | `left` 左对齐、`center` 居中、`right` 右对齐、`justify` 两端对齐 |
| `bodyTextFontSizeScale` | `number` | `1` | 卡片正文、灵摆效果文本及其注音的字号倍率 |
| `bodyTextStrokeWidth` | `number` | `0` | 卡片正文、灵摆效果文本、怪兽种族与类型行及其注音的描边宽度 |
| `cardNumber` | `string` | `''` | 收录编号 |
| `password` | `string` | `''` | 卡片密码，字符串保留前导零 |
| `copyrightLanguage` | `enum` | `''` | `''` 隐藏版权标记、`sc` 简体中文、`jp` 日文、`en` 英文 |
| `cornerMark` | `enum` | `''` | `''` 无角标、`laser1` 全息纹样 1、`laser2` 全息纹样 2、`laser3` 全息纹样 3、`laser4` 纯色角标 |
| `rarity` | `enum` | `''` | `''` 默认外观、<!-- rarity-options:yugioh --> |
| `parallel` | `Parallel` | 无闪膜 | [全卡闪膜](#parallel)。<!-- rarity-options:parallel --> |
| `stamp` | `Stamp` | `''` | [钢印](#stamp)。<!-- rarity-options:stamp --> |
| `roundCorners` | `boolean` | `true` | 使用圆角 |
| `renderScale` | `number` | `1` | 卡片原始尺寸的倍率 |

### 面闪、金闪与黄金 {#sr-ur}

`sr` 的彩虹膜只覆盖可见卡图、属性球、等级星、阶级星、魔法与陷阱图标、灵摆菱形和点亮的连接箭头。卡名栏、底框、效果正文和刻度数字不覆彩虹膜。开启 `animateLight` 后，普通纸面会随光线轻微提亮。

`ur` 直接复用 `sr` 的卡面，`gr` 在相同的彩虹膜基础上加光滑金框。调用 `setData()` 只更新 `rarity` 时，卡名材质保持不变。Playground 选择罕贵度时会自动套用[推荐的卡名材质](../index.md#rarity-pairings)。

### 立体与收藏家 {#relief}

`utr` 模拟日版第 13 期的立体加工。底框带有颗粒压纹，外沿和图框呈现连续高光。卡图主体有光油质感，背景带有弯曲的细刻线。属性球、等级星和阶级星上有同心环纹，亮带随光位转动。

`cr` 模拟日版 LIMIT OVER COLLECTION 的收藏家加工。彩色底框和图标覆盖碎片闪膜，外沿分成更小的晶面，每个晶面内都有平行细刻线。卡图背景的刻线方向随碎片变化。

两种加工都根据卡图自动估计主体范围，分区效果因插画而异。魔法与陷阱图标按自身轮廓反光，旁边的文字和注音保留原色。卡名材质由 `nameFinish` 单独设置。

### 全卡闪膜 {#parallel}

用 `parallel` 给任意基础罕贵度叠加一层全卡闪膜。十字（`cross`）对应实卡的 PR 加工。平卡叠加十字就是平爆（NPR），金闪叠加十字时会保留卡图和图标的彩虹反光。圆点（`dot`）、碎片（`shard`）和方块（`square`）对应 DUEL TERMINAL（DT）的错列圆点、多边形碎片和空心方块图案。

千年（`millennium`）在整张卡上铺满竖排的古埃及象形文字。流光扫过时，文字和分栏线在白色高光处最亮，光带两侧泛出不同的彩色反光，细小颗粒随光位闪烁。仅选择千年膜时，才会加载 `resourcePath` 下的 `yugioh/image/parallel-millennium.svg`。

闪膜覆盖普通印色的卡名、魔法与陷阱文字和效果正文。箔面卡名与防伪角标位于闪膜上方。开启流光后，闪膜与基础罕贵度共用同一束光，整卡不再叠加纸面高光。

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

### 银碎、镜碎、黄金碎、斜钻与全息 {#secret}

`ser`、`pser` 和 `gser` 都有独立的罕贵度预设，十字纹与 `cross` 相同，横向光带里能看到细竖纹。以下说明均以未叠加全卡闪膜为准。

`ser`、`pser` 和 `gser` 在可见卡图和图标上先铺彩虹膜，再叠加十字碎闪。彩虹膜强度为 `sr` 的 55%，两层膜随同一束光变化。`ser` 只覆盖这些区域，保留原卡框。

`pser` 和 `gser` 的十字膜还延伸到底框和金属边，效果正文、攻守数值和灵摆刻度数字不覆膜。`gser` 使用金色碎纹框。`pser` 的外边和图框为银色，非灵摆卡的效果框与 `gser` 共用金色碎纹框，灵摆卡的框线统一为银色。

`esr` 的细斜纹从左下延伸到右上，连续覆盖底框和整幅插画，随光位成束亮起。外沿和图框为银色。与 `pser` 一样，正文、攻守数值、灵摆效果和刻度数字不覆膜，红蓝菱形仍会反光。非灵摆卡的效果框保留原色，不覆斜纹。

`hr` 的外沿和图框与 `pser` 共用银色底材，并叠加全息分光。

`animateLight` 控制流光，`nameFinish` 单独设置卡名材质。

```js
card.setData({ rarity: 'esr', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
```

### 钢印 {#stamp}

`stamp` 控制效果框正文下方的钢印。选择 10000 钢印时，请传入字符串 `'10000'`。在 Playground 中单独切换或清空钢印时，`rarity`、全卡闪膜、卡名材质和流光开关都会保留。罕贵度菜单会根据当前搭配显示相应的[快捷选项](../index.md#ocg-pairings)。

所有钢印使用相同的半透明浅灰底色，能透出纸张的颜色和纹理。在浏览器中开启 `animateLight` 后，柔白高光随卡面光线扫过钢印，镂空部分保持透明。关闭流光或在 Node.js 中渲染时，钢印只显示底色和轮廓。

```js
card.setData({ rarity: 'pser', nameFinish: 'red-prism', stamp: '20th', animateLight: true });
await card.ready;

card.setData({ stamp: '10000' }); // 只切换钢印
await card.ready;

card.setData({ stamp: '' }); // 只移除钢印，保留镜碎和红色碎光卡名
await card.ready;
```

### 日文效果正文 {#jp-effect-text}

默认日文样式的多行 `cardText` 在两端对齐时自动调整每行字距，并按剩余高度选择横向压缩比例。若段末只剩几个字，排版会尝试略微收紧字距，少排一行。原文中的显式换行会保留。

指定 `compressCardTextSegments`、启用正文描边或选择其他对齐方式时，沿用通用排版。卡名、种族行及灵摆效果栏不受这套规则影响。

### 日文卡名和正文的注音 {#jp-ruby}

默认日文样式下，`name` 和 `cardText` 分别按自己的字号调整假名间距。用 `[竜(りゅう)]` 给单字注音，或用 `[異解△(イカイ)]` 让几个字共用一组读音。整名共用读音时，卡名仍会适配单行宽度。

卡名先排好母字，再沿水平方向调整注音。短读音可以在多个母字上方分散排列。连续的字母缩写可以分开标注，例如 `[C(カオス)][i(イマジナリー)][No.(ナンバーズ)]1000`。读音过长时会共用缩写的宽度，后面的数字不参与分配。

正文和灵摆效果的注音优先居中。遇到 `て[X(エクシーズ)][召(しょう)][喚(かん)]` 这样的组合，会分别调整 X 两侧的间距。相邻读音发生冲突时可以左右错开，移动量可以不同。

行首和行尾的注音可以各伸出 0.75 个注音字身。超长读音会利用两侧空白并收窄，减少对相邻短读音的挤压。正文启用描边时沿用通用注音规则。

### 连接标记与 LINK 数值 {#link-arrows}

`1` 至 `8` 依次为上、右上、右、右下、下、左下、左、左上。LINK 数值等于有效方向去重后的数量，`[1, 4, 6, 6]` 显示 `LINK-3`。
