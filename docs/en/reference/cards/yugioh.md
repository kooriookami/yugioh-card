# Yu-Gi-Oh!

<script setup>
import CardExample from '../../../.vitepress/components/CardExample.vue';
</script>

Import `YugiohCard` from `yugioh-card`. Pass card fields in the constructor's `data` option or to `setData()`.

<CardExample type="yugioh" />

## Example data {#example}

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

## Parameters {#parameters}

| Field | Type | Default | Meaning and values |
| --- | --- | --- | --- |
| `language` | `enum` | `'sc'` | `sc` Simplified Chinese, `tc` Traditional Chinese, `jp` Japanese, `kr` Korean, `en` English, `astral` Astral script |
| `textStylePreset` | `enum` | `''` | Font and text layout preset. `''` Language default, `custom1` Custom preset 1, `custom2` Custom preset 2 |
| `name` | `string` | `''` | Card name |
| `nameColor` | `string` | `''` | Ink color. An empty string uses the frame default |
| `nameFinish` | `enum` | `''` | [Name finish](../index.md#name-finish). `''`, `silver`, `gold`, `blue`, `red`, `silver-prism`, `gold-prism`, `blue-prism`, `red-prism` |
| `animateLight` | `boolean` | `false` | Browser animation for [paper, card finishes, stamps and names](../index.md#name-finish). Five seconds per cycle, up to 120 fps |
| `nameTextAlign` | `enum` | `'left'` | `left` Left, `center` Centered, `right` Right |
| `cardLayout` | `enum` | `'monster'` | `monster` Monster, `spell` Spell, `trap` Trap, `pendulum` Pendulum |
| `attribute` | `enum` | `'dark'` | Monster Attributes include `dark` DARK, `light` LIGHT, `earth` EARTH, `water` WATER, `fire` FIRE, `wind` WIND, `divine` DIVINE, `''` Hide the Attribute |
| `spellTrapIcon` | `enum` | `''` | `''` No icon, `equip` Equip, `field` Field, `quick-play` Quick-Play, `ritual` Ritual, `continuous` Continuous, `counter` Counter |
| `artwork` | `string` | `''` | Artwork URL or absolute path |
| `monsterFrame` | `enum` | `'normal'` | Monster frames include `normal` Normal, `effect` Effect, `ritual` Ritual, `fusion` Fusion, `synchro` Synchro, `xyz` Xyz, `link` Link, `token` Token |
| `pendulumFrame` | `enum` | `'normal-pendulum'` | Pendulum frames include `normal-pendulum` Normal Pendulum, `effect-pendulum` Effect Pendulum, `ritual-pendulum` Ritual Pendulum, `fusion-pendulum` Fusion Pendulum, `synchro-pendulum` Synchro Pendulum, `xyz-pendulum` Xyz Pendulum |
| `level` | `number` | `0` | Monster Level |
| `rank` | `number` | `0` | Xyz Monster Rank |
| `pendulumScale` | `number` | `0` | Pendulum Scale on both sides |
| `pendulumEffect` | `string` | `''` | Pendulum Effect text |
| `monsterTypeLine` | `string` | `''` | Monster type line |
| `showBattleStats` | `boolean` | `true` | Show the divider, labels, and values for ATK / DEF or ATK / LINK |
| `atk` | `number` | `0` | ATK. `-1` shows `?` and `-2` shows `∞` |
| `def` | `number` | `0` | DEF. `-1` shows `?` and `-2` shows `∞` |
| `linkArrows` | `number[]` | `[]` | [Link Arrow positions](#link-arrows) |
| `cardText` | `string` | `''` | Card Text. `\n` starts a new segment |
| `compressCardTextSegments` | `number[]` | `[]` | Fit each selected segment on one line. Numbering starts at `1` |
| `cardTextAlign` | `enum` | `'justify'` | `left` Left, `center` Centered, `right` Right, `justify` Justified |
| `bodyTextFontSizeScale` | `number` | `1` | Font size multiplier for Card Text, Pendulum Effect, and their ruby text |
| `bodyTextStrokeWidth` | `number` | `0` | Stroke width for Card Text, Pendulum Effect, the monster type line, and their ruby text |
| `cardNumber` | `string` | `''` | Set number |
| `password` | `string` | `''` | Card password. A string preserves leading zeros |
| `copyrightLanguage` | `enum` | `''` | `''` Hide the copyright mark, `sc` Simplified Chinese, `jp` Japanese, `en` English |
| `cornerMark` | `enum` | `''` | `''` No mark, `laser1` Hologram pattern 1, `laser2` Hologram pattern 2, `laser3` Hologram pattern 3, `laser4` Solid-color mark |
| `rarity` | `enum` | `''` | `''` Default finish, <!-- rarity-options:yugioh --> |
| `parallel` | `Parallel` | No overlay | [Full-card foil](#parallel). <!-- rarity-options:parallel --> |
| `stamp` | `Stamp` | `''` | [Stamp](#stamp). <!-- rarity-options:stamp --> |
| `roundCorners` | `boolean` | `true` | Round the corners |
| `renderScale` | `number` | `1` | Scale relative to native dimensions |

### Super Rare, Ultra Rare and Gold Rare {#sr-ur}

The rainbow film on `sr` covers only the visible artwork, attribute, Level and Rank stars, Spell/Trap icons, Pendulum diamonds and active Link Arrows. The name panel, card background, effect text and Pendulum Scale numbers have no rainbow film. With `animateLight` enabled, the exposed paper catches a soft highlight.

`ur` uses the same surface as `sr`. `gr` adds smooth gold frames to that finish. Updating only `rarity` with `setData()` keeps the current name finish. Selecting a rarity in the Playground applies the [recommended name finish](../index.md#rarity-pairings).

### Ultimate Rare and Collector’s Rare {#relief}

`utr` simulates the Series 13 Japanese Ultimate Rare finish. The card has a grainy embossed frame and glossy outer and artwork borders. The subject has a varnished sheen over a background of fine curved grooves. A band of light rotates across concentric rings on the attribute icon and Level or Rank stars.

`cr` simulates the Japanese LIMIT OVER COLLECTION finish. A film of reflective shards covers the colored frame and icons. Fine parallel grooves run across each smaller facet of the outer border. In the artwork background, the grooves change direction from shard to shard.

Both finishes estimate the subject’s outline from the artwork, so results vary by image. Reflections follow the contours of Spell/Trap icons. The adjacent text and ruby keep their original colors. Set the name finish separately with `nameFinish`.

### Full-card foil {#parallel}

Use `parallel` to overlay a pattern on any base rarity. Cross (`cross`) reproduces the Parallel (PR) finish. It gives a Common card the Normal Parallel (NPR) finish. On an Ultra Rare card, the artwork and icons keep their rainbow sheen beneath the crosses. Dots (`dot`), Shards (`shard`) and Squares (`square`) reproduce the staggered dots, irregular shards and hollow squares found on Duel Terminal (DT) cards.

Millennium (`millennium`) covers the card with vertical columns of Egyptian hieroglyphs. The glyphs and dividing lines shine brightest along the moving white highlight. Different colors appear on either side of the highlight, and fine grains sparkle as the light moves. The renderer loads `yugioh/image/parallel-millennium.svg` under `resourcePath` only when you select Millennium.

The film covers names in plain ink, Spell/Trap labels and effect text. Foil names and the security mark sit above the film. With animation enabled, the film and the base finish share the same moving light. The paper gets no additional highlight.

Prismatic Secret (`pser`) has a metallic frame and leaves the text box clear. Secret Rare with Cross (`ser` + `cross`) keeps the original frame and adds foil over the text. You can also add Cross to Prismatic Secret (`pser` + `cross`). Removing the foil preserves the Prismatic Secret finish.

```ts
import { resolveParallel } from 'yugioh-card';

card.setData({ rarity: 'ur', nameFinish: 'gold', parallel: 'cross' });
await card.ready;
resolveParallel(card.data); // 'cross'

card.setData({ parallel: 'millennium' }); // Switch to Millennium and keep the Ultra Rare finish and gold name
await card.ready;

card.setData({ parallel: '' }); // Remove only the full-card film
await card.ready;
```

`resolveParallel(data)` returns the current foil pattern, or `''` if `parallel` is empty, omitted or invalid.

### Secret Rare variants and the Holographic finish {#secret}

`ser`, `pser` and `gser` have their own rarity presets. They share the pattern of `cross` with fine vertical lines in the horizontal bands of light. The descriptions below assume no additional full-card foil.

`ser`, `pser` and `gser` layer the cross pattern over the `sr` rainbow film at 55% of its usual strength on visible artwork and symbols. Both layers follow the same light. `ser` covers only these areas and keeps the original frame.

The cross pattern on `pser` and `gser` extends to the background and metal borders, leaving effect text, battle stats and Pendulum Scale numbers clear. `gser` uses textured gold frames. `pser` uses a silver border and artwork frame. Its text box has the same textured gold trim as `gser` on non-Pendulum Cards. On Pendulum Cards, all `pser` frames are silver.

`esr` uses fine diagonal lines that run from the lower left to the upper right across the background and the entire illustration. They light up in bands as the light moves. The outer border and artwork frame are silver. As with `pser`, the text box, battle stats, Pendulum Effect and Pendulum Scale numbers stay clear of the film. The red and blue gems still reflect light. On non-Pendulum Cards, the text box trim keeps its original color and has no diagonal lines.

The border and artwork frame of `hr` share the silver base of `pser` and add a holographic spectrum.

Use `animateLight` for motion and set `nameFinish` separately to style the name.

```js
card.setData({ rarity: 'esr', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
```

### Stamp {#stamp}

Use `stamp` to select the stamp behind the card text. For the 10000 stamp, pass the string `'10000'`. Changing or clearing the stamp in the Playground preserves `rarity`, the full-card foil, the name finish and the animation setting. The rarity menu displays the [shortcut](../index.md#ocg-pairings) that matches the current combination, if any.

All stamps use the same translucent light gray, allowing the paper color and texture to show through. With `animateLight` enabled in a browser, a soft white highlight sweeps over the stamp in sync with the rest of the card. The cutouts stay transparent. With animation off or in Node.js, the stamp shows only its base color and outlines.

```js
card.setData({ rarity: 'pser', nameFinish: 'red-prism', stamp: '20th', animateLight: true });
await card.ready;

card.setData({ stamp: '10000' }); // Change only the stamp
await card.ready;

card.setData({ stamp: '' }); // Remove only the stamp, keeping the PSER finish and red prism name
await card.ready;
```

### Japanese effect text {#jp-effect-text}

With the default Japanese style and justified alignment, multiline `cardText` adjusts spacing on each line and chooses a horizontal scale to fit the available height. If only a few characters wrap onto the last line, the layout engine automatically tries to tighten spacing to save a line. It preserves explicit line breaks.

Explicit segment compression, body text strokes and other alignments use the general layout rules. The card name, monster type line and Pendulum Effect box follow their own layout rules.

### Japanese ruby in names and card text {#jp-ruby}

The default Japanese style spaces kana separately for `name` and `cardText`. Use `[竜(りゅう)]` for one character or `[異解△(イカイ)]` for a shared reading. A name with one reading across the entire title still fits on one line.

The card name is laid out first, then the ruby adjusts to fit. Short readings can spread across several characters. You can annotate an abbreviation in parts, as in `[C(カオス)][i(イマジナリー)][No.(ナンバーズ)]1000`. Long readings share the width of the abbreviation, leaving the digits clear.

In Card Text and Pendulum Effects, ruby stays centered over its base when possible. In `て[X(エクシーズ)][召(しょう)][喚(かん)]`, the space on each side of X adjusts independently. Neighboring readings can move by different amounts to avoid overlap.

Ruby can extend up to 0.75 ruby em beyond either end of a line. Very long readings use nearby space and narrow to keep neighboring short readings close to their centers. Card text with a stroke uses the general ruby rules.

### Link Arrows and Link Rating {#link-arrows}

`1` through `8` map to up, upper-right, right, lower-right, down, lower-left, left, and upper-left. LINK counts unique valid directions. `[1, 4, 6, 6]` displays `LINK-3`.
