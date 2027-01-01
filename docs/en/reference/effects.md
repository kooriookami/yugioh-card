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

The finishes below apply to Yu-Gi-Oh! cards. For Rush Duel, see [finishes and pairings](#rush-pairings).

### No rarity, Common and Rare {#n-r}

The Playground leaves **Rarity** empty by default (`rarity: ''`) so you can export a card without a paper highlight. Use the clear button in the field to return to **Select rarity**. For a static image with no finishes, turn off light animation and set `rarity`, `nameFinish`, `parallel` and `stamp` to `''`.

Only Yu-Gi-Oh! cards support Common (`n`) and Rare (`r`). Both use the same paper highlight, which stays in place when animation is off. The Playground pairs Common with plain ink and Rare with a silver foil name. In the API, use `card.setData({ rarity: 'r', nameFinish: 'silver' })` to apply both the Rare finish and the silver name.

### Super, Ultra and Gold Rare {#sr-ur}

The rainbow film on `sr` covers only the visible artwork, attribute, Level and Rank stars, Spell/Trap icons, Pendulum diamonds and active Link Arrows. The name panel, card background, effect text and Pendulum Scale numbers have no rainbow film.

`ur` and `gr` have the same rainbow highlights as `sr`. `gr` also adds a smooth gold frame.

### Ultimate and Collector’s Rare {#relief}

`utr` simulates the Series 13 Japanese Ultimate Rare finish. The card has a grainy embossed frame and glossy outer and artwork borders. The subject has a varnished sheen over a background of fine curved grooves. A band of light rotates across concentric rings on the attribute icon and Level or Rank stars.

`cr` simulates the Japanese LIMIT OVER COLLECTION finish. A film of reflective shards covers the colored frame and icons. Fine parallel grooves run across each smaller facet of the outer border. In the artwork background, the grooves change direction from shard to shard.

Both finishes vary with the artwork. Spell and Trap icons reflect light while the text and ruby next to them keep their original colors. Set the name finish separately with `nameFinish`.

### Secret Rare variants {#secret}

`ser`, `pser` and `gser` add rainbow reflections and a sparkling cross pattern to the artwork and icons. `ser` keeps the original frame.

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

Millennium (`millennium`) adds vertical columns of Egyptian hieroglyphs across the card.

Full-card foil covers names in plain ink, Spell/Trap labels and effect text. Foil names and the security mark remain clearly visible.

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

Set `nameFinish` independently of `rarity`. A foil finish changes the name’s color and outline while preserving the ruby color. Clearing the finish restores `nameColor`. When both are empty, Yu-Gi-Oh! and Series 2 use black or white according to the frame. Rush Duel uses black.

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

The light gray stamp lets the paper color and texture show through. With animation enabled, a silver highlight moves across the stamp.

```js
card.setData({ rarity: 'pser', nameFinish: 'red-prism', stamp: '20th', animateLight: true });
await card.ready;

card.setData({ stamp: '10000' }); // Change only the stamp
await card.ready;

card.setData({ stamp: '' }); // Remove only the stamp, keeping the PSER finish and red prism name
await card.ready;
```

## Light animation {#animate-light}

`animateLight` defaults to `false`. Set it to `true` in a browser to sweep light down and to the right every five seconds, even when no rarity is selected.

Yu-Gi-Oh! and Rush Duel cards with a `rarity` keep static highlights when animation is off. On Series 2 cards, the paper, name and security mark reflect light only during animation.

A PNG exported in the browser captures a single frame. For a consistent result, set `animateLight: false` and await `card.ready` before exporting. Node.js always exports a static image.

## Rarity pairings {#rarity-pairings}

Choosing a card rarity in the [Playground](../playground/) writes both `rarity` and the recommended `nameFinish` to the JSON editor. You can then adjust the name finish separately. Clearing the rarity restores plain ink. Choosing or clearing a rarity leaves the light animation setting unchanged. When editing JSON directly or calling `setData()`, you can set each field independently.

### Yu-Gi-Oh! {#ocg-pairings}

These pairings are based on Japanese printings and appear in the same order as the Playground, from lowest to highest rarity. Collector’s Rare uses silver foil to approximate the reflective lettering.

| Rarity | `rarity` | `nameFinish` | `stamp` |
| --- | --- | --- | --- |
<!-- rarity-rows:yugioh -->

In the Playground, choosing a standard rarity or clearing the rarity removes the full-card foil and [stamp](#stamp), even if you previously customized the pairing. The three commemorative shortcuts at the end of the table also remove the foil. Each sets `rarity` to `'pser'` and applies the matching name finish and stamp.

When you edit JSON, the Playground selects a shortcut only if `rarity`, `nameFinish` and `stamp` all match that row.

### Full-card foil pairings {#parallel-pairings}

Any base rarity can use one layer of [full-card foil](#parallel). In the Playground, choose a rarity first, then select a foil pattern. Changing or clearing `parallel` preserves the current rarity, name finish and stamp.

### Rush Duel {#rush-pairings}

`sr` adds rainbow reflections to the artwork, attribute and Level icons, as with [Yu-Gi-Oh! Super Rare](#sr-ur). `rr` gives the artwork a relief effect.

`pser` adds a silver border and a sparkling cross pattern with rainbow reflections similar to [Yu-Gi-Oh! Prismatic Secret Rare](#secret). The effect is softer in the text box and leaves ATK, DEF and MAXIMUM ATK lettering clear.

| Rarity | `rarity` | `nameFinish` |
| --- | --- | --- |
<!-- rarity-rows:rush-duel -->
