# Yu-Gi-Oh! Series 2

<script setup>
import CardExample from '../../../.vitepress/components/CardExample.vue';
</script>

Import `YugiohSeries2Card` from `yugioh-card`. Pass card fields in the constructor's `data` option or to `setData()`.

<CardExample type="yugioh-series-2" />

## Example data {#example}

```json
{
  "language": "jp",
  "name": "[青眼の白龍(ブルーアイズ・ホワイト・ドラゴン)]",
  "attribute": "light",
  "level": 8,
  "monsterTypeLine": "ドラゴン[族(ぞく)]",
  "atk": 3000,
  "def": 2500,
  "cardNumber": "LB-01"
}
```

## Parameters {#parameters}

| Field | Type | Default | Meaning and values |
| --- | --- | --- | --- |
| `language` | `enum` | `'jp'` | `jp` Japanese |
| `textStylePreset` | `enum` | `''` | Font and text layout preset. `''` Language default, `custom1` Custom preset 1, `custom2` Custom preset 2 |
| `name` | `string` | `''` | Card name |
| `nameColor` | `string` | `''` | Ink color. An empty string uses the frame default |
| `nameFinish` | `enum` | `''` | [Name finish](../index.md#name-finish). `''`, `silver`, `gold`, `blue`, `red`, `silver-prism`, `gold-prism`, `blue-prism`, `red-prism` |
| `animateLight` | `boolean` | `false` | Experimental browser animation for [paper and foil names](../index.md#name-finish). Five seconds per cycle, up to 120 fps |
| `nameTextAlign` | `enum` | `'left'` | `left` Left, `center` Centered, `right` Right |
| `cardLayout` | `enum` | `'monster'` | `monster` Monster, `spell` Spell, `trap` Trap |
| `attribute` | `enum` | `'dark'` | Monster Attributes include `dark` DARK, `light` LIGHT, `earth` EARTH, `water` WATER, `fire` FIRE, `wind` WIND, `divine` DIVINE, `''` Hide the Attribute |
| `spellTrapIcon` | `enum` | `''` | `''` No icon, `equip` Equip, `field` Field, `quick-play` Quick-Play, `ritual` Ritual, `continuous` Continuous, `counter` Counter |
| `artwork` | `string` | `''` | Artwork URL or absolute path |
| `monsterFrame` | `enum` | `'normal'` | Monster frames include `normal` Normal, `effect` Effect, `ritual` Ritual, `fusion` Fusion, `tormentor` Obelisk the Tormentor, `sky-dragon` Slifer the Sky Dragon, `winged-dragon` The Winged Dragon of Ra |
| `level` | `number` | `0` | Monster Level |
| `monsterTypeLine` | `string` | `''` | Monster type line |
| `atk` | `number` | `0` | ATK. `-1` shows `????` and `-2` shows `X000` |
| `def` | `number` | `0` | DEF. `-1` shows `????` and `-2` shows `X000` |
| `cardText` | `string` | `''` | Card Text. `\n` starts a new segment |
| `compressCardTextSegments` | `number[]` | `[]` | Fit each selected segment on one line. Numbering starts at `1` |
| `cardTextAlign` | `enum` | `'justify'` | `left` Left, `center` Centered, `right` Right, `justify` Justified |
| `bodyTextFontSizeScale` | `number` | `1` | Font size multiplier for Card Text and its ruby text |
| `bodyTextStrokeWidth` | `number` | `0` | Stroke width for Card Text, the monster type line, and their ruby text |
| `cardNumber` | `string` | `''` | Set number |
| `password` | `string` | `''` | Card password. A string preserves leading zeros |
| `copyrightLanguage` | `enum` | `''` | `''` Hide the copyright mark, `jp` Japanese |
| `cornerMark` | `enum` | `''` | `''` No mark, `laser1` Hologram pattern 1, `laser2` Hologram pattern 2, `laser3` Hologram pattern 3, `laser4` Solid-color mark |
| `roundCorners` | `boolean` | `true` | Round the corners |
| `renderScale` | `number` | `1` | Scale relative to native dimensions |

Use `[text(reading)]` to add ruby to supported fields such as the card name.
