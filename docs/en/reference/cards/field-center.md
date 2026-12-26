# Field Center Card

<script setup>
import CardExample from '../../../.vitepress/components/CardExample.vue';
</script>

Import `FieldCenterCard` from `yugioh-card`. Pass card fields in the constructor's `data` option or to `setData()`.

<CardExample type="field-center" />

## Example data {#example}

```json
{
  "language": "sc",
  "background": "silver",
  "centerBackground": "egypt-orange",
  "backLogo": "normal",
  "artwork": "/artwork.png",
  "renderBackSide": false,
  "roundCorners": true,
  "renderScale": 1
}
```

## Parameters {#parameters}

| Field | Type | Default | Meaning and values |
| --- | --- | --- | --- |
| `language` | `enum` | `'sc'` | Frame text in Simplified Chinese (`sc`), Traditional Chinese (`tc`), Japanese (`jp`) or English (`en`) |
| `background` | `FieldCenterBackground` | `'silver'` | Outer background on either side |
| `centerBackground` | `enum` | `'egypt-orange'` | Colored background under the circle on the back. Excludes `silver` |
| `backLogo` | `enum` | `'normal'` | Choose `normal` or `20th` for the anniversary mark |
| `artwork` | `string` | `''` | Artwork URL or absolute path |
| `roundCorners` | `boolean` | `true` | Round the corners |
| `renderBackSide` | `boolean` | `false` | Show the back. Artwork appears on the front |
| `renderScale` | `number` | `1` | Scale relative to native dimensions |

Replace `/artwork.png` in the example with your artwork URL.

## Background keys {#backgrounds}

Import `fieldCenterBackgrounds` from `yugioh-card` for the 18 keys. The frame opening clips the artwork. The back loads only the selected outer and center backgrounds, circle, logo and edge. Switching back to the front restores the artwork and language.

- **Brushed silver**　`silver`
- **Egyptian motifs**　`egypt-blue`, `egypt-purple`, `egypt-pink`, `egypt-red`, `egypt-yellow`, `egypt-orange`, `egypt-black`
- **Stripes**　`line-purple`, `line-lime`, `line-emerald`, `line-lake-blue`, `line-royal-blue`, `line-yellow`, `line-red`, `line-fuchsia`, `line-watermelon`, `line-black`
