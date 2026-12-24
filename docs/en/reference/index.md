# Shared API

Import the classes below from `yugioh-card`. Each class takes `CardOptions<TData>`. Pass card fields in `data`.

| Card | Class |
| --- | --- |
| [Yu-Gi-Oh!](./cards/yugioh.md) | `YugiohCard` |
| [Rush Duel](./cards/rush-duel.md) | `RushDuelCard` |
| [Yu-Gi-Oh! Card Back](./cards/yugioh-back.md) | `YugiohBackCard` |
| [Field Center Card](./cards/field-center.md) | `FieldCenterCard` |
| [Yu-Gi-Oh! Series 2](./cards/yugioh-series-2.md) | `YugiohSeries2Card` |

## Constructor options {#card-options}

| Option | Type | Usage |
| --- | --- | --- |
| `view` | `ILeaferInputData['view']` | The DOM element that hosts the canvas in a browser. Optional in Node.js. |
| `data` | `Partial<TData>` | Fields to override in the default card data. |
| `resourcePath` | `string` | The [asset root](../guide/resources.md) for frames, icons, and fonts. |
| `skia` | `SkiaCanvas` | In Node.js, pass the object imported from `skia-canvas`. |
| `readyTimeout` | `number` | Timeout for each readiness cycle, in milliseconds. Defaults to `30000`. |

## Updates and readiness {#updates-and-ready}

`card.setData(patch)` merges the fields you supply and skips values of `undefined`. Pass `''` to explicitly clear text or artwork. The browser can preview a card with fallback fonts while the fonts load.

`await card.ready` waits for the current card's required fonts, images, final layout, and a draw. Read it again after each call to `setData()`. The promise rejects on required asset errors or a timeout. After handling an error, you can start another update to retry.

## Card rarity, name finish and light animation {#name-finish}

Yu-Gi-Oh!, Series 2 and Rush Duel share `NameFinishData`. The examples use plain ink by default. Choose a foil finish in the [Playground](../playground/) and enable light animation to see the reflections move.

| `nameFinish` | Name appearance |
| --- | --- |
| `''` | Plain ink in `nameColor` or the frame default |
| `silver` | Silver foil for R or HR |
| `gold` | Gold foil for UR or UTR |
| `silver-prism` | Silver prismatic foil for SER or PSER |
| `gold-prism` | Gold prismatic foil for 25th Anniversary names |
| `red-prism` | Red prismatic foil for 20th Anniversary names |

Set `nameFinish` independently of the card’s `rarity`. A foil finish supplies the base glyph color and a dark outline. Ruby color, spacing and horizontal compression stay the same. Clearing the finish restores `nameColor`. When both are empty, Yu-Gi-Oh! and Series 2 use black or white according to the frame. Rush Duel uses black.

The `NameFinish` type covers the six values above. `resolveNameFinish(data)` returns the effective finish or an empty string for a missing or invalid value.

Yu-Gi-Oh! and Rush Duel support a separate `rarity` setting. For example, `pser` adds a prismatic surface to the card while `nameFinish: ''` keeps the name in plain ink. Clearing `rarity` removes only the surface effect. Reflection intensity is fixed at 85%. Prismatic Secret Rare has a textured silver border. Among the [Yu-Gi-Oh! finishes](./cards/yugioh.md#parallel), Normal Parallel, Secret Rare, Prismatic Secret Rare and Gold Secret Rare share a cross pattern. Gold Rare and Gold Secret Rare share the same gold base for their frames. Holographic and relief effects use the brightness of the flat artwork to simulate depth. Series 2 supports name finishes only.

The experimental `animateLight` option defaults to `false`. In browsers, the same light sweeps down and to the right across the card and plain silver or gold foil names once every five seconds. On these names, only the highlights move. The base color and shading stay fixed. On finishes with separate highlights for attribute icons and stars, these highlights appear as the light passes. Silver, gold and red prismatic names keep their base color. Individual facets sparkle at random intervals and shine brighter under the passing light. You can animate either finish on its own. The animation follows the browser’s refresh rate up to 120 fps. Dropped frames do not change the speed. Turning it off restores static front lighting. Await `card.ready` after changing settings. Animation frames reuse the same readiness promise.

```ts
import { resolveNameFinish } from 'yugioh-card';

card.setData({ rarity: 'pser', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
resolveNameFinish(card.data); // 'silver-prism'

card.setData({ nameFinish: '' }); // Plain ink returns while the card surface keeps reflecting light
await card.ready;
```

Browser PNG exports capture a single frame. Disable animation for repeatable output. Node.js always uses static front lighting. Destroying the card stops animation.

## Export and cleanup with Leafer {#export-and-destroy}

`card.leafer` is the Leafer instance that renders the card. It provides both `export()` and `destroy()`.

- Call `card.leafer.export()` to export the card. In Node.js, pass `'png'` and `{ screenshot: true, blob: true }` to receive a PNG `Buffer` in `data` on success. See LeaferJS for all file types and options. [Browser download example](../guide/browser.md) · [Leafer export API](https://www.leaferjs.com/ui/en/reference/UI/export.html)
- Call `card.leafer.destroy(true)` when unmounting a component or finishing a script. Pass `true` to destroy the instance synchronously. [Leafer destroy API](https://www.leaferjs.com/ui/en/reference/UI/destroy.html#destroy-engine)

## Terminology {#terminology}

The field descriptions draw on the official TCG, OCG, and Rush Duel databases. Field names and enum values are shared across locales. [English TCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=en) · [Simplified Chinese OCG](https://db.yugioh-card-cn.com/card_search.action.html) · [Japanese OCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=ja) · [Rush Duel](https://www.db.yugioh-card.com/rushdb/?request_locale=ja)
