# 从 1.x 升级到 2.0

游戏王卡片 2.0 调整了数据字段。升级时请同时更新构造参数里的 `data`、`setData()` 调用和保存的 JSON。本页以 1.9.2 为对照。 [yugioh-card 1.9.2](https://www.npmjs.com/package/yugioh-card/v/1.9.2)

## 迁移示例 {#example}

下面是一张怪兽卡的部分数据。段号从 `1` 开始，按 `cardText` 中的换行分段。

```diff
- { "description": "A demo monster.", "image": "/dragon.png", "scale": 1,
-   "firstLineCompress": true, "descriptionAlign": false }
+ { "cardText": "A demo monster.", "artwork": "/dragon.png", "renderScale": 1,
+   "compressCardTextSegments": [1], "cardTextAlign": "justify" }
```

## 字段对照 {#field-mapping}

### 所有卡片 {#all}

| 1.x | 2.0 |
| --- | --- |
| `scale` | `renderScale` |
| `radius` | `roundCorners` |

### 支持卡图的卡片 {#image}

| 1.x | 2.0 |
| --- | --- |
| `image` | `artwork` |

### 游戏王、超速决斗、第 2 期 {#front}

| 1.x | 2.0 |
| --- | --- |
| `color` | `nameColor` |
| `type` | `cardLayout` |
| `icon` | `spellTrapIcon` |
| `cardType` | `monsterFrame` |
| `monsterType` | `monsterTypeLine` |
| `description` | `cardText` |
| `descriptionZoom` | `bodyTextFontSizeScale` |
| `descriptionWeight` | `bodyTextStrokeWidth` |
| `package` | `cardNumber` |
| `laser` | `cornerMark` |
| `firstLineCompress: true / false` | `compressCardTextSegments: [1] / []` |
| `descriptionAlign: true / false` | `cardTextAlign: 'center' / 'justify'` |

### 游戏王、第 2 期 {#pair}

| 1.x | 2.0 |
| --- | --- |
| `align` | `nameTextAlign` |
| `copyright` | `copyrightLanguage` |
| `font` | `textStylePreset` |

删除 `gradient`、`gradientColor1`、`gradientColor2`。使用过 2.0 测试版时，也请移除 `applyNameGradient`、`nameGradientColor1` 和 `nameGradientColor2`。原有两种颜色无法直接换算为箔面，建议改为 `nameFinish: 'silver-prism'`。要让卡名始终沿用普通印色，可选 `nameFinish: ''`。[查看卡名材质与流光](../reference/index.md#name-finish)

### 游戏王 {#ygo}

| 1.x | 2.0 |
| --- | --- |
| `pendulumType` | `pendulumFrame` |
| `pendulumDescription` | `pendulumEffect` |
| `atkBar` | `showBattleStats` |
| `arrowList` | `linkArrows` |
| `rare` | `rarity` |
| `twentieth: true / false` | `stamp: '20th' / ''` |

2.0 测试版的 `show20thAnniversaryMark` 已移除。请将 `true` 改为 [`stamp: '20th'`](../reference/cards/yugioh.md#stamp)，将 `false` 改为 `stamp: ''`。旧字段不会自动转换。

请在 `resourcePath` 下的 `yugioh/image/` 目录中更新 `stamp-20th.svg`，并添加 `stamp-25th.svg` 和 `stamp-10000.svg`。使用 `stamp: '25th'` 选择 25 周年钢印，使用 `stamp: '10000'` 选择 10000 钢印。

将[全卡闪膜](../reference/cards/yugioh.md#parallel)写入 `parallel`，用 `rarity` 选择基础罕贵度。保留原效果时按下表转换，`nameFinish` 沿用原值。

| 原值 | `rarity` | `parallel` |
| --- | --- | --- |
| `npr` | `''` | `pr` |
| `dt` 或 `dt-dot` | `''` | `dt-dot` |
| `dt-shard` | `''` | `dt-shard` |
| `dt-square` | `''` | `dt-square` |

旧数据省略 `parallel` 时，`rarity` 里的 `npr`、`dt-dot`、`dt-shard` 和 `dt-square` 仍然有效。`dt` 必须手动转换。两个字段同时存在时，显式指定的 `parallel` 优先，空字符串表示关闭闪膜。

在 Playground 载入这四种旧值后，罕贵度与全卡闪膜会分开显示。用选择器调整其中一项时，编辑器会把两项分别写入 JSON。

### 超速决斗 {#rush}

| 1.x | 2.0 |
| --- | --- |
| `legend` | `showLegendMark` |
| `rare` | `rarity` |

### 游戏王卡背 {#back}

| 1.x | 2.0 |
| --- | --- |
| `type` | `backDesign` |
| `logo` | `gameLogo` |
| `konami` | `showKonamiLogo` |
| `register` | `showRegisteredMark` |

### 场地中心卡 {#center}

| 1.x | 2.0 |
| --- | --- |
| `cardBack` | `renderBackSide` |

[场地中心卡](../reference/cards/field-center.md)默认使用简中金框、银灰拉丝和普通版背标。英文金框请设 `language: 'en'`。

## 值和渲染行为 {#behavior}

`arrowList` 改为 `linkArrows` 后，界面按有效且不重复的箭头数量计算 LINK。旧数据中重复的编号会得到不同的 LINK 数值。

`cardTextAlign` 还支持 `'left'` 和 `'right'`。使用 `compressCardTextSegments: [1, 3]` 可以指定第 1 段与第 3 段各压成一行。

第 2 期数据中可删除旧的 `rare`。超速决斗的 `password` 可保留在存储数据中。

## 升级后验证 {#checklist}

请整目录部署对应版本的 SVG 和字体，并刷新静态缓存。

1. 安装 2.0 发布包，并从对应版本更新 `resourcePath` 下的[静态资源](../guide/resources.md)，包括新版 `ygo-jp.woff2`。
2. 转换现有 JSON，再按[卡片参数](../reference/)核对字段与枚举。枚举按旧卡片类选正确的映射，例如 `type` 在前面版式和卡背中的含义不同。
3. 在浏览器和 Node.js 中，每次 `setData()` 后读取并等待当前的 `card.ready`，然后导出。按 [Node.js 示例](../guide/node.md)复核批量流程。
4. 重导出代表性样例，尤其是日文注音、接近文本框边界的正文和连接怪兽，确认换行与尺寸符合预期。
