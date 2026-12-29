---
outline: [2, 3]
---

# Card effects

To recreate a printed card, start with the [rarity pairings](#rarity-pairings) and try them in the [Playground](../playground/). The examples below use a [Yu-Gi-Oh! card](./cards/yugioh.md) as `card`.

| Effect | Field | Supported cards |
| --- | --- | --- |
| [Card rarity](#rarity) | `rarity` | Yu-Gi-Oh!, Rush Duel |
| [Full-card foil](#parallel) | `parallel` | Yu-Gi-Oh! |
| [Name finish](#name-finish) | `nameFinish` | Yu-Gi-Oh!, Rush Duel, Yu-Gi-Oh! Series 2 |
| [Stamp](#stamp) | `stamp` | Yu-Gi-Oh! |
| [Light animation](#animate-light) | `animateLight` | Yu-Gi-Oh!, Rush Duel, Yu-Gi-Oh! Series 2 |

## Card rarity {#rarity}

Use `rarity` to set the base finish. Changing or clearing only `rarity` with `setData()` preserves the name finish, full-card foil and stamp. Selecting a rarity in the Playground applies the [recommended pairing](#rarity-pairings).

Holographic and relief finishes use the brightness of the flat artwork to simulate depth. The descriptions below cover Yu-Gi-Oh! cards. For Rush Duel, see [Rush Duel finishes and pairings](#rush-pairings).

### No rarity, Common and Rare {#n-r}

The default **No rarity** (`rarity: ''`) lets you export a card without a paper highlight. For a static image with no finishes, turn off light animation and set `rarity`, `nameFinish`, `parallel` and `stamp` to `''`.

Only Yu-Gi-Oh! cards support Common (`n`) and Rare (`r`). Both use the same paper highlight, which stays in place when animation is off. The Playground pairs Common with plain ink and Rare with a silver foil name. In the API, use `card.setData({ rarity: 'r', nameFinish: 'silver' })` to apply both the Rare finish and the silver name.

### Super, Ultra and Gold Rare {#sr-ur}

The rainbow film on `sr` covers only the visible artwork, attribute, Level and Rank stars, Spell/Trap icons, Pendulum diamonds and active Link Arrows. The name panel, card background, effect text and Pendulum Scale numbers have no rainbow film.

`sr`, `ur` and `gr` share a smooth rainbow film. As the light sweeps across the card, red, green and blue peak at different angles, keeping the linework and shadow detail visible. `gr` adds smooth gold frames with the same gold base as `gser`.

### Ultimate and Collector’s Rare {#relief}

`utr` simulates the Series 13 Japanese Ultimate Rare finish. The card has a grainy embossed frame and glossy outer and artwork borders. The subject has a varnished sheen over a background of fine curved grooves. A band of light rotates across concentric rings on the attribute icon and Level or Rank stars.

`cr` simulates the Japanese LIMIT OVER COLLECTION finish. A film of reflective shards covers the colored frame and icons. Fine parallel grooves run across each smaller facet of the outer border. In the artwork background, the grooves change direction from shard to shard.

Both finishes estimate the subject’s outline from the artwork, so results vary by image. Reflections follow the contours of Spell/Trap icons. The adjacent text and ruby keep their original colors. Set the name finish separately with `nameFinish`.

### Secret Rare variants {#secret}

`ser`, `pser` and `gser` have their own rarity presets. They share the pattern of `cross` with fine vertical lines in the horizontal bands of light. The descriptions below assume no additional full-card foil.

All three rarities layer the cross pattern over a rainbow undercoat on visible artwork and symbols. The undercoat uses the same continuous rainbow effect as Super Rare (`sr`) at 55% color intensity. Both layers follow the same band of light. Only the upper cross layer adds a white highlight. `ser` covers only these areas and keeps the original frame.

The cross pattern on `pser` and `gser` extends to the background and metal borders, leaving effect text, battle stats and Pendulum Scale numbers clear. `gser` uses textured gold frames. `pser` uses a silver border and artwork frame. Its text box has the same textured gold trim as `gser` on non-Pendulum Cards. On Pendulum Cards, all `pser` frames are silver.

### Extra Secret and Holographic {#esr-hr}

`esr` uses fine diagonal lines that run from the lower left to the upper right across the background and the entire illustration. They light up in bands as the light moves. The outer border and artwork frame are silver. As with `pser`, the text box, battle stats, Pendulum Effect and Pendulum Scale numbers stay clear of the film. The red and blue gems still reflect light. On non-Pendulum Cards, the text box trim keeps its original color and has no diagonal lines.

On `hr`, some of the artwork’s original color shows through a silvery blue base. The color and shading of the relief change as the light moves. The border and artwork frame share the silver base of `pser` and add a holographic spectrum.

```js
card.setData({ rarity: 'esr', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
```

## Full-card foil {#parallel}

You can add one layer of full-card foil over any base rarity on a Yu-Gi-Oh! card. Setting `parallel` alone gives the foil a static reflection even when `rarity` is empty. Call `setData({ parallel: '' })` to remove only the foil.

Cross (`cross`) reproduces the Parallel (PR) finish. It gives a Common card the Normal Parallel (NPR) finish. On an Ultra Rare card, the artwork and icons keep their rainbow sheen beneath the crosses. Dots (`dot`), Shards (`shard`) and Squares (`square`) reproduce the staggered dots, irregular shards and hollow squares found on Duel Terminal (DT) cards.

Millennium (`millennium`) covers the card with vertical columns of Egyptian hieroglyphs. The glyphs and dividing lines shine brightest along the moving white highlight. Different colors appear on either side of the highlight, and fine grains sparkle as the light moves. The renderer loads `yugioh/image/parallel-millennium.svg` under `resourcePath` only when you select Millennium.

The film covers names in plain ink, Spell/Trap labels and effect text. Foil names and the security mark sit above the film. The full-card foil and base finish share a single band of light. When you combine them, the renderer applies the shared white highlight once and skips the paper highlight.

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

## Name finish {#name-finish}

Yu-Gi-Oh!, Series 2 and Rush Duel share `NameFinishData`. The examples use plain ink by default.

| `nameFinish` | Name appearance |
| --- | --- |
| `''` | Plain ink in `nameColor` or the frame default |
| `silver` | Silver foil |
| `gold` | Gold foil |
| `blue` | Blue foil |
| `red` | Red foil |
| `silver-prism` | Silver prism |
| `gold-prism` | Gold prism |
| `blue-prism` | Blue prism |
| `red-prism` | Red prism |

Set `nameFinish` independently of the card’s `rarity`. A foil finish supplies the base glyph color and a dark outline. Ruby color, spacing and horizontal compression stay the same. Clearing the finish restores `nameColor`. When both are empty, Yu-Gi-Oh! and Series 2 use black or white according to the frame. Rush Duel uses black.

The `NameFinish` type accepts the values in the table above. `resolveNameFinish(data)` returns the effective finish or an empty string for a missing or invalid value.

```ts
import { resolveNameFinish } from 'yugioh-card';

card.setData({ rarity: 'pser', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
resolveNameFinish(card.data); // 'silver-prism'

card.setData({ nameFinish: 'blue-prism' }); // Switch the name to blue prism and keep the card surface unchanged
await card.ready;

card.setData({ nameFinish: '' }); // Plain ink returns while the card surface keeps reflecting light
await card.ready;

card.setData({ rarity: 'n' }); // Switch to Common and keep the paper highlight
await card.ready;
```

## Stamp {#stamp}

Use `stamp` to select the stamp behind the card text. The available values are <!-- rarity-options:stamp -->. For the 10000 stamp, pass the string `'10000'`.

Changing or clearing the stamp in the Playground preserves `rarity`, the full-card foil, the name finish and the animation setting. The rarity menu displays the [shortcut](#ocg-pairings) that matches the current combination, if any.

All stamps use the same translucent light gray, allowing the paper color and texture to show through. With a valid rarity, the stamp and card share the same fixed light when animation is off. During animation, the highlight shifts from warm to cool silver as it sweeps over the stamp. The cutouts stay transparent.

```js
card.setData({ rarity: 'pser', nameFinish: 'red-prism', stamp: '20th', animateLight: true });
await card.ready;

card.setData({ stamp: '10000' }); // Change only the stamp
await card.ready;

card.setData({ stamp: '' }); // Remove only the stamp, keeping the PSER finish and red prism name
await card.ready;
```

## Light animation {#animate-light}

`animateLight` controls whether the light moves and defaults to `false`. On Yu-Gi-Oh! and Rush Duel cards with a valid `rarity`, exposed paper, foil names and security marks share a fixed light direction in static images. Stamps on Yu-Gi-Oh! cards follow the same light. If `rarity` is empty, these areas receive no extra static highlights. On Series 2 cards, highlights on the paper, name and security mark appear only during animation.

With animation enabled in a browser, a single broad band of light sweeps down and to the right every five seconds, even with no rarity selected. The band is brightest at the center and fades smoothly toward both edges.

Exposed paper on Common, Rare and partially foiled cards reflects light smoothly, with no added grain. The white highlight on the paper peaks at 13.5% in the center of the band. Diffuse reflections reach up to 1.5% on either side and drop to zero at the center. Still images and animation use the same reflection strengths.

Foil patterns and sparkles brighten as the light passes. At the edges of the band, diffuse reflections illuminate the pattern at up to 12% of the main light’s intensity. As the band moves away, ambient light at up to 8% keeps patterns such as the Millennium hieroglyphs faintly visible without adding sparkles. The finish, underlying color and film transparency determine the final brightness.

The white highlight shared by all foils peaks at 20% and is calculated separately from colored reflections. A single band of light travels in the same direction across all foils. The angles of the grooves, facets and raised surfaces determine where red, green and blue each shine brightest. For example, the four edges of a square on [Squares foil](#parallel) can reflect different colors at the same time while the underlying image remains visible in the center.

Paper highlights skip reflective areas such as film, metallic frames and relief finishes. Gold and silver frames show slightly different tints on either side of the light band. Bevels and engravings remain visible in the highlights. Foil names and the security mark sit above the paper highlights. The eye, letters and stars on the mark reflect different colors as the light moves.

On silver, gold, blue and red foil names, highlights sweep smoothly across the letters. The metallic color and shading remain visible in the bright areas. The hue shifts slightly across the band of light. Gold foil, for example, shifts from amber to pale gold.

On prismatic names, individual facets sparkle at different times and reflect different colors as the angle of the light changes. Silver shows the full rainbow. Gold favors warmer tones, while red and blue retain their red and cyan-blue bases.

Attribute icons and stars follow the same light as the artwork. Their reflections depend on the [card finish](#relief).

The animation follows the browser’s refresh rate up to 120 fps. Dropped frames do not change the speed. Turning it off restores static front lighting. Await `card.ready` after changing settings. Animation frames reuse the same readiness promise.

Browser PNG exports capture a single frame. Disable animation for repeatable output. Node.js always uses static front lighting. Destroying the card stops animation.

## Rarity pairings {#rarity-pairings}

Choosing a card rarity in the [Playground](../playground/) writes both `rarity` and the recommended `nameFinish` to the JSON editor. You can then adjust the name finish by hand. Clearing the rarity restores plain ink. For Yu-Gi-Oh! cards, choosing or clearing a rarity removes the full-card foil (`parallel: ''`) and leaves the light animation setting unchanged. When editing JSON directly or calling `setData()`, you can set each field independently.

### Yu-Gi-Oh! {#ocg-pairings}

These pairings are based on Japanese printings and appear in the same order as the Playground, from lowest to highest rarity. Collector’s Rare uses silver foil to approximate the reflective lettering.

| Rarity | `rarity` | `nameFinish` | `stamp` |
| --- | --- | --- | --- |
<!-- rarity-rows:yugioh -->

The last three rows are Playground shortcuts. Each sets `rarity` to `'pser'` and applies the matching name finish and [stamp](#stamp). When you edit JSON, the Playground selects a shortcut only if `rarity`, `nameFinish` and `stamp` all match that row.

Switching directly from one of these shortcuts to a standard rarity clears the stamp. If you select **20th Secret Rare** and then change the name finish to **Blue prism**, the menu shows **Prismatic Secret · PSER**. Switching to another standard rarity now keeps the 20th anniversary stamp.

### Full-card foil pairings {#parallel-pairings}

Any base rarity can use one layer of [full-card foil](#parallel). In the Playground, choose a rarity first, then select a foil pattern. Changing or clearing `parallel` preserves the current rarity, name finish and stamp.

### Rush Duel {#rush-pairings}

`sr` applies the same smooth rainbow film as [Yu-Gi-Oh! Super Rare](#sr-ur) to the visible artwork, attribute and Level badge. On `rr`, the slope of the embossed artwork determines the reflected colors. The icons reflect light as flat surfaces.

`pser` uses the same cross pattern and 55% rainbow undercoat as [Yu-Gi-Oh! Prismatic Secret Rare](#secret), with a silver outer border. The film reflects less light in the text box and leaves the ATK, DEF and MAXIMUM ATK lettering uncovered.

| Rarity | `rarity` | `nameFinish` |
| --- | --- | --- |
<!-- rarity-rows:rush-duel -->
