# Upgrade from 1.x to 2.0

Yugioh Card 2.0 revises the card data fields. Update constructor `data`, calls to `setData()`, and stored JSON together. This guide uses 1.9.2 as the baseline. [yugioh-card 1.9.2](https://www.npmjs.com/package/yugioh-card/v/1.9.2)

## Before and after {#example}

This is a partial data object for a monster card. Segment numbers start at `1` and follow newlines in `cardText`.

```diff
- { "description": "A demo monster.", "image": "/dragon.png", "scale": 1,
-   "firstLineCompress": true, "descriptionAlign": false }
+ { "cardText": "A demo monster.", "artwork": "/dragon.png", "renderScale": 1,
+   "compressCardTextSegments": [1], "cardTextAlign": "justify" }
```

## Field mapping {#field-mapping}

### All cards {#all}

| 1.x | 2.0 |
| --- | --- |
| `scale` | `renderScale` |
| `radius` | `roundCorners` |

### Cards with artwork {#image}

| 1.x | 2.0 |
| --- | --- |
| `image` | `artwork` |

### Yu-Gi-Oh!, Rush Duel, and Series 2 {#front}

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

### Yu-Gi-Oh! and Series 2 {#pair}

| 1.x | 2.0 |
| --- | --- |
| `align` | `nameTextAlign` |
| `copyright` | `copyrightLanguage` |
| `font` | `textStylePreset` |

Remove `gradient`, `gradientColor1` and `gradientColor2`. For 2.0 beta data, also remove `applyNameGradient`, `nameGradientColor1` and `nameGradientColor2`. The two colors have no direct foil equivalent. Use `nameFinish: 'silver-prism'` for fine prismatic foil or `nameFinish: ''` to keep plain ink regardless of rarity. [Name finish](../reference/effects.md#name-finish) and [light animation](../reference/effects.md#animate-light)

### Yu-Gi-Oh! {#ygo}

| 1.x | 2.0 |
| --- | --- |
| `pendulumType` | `pendulumFrame` |
| `pendulumDescription` | `pendulumEffect` |
| `atkBar` | `showBattleStats` |
| `arrowList` | `linkArrows` |
| `rare` | `rarity` |
| `twentieth: true / false` | `stamp: '20th' / ''` |

The 2.0 beta field `show20thAnniversaryMark` has been removed. Replace it with [`stamp: '20th'`](../reference/effects.md#stamp) for `true` or `stamp: ''` for `false`. The renderer does not convert the old field automatically.

In the `yugioh/image/` directory under `resourcePath`, update `stamp-20th.svg` and add both `stamp-25th.svg` and `stamp-10000.svg`. Use `stamp: '25th'` for the 25th anniversary stamp or `stamp: '10000'` for the Ten Thousand Dragon stamp.

Existing data with `rarity: ''` uses **No rarity**. To show the static paper highlight on [Common or Rare cards](../reference/effects.md#n-r), set `rarity` to `'n'` or `'r'`. For a silver foil name on Rare cards, also set `nameFinish: 'silver'`. The renderer never infers rarity from the name finish.

Use `rarity` for the base finish and `parallel` for the [full-card foil](../reference/effects.md#parallel) pattern. The renderer no longer converts legacy foil values. The available values for `parallel` are <!-- rarity-options:parallel -->.

To use Millennium foil (`parallel: 'millennium'`), add `yugioh/image/parallel-millennium.svg` under `resourcePath`.

If the rarity field previously specified the foil, set `rarity` to `''`. If you already used separate fields, update only `parallel`. Keep the existing `nameFinish` in both cases. To leave the card without an overlay, omit `parallel` or set it to `''`.

### Rush Duel {#rush}

| 1.x | 2.0 |
| --- | --- |
| `legend` | `showLegendMark` |
| `rare` | `rarity` |

With a valid `rarity`, static highlights remain visible when [light animation](../reference/effects.md#animate-light) is off and in Node.js exports. The available Rush Duel rarities are unchanged.

### Yu-Gi-Oh! Card Back {#back}

| 1.x | 2.0 |
| --- | --- |
| `type` | `backDesign` |
| `logo` | `gameLogo` |
| `konami` | `showKonamiLogo` |
| `register` | `showRegisteredMark` |

### Field Center Card {#center}

| 1.x | 2.0 |
| --- | --- |
| `cardBack` | `renderBackSide` |

The [Field Center Card](../reference/cards/field-center.md) defaults to Simplified Chinese, brushed silver and the regular logo on the back. Set `language: 'en'` for the English frame.

## Value and rendering changes {#behavior}

Use `linkArrows` in place of `arrowList`. The Link Rating counts unique valid directions. Duplicate positions in older data can produce a different rating in 2.0.

`cardTextAlign` also accepts `'left'` and `'right'`. Set `compressCardTextSegments: [1, 3]` to fit the first and third segments on one line each.

Remove `rare` from Series 2 data. You can keep `password` in stored Rush Duel data.

## Check the upgrade {#checklist}

Deploy the matching SVG and font directories together and refresh cached assets.

1. Install the 2.0 package and update the [static assets](../guide/resources.md) at `resourcePath` to the corresponding version, including the new `ygo-jp.woff2`.
2. Convert stored JSON and check the fields and enums in the [API reference](../reference/). Choose the mapping for the original class. For example, `type` refers to different options on card fronts and card backs.
3. In both the browser and Node.js, read and await `card.ready` after each `setData()` call, then export. Use the [Node.js example](../guide/node.md) to check batch exports.
4. Re-export representative cards. Check line wrapping and dimensions on Japanese ruby text, longer card text, and Link Monsters.
