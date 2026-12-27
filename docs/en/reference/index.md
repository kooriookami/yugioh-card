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

Yu-Gi-Oh!, Series 2 and Rush Duel share `NameFinishData`. The examples use plain ink by default. Try the [recommended pairings](#rarity-pairings) in the [Playground](../playground/) and enable light animation to see the reflections move.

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

Yu-Gi-Oh! and Rush Duel support a separate `rarity` setting. For example, `pser` adds a prismatic surface to the card while `nameFinish: ''` keeps the name in plain ink. Calling `setData({ rarity: '' })` removes only the surface effect. The reflection multiplier for rarity finishes is fixed at 85%. Prismatic Secret Rare has a textured silver border. Among the [Yu-Gi-Oh! finishes](./cards/yugioh.md#parallel), Normal Parallel, Secret Rare, Prismatic Secret Rare and Gold Secret Rare share a cross pattern. Gold Rare and Gold Secret Rare share the same gold base for their frames. Holographic and relief effects use the brightness of the flat artwork to simulate depth. Series 2 supports name finishes and has no `rarity` setting.

The experimental `animateLight` option defaults to `false`. In browsers, light sweeps down and to the right across the card once every five seconds. Even with both `rarity` and `nameFinish` empty, a soft white highlight passes over the paper at a peak opacity of 12%. The paper highlight skips reflective areas such as film, metallic frames and relief finishes. Foil names and the security mark sit above the paper highlight.

On silver, gold, blue and red foil names, only the highlights move. The base color and shading stay fixed. Attribute icons and stars follow the same light as the artwork. Their reflections depend on the [card finish](./cards/yugioh.md#relief). Prismatic names keep their base color. Individual facets sparkle at random intervals and shine brighter under the passing light.

The animation follows the browser’s refresh rate up to 120 fps. Dropped frames do not change the speed. Turning it off restores static front lighting. Await `card.ready` after changing settings. Animation frames reuse the same readiness promise.

```ts
import { resolveNameFinish } from 'yugioh-card';

card.setData({ rarity: 'pser', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
resolveNameFinish(card.data); // 'silver-prism'

card.setData({ nameFinish: 'blue-prism' }); // Switch the name to blue prism and keep the card surface unchanged
await card.ready;

card.setData({ nameFinish: '' }); // Plain ink returns while the card surface keeps reflecting light
await card.ready;

card.setData({ rarity: '' }); // Remove the prismatic finish and keep the paper highlight
await card.ready;
```

Browser PNG exports capture a single frame. Disable animation for repeatable output. Node.js always uses static front lighting. Destroying the card stops animation.

### Recommended name finishes by rarity {#rarity-pairings}

Choosing an option from **Card rarity** in the [Playground](../playground/) writes both `rarity` and the recommended `nameFinish` to the JSON editor. You can then change the name finish by hand. Clearing the rarity removes the surface effect and restores plain ink. The two fields remain independent when you edit JSON directly or call `setData()`.

#### Yu-Gi-Oh! OCG {#ocg-pairings}

These pairings follow Japanese OCG cards. Common (N) and Rare (R) are Playground shortcuts that both set `rarity` to an empty string. Silver foil approximates the reflective lettering on Collector’s Rare cards.

| Rarity | `rarity` | `nameFinish` | Name appearance |
| --- | --- | --- | --- |
| N Common | `''` | `''` | Plain ink |
| R Rare | `''` | `silver` | Silver foil |
| NPR Normal Parallel | `npr` | `''` | Plain ink |
| SR Super Rare | `sr` | `''` | Plain ink |
| UR Ultra Rare | `ur` | `gold` | Gold foil |
| UTR Ultimate Rare | `utr` | `gold` | Gold foil |
| CR Collector’s Rare | `cr` | `silver` | Silver foil |
| SER Secret Rare | `ser` | `silver-prism` | Silver prism |
| ESR Extra Secret Rare | `esr` | `silver-prism` | Silver prism |
| PSER Prismatic Secret Rare | `pser` | `silver-prism` | Silver prism |
| HR Holographic Rare | `hr` | `silver-prism` | Silver prism |
| GR Gold Rare | `gr` | `gold-prism` | Gold prism |
| GSER Gold Secret Rare | `gser` | `gold-prism` | Gold prism |

#### DUEL TERMINAL {#dt-pairings}

Selecting or switching between `dt-dot` (dots), `dt-shard` (shards) and `dt-square` (squares) in the Playground resets the name to plain ink (`nameFinish: ''`). After choosing a pattern, you can set the name finish manually using the table below.

| Base rarity | `nameFinish` | Name appearance |
| --- | --- | --- |
| DT-N, DT-SR | `''` | Plain ink |
| DT-R | `silver` | Silver foil |
| DT-UR | `gold` | Gold foil |
| DT-SER | `silver-prism` | Silver prism |

#### Rush Duel {#rush-pairings}

| Rarity | `rarity` | `nameFinish` | Name appearance |
| --- | --- | --- | --- |
| SR Super Rare | `sr` | `''` | Plain ink |
| RR Rush Rare | `rr` | `gold-prism` | Gold prism |
| PSER Prismatic Secret Rare | `pser` | `silver-prism` | Silver prism |

## Export and cleanup with Leafer {#export-and-destroy}

`card.leafer` is the Leafer instance that renders the card. It provides both `export()` and `destroy()`.

- Call `card.leafer.export()` to export the card. In Node.js, pass `'png'` and `{ screenshot: true, blob: true }` to receive a PNG `Buffer` in `data` on success. See LeaferJS for all file types and options. [Browser download example](../guide/browser.md) · [Leafer export API](https://www.leaferjs.com/ui/en/reference/UI/export.html)
- Call `card.leafer.destroy(true)` when unmounting a component or finishing a script. Pass `true` to destroy the instance synchronously. [Leafer destroy API](https://www.leaferjs.com/ui/en/reference/UI/destroy.html#destroy-engine)

## Terminology {#terminology}

The field descriptions draw on the official TCG, OCG, and Rush Duel databases. Field names and enum values are shared across locales. [English TCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=en) · [Simplified Chinese OCG](https://db.yugioh-card-cn.com/card_search.action.html) · [Japanese OCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=ja) · [Rush Duel](https://www.db.yugioh-card.com/rushdb/?request_locale=ja)
