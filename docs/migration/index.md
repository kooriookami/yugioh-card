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

删除 `gradient`、`gradientColor1`、`gradientColor2`。使用过 2.0 测试版时，也请移除 `applyNameGradient`、`nameGradientColor1` 和 `nameGradientColor2`。原有两种颜色无法直接换算为箔面，建议改为 `nameFinish: 'silver-prism'`。要让卡名始终沿用普通印色，可选 `nameFinish: ''`。[查看卡名材质](../reference/effects.md#name-finish)和[流光动画](../reference/effects.md#animate-light)

### 游戏王 {#ygo}

| 1.x | 2.0 |
| --- | --- |
| `pendulumType` | `pendulumFrame` |
| `pendulumDescription` | `pendulumEffect` |
| `atkBar` | `showBattleStats` |
| `arrowList` | `linkArrows` |
| `rare` | `rarity` |
| `twentieth: true / false` | `stamp: '20th' / ''` |

2.0 测试版的 `show20thAnniversaryMark` 已移除。请将 `true` 改为 [`stamp: '20th'`](../reference/effects.md#stamp)，将 `false` 改为 `stamp: ''`。旧字段不会自动转换。

请在 `resourcePath` 下的 `yugioh/image/` 目录中更新 `stamp-20th.svg`，并添加 `stamp-25th.svg` 和 `stamp-10000.svg`。使用 `stamp: '25th'` 选择 25 周年钢印，使用 `stamp: '10000'` 选择 10000 钢印。

旧数据中的 `rarity: ''` 对应「无罕贵度」。要显示[平卡或银字](../reference/effects.md#n-r)的静态纸面反光，请将 `rarity` 设为 `'n'` 或 `'r'`。银字的银箔卡名需单独设置 `nameFinish: 'silver'`。渲染器不会根据卡名材质推断罕贵度。

用 `rarity` 设置基础罕贵度，用 `parallel` 选择[全卡闪膜](../reference/effects.md#parallel)的图案。旧版闪膜值不再自动转换。`parallel` 的可选值为 <!-- rarity-options:parallel -->。

如需使用千年膜（`parallel: 'millennium'`），请在 `resourcePath` 下添加 `yugioh/image/parallel-millennium.svg`。

如果原先用罕贵度字段表示整卡闪膜，将 `rarity` 设为 `''`。如果原先已分开设置两个字段，只需更新 `parallel`。两种情况下都保留原来的 `nameFinish`。省略 `parallel` 或设为 `''` 时不叠加闪膜。

### 超速决斗 {#rush}

| 1.x | 2.0 |
| --- | --- |
| `legend` | `showLegendMark` |
| `rare` | `rarity` |

超速决斗的罕贵度选项保持不变。设置有效的 `rarity` 后，浏览器关闭[流光动画](../reference/effects.md#animate-light)时和 Node.js 导出时都会显示静态高光。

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
