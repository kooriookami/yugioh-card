# 共通 API

以下のクラスを `yugioh-card` からインポートします。各クラスは `CardOptions<TData>` を受け取り、カードのフィールドは `data` で指定します。

| カード | クラス |
| --- | --- |
| [遊戯王](./cards/yugioh.md) | `YugiohCard` |
| [ラッシュデュエル](./cards/rush-duel.md) | `RushDuelCard` |
| [遊戯王カードの裏面](./cards/yugioh-back.md) | `YugiohBackCard` |
| [フィールドセンターカード](./cards/field-center.md) | `FieldCenterCard` |
| [遊戯王 第2期](./cards/yugioh-series-2.md) | `YugiohSeries2Card` |

## コンストラクターオプション {#card-options}

| オプション | 型 | 用途 |
| --- | --- | --- |
| `view` | `ILeaferInputData['view']` | ブラウザで Canvas を配置する DOM 要素。Node.js では省略できます。 |
| `data` | `Partial<TData>` | カードの既定値を上書きするフィールド。 |
| `resourcePath` | `string` | フレーム、アイコン、フォントを含む[リソースのルート](../guide/resources.md)。 |
| `skia` | `SkiaCanvas` | Node.js では `skia-canvas` からインポートしたオブジェクトを指定します。 |
| `readyTimeout` | `number` | 各描画サイクルのタイムアウト。単位はミリ秒で、既定値は `30000` です。 |

## 更新と描画完了の待機 {#updates-and-ready}

`card.setData(patch)` は、指定したフィールドを現在のデータに反映します。`undefined` のフィールドはスキップされます。文字やイラストを削除するには `''` を指定します。ブラウザではフォントの読み込み中に代替フォントでプレビューできます。

`await card.ready` は、現在のカードに必要なフォントと画像、最終レイアウト、描画の完了を待ちます。`setData()` のたびに取得し直してください。必須リソースのエラーまたはタイムアウトで Promise が拒否されます。エラー処理後は、データを再度更新してリトライできます。

## レアリティ、カード名の加工と光のアニメーション {#name-finish}

遊戯王、第2期、ラッシュデュエルで `NameFinishData` を共用します。サンプルのカード名は通常印刷です。[Playground](../playground/) で箔加工を選び、アニメーションを有効にすると反射の動きを確認できます。

| `nameFinish` | カード名の見え方 |
| --- | --- |
| `''` | 通常印刷。`nameColor` または枠の既定色を使用 |
| `silver` | 銀箔（R・HR） |
| `gold` | 金箔（UR・UTR） |
| `silver-prism` | 銀色のシークレット加工（SER・PSER） |
| `gold-prism` | 25周年のような金色のシークレット加工 |
| `red-prism` | 20周年のような赤色のシークレット加工 |

`nameFinish` とカードのレアリティ `rarity` は個別に設定できます。箔加工を選ぶと親文字に箔の色と濃い縁取りが付きます。ルビの色、字間、横方向の圧縮率は変わりません。加工を解除すると `nameColor` に戻ります。両方が空の場合、遊戯王と第2期は枠に応じて黒か白、ラッシュデュエルは黒になります。

`NameFinish` 型には表の 6 つの値が含まれます。`resolveNameFinish(data)` は適用する加工を返します。未指定または無効な場合は空文字列を返します。

遊戯王とラッシュデュエルでは、カード表面の `rarity` を個別に指定できます。たとえば `pser` と `nameFinish: ''` を組み合わせると、カード名は通常印刷のまま、カード表面にプリズマティック加工がかかります。`rarity` を空にすると表面の加工だけが消えます。反射の強さは 85% 固定です。プリズマティックシークレットレアでは銀色の外枠が細かく光ります。遊戯王の[表面加工](./cards/yugioh.md#parallel)では、ノーマルパラレル、シークレットレア、プリズマティックシークレットレア、ゴールドシークレットレアが共通の十字模様を使います。ゴールドレアとゴールドシークレットレアは枠の下地が同じ金色です。ホログラムやレリーフは平面のイラストの明暗から奥行きを表現します。第2期はカード名の加工のみに対応します。

実験機能 `animateLight` の既定値は `false` です。ブラウザで有効にすると、カード表面と通常の銀箔・金箔のカード名を同じ光が 5 秒周期で右下に向かって流れます。銀箔・金箔のカード名は静止時の地色と陰影を保ち、ハイライトだけが移動します。属性アイコンや星に個別の反射があるレアリティでは、光が通過するときにその部分が輝きます。銀・金・赤のシークレット加工のカード名では、地色を保ったまま細かな反射面がランダムにきらめき、光が当たると輝きが増します。片方だけを設定した場合は、その部分だけが光ります。ブラウザの描画に合わせて最大 120 fps で更新し、フレームが抜けても速度は変わりません。無効にすると静止状態に戻ります。設定を変更したら `card.ready` を待ちます。アニメーションの各フレームは同じ Promise を使います。

```ts
import { resolveNameFinish } from 'yugioh-card';

card.setData({ rarity: 'pser', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
resolveNameFinish(card.data); // 'silver-prism'

card.setData({ nameFinish: '' }); // カード名は通常印刷に戻り、カード表面の光は動き続けます
await card.ready;
```

ブラウザで PNG に書き出すと 1 フレームが保存されます。結果を固定するにはアニメーションを無効にします。Node.js では常に正面から光が当たる静止画を描画します。カードの破棄時にアニメーションも停止します。

## Leafer での書き出しと破棄 {#export-and-destroy}

`card.leafer` はカードを描画する Leafer インスタンスです。`export()` と `destroy()` はこのインスタンスから呼び出します。

- カードの書き出しには `card.leafer.export()` を使います。Node.js では `'png'` と `{ screenshot: true, blob: true }` を指定すると、成功時に `data` に PNG の `Buffer` が入ります。ファイル形式とオプションの詳細は LeaferJS の公式ドキュメントを参照してください。 [ブラウザでのダウンロード例](../guide/browser.md) · [Leafer の export API（英語）](https://www.leaferjs.com/ui/en/reference/UI/export.html)
- コンポーネントのアンマウント時やスクリプトの終了時に `card.leafer.destroy(true)` を呼び出します。`true` を指定すると同期的に破棄します。 [Leafer の destroy API（英語）](https://www.leaferjs.com/ui/en/reference/UI/destroy.html#destroy-engine)

## 用語の参照先 {#terminology}

カードの用語は OCG、TCG、ラッシュデュエルの公式カードデータベースを参照しています。フィールド名と列挙値は各言語で共通です。 [日本語 OCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=ja) · [英語 TCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=en) · [簡体字 OCG](https://db.yugioh-card-cn.com/card_search.action.html) · [ラッシュデュエル](https://www.db.yugioh-card.com/rushdb/?request_locale=ja)
