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

## レアリティ、パラレル加工、カード名の加工と光のアニメーション {#name-finish}

遊戯王、第2期、ラッシュデュエルで `NameFinishData` を共用します。サンプルのカード名は通常印刷です。[Playground](../playground/) で[レアリティ別のおすすめの組み合わせ](#rarity-pairings)を試し、アニメーションを有効にすると反射の動きを確認できます。

| `nameFinish` | カード名の見え方 |
| --- | --- |
| `''` | 通常印刷。`nameColor` または枠の既定色を使用 |
| `silver` | 銀箔 |
| `gold` | 金箔 |
| `blue` | 青箔 |
| `red` | 赤箔 |
| `silver-prism` | 銀色プリズム |
| `gold-prism` | 金色プリズム |
| `blue-prism` | 青色プリズム |
| `red-prism` | 赤色プリズム |

`nameFinish` とカードのレアリティ `rarity` は個別に設定できます。箔加工を選ぶと親文字に箔の色と濃い縁取りが付きます。ルビの色、字間、横方向の圧縮率は変わりません。加工を解除すると `nameColor` に戻ります。両方が空の場合、遊戯王と第2期は枠に応じて黒か白、ラッシュデュエルは黒になります。

`NameFinish` 型には上の表の値を指定できます。`resolveNameFinish(data)` は適用する加工を返します。未指定または無効な場合は空文字列を返します。

遊戯王とラッシュデュエルでは、`rarity` で基本のレアリティを指定します。レアリティによる加工の反射強度には一律 85% の係数がかかります。遊戯王の[プリシク](./cards/yugioh.md#secret)では銀色の外枠が細かく光ります。ゴールドとゴールドシークレットは枠の下地が同じ金色です。ホログラフィックやレリーフは平面のイラストの明暗から奥行きを表現します。第2期ではカード名の加工を選べますが、`rarity` は指定できません。

現行の遊戯王 OCG では、`parallel` で [PR または DT のフィルム](./cards/yugioh.md#parallel)をカード全面に重ねられます。`setData({ rarity: '' })` を呼び出すと基本のレアリティが解除され、明示的に指定したフィルムとカード名の加工は残ります。`setData({ parallel: '' })` でフィルムだけを解除できます。

`animateLight` の既定値は `false` です。ブラウザで有効にすると、カード表面を光が 5 秒周期で右下に向かって流れます。レアリティにかかわらず、未加工の紙面には白い光の帯が現れ、中央の不透明度は最大 28% になります。フィルムや金属枠、レリーフなど、すでに反射する部分には紙面の光を重ねません。箔加工のカード名と偽造防止マークは紙面の光より手前に描画します。

フィルム自体の白いハイライトは虹色の反射と別に計算します。白いハイライトは紙面の光の帯の中央に合わせてあり、静止時もアニメーション中も表示されます。

銀箔・金箔・青箔・赤箔のカード名は静止時の地色と陰影を保ち、ハイライトだけが移動します。属性アイコンや星もイラストと同じ光に反応し、[表面加工](./cards/yugioh.md#relief)に応じて異なる模様が浮かびます。カード名にプリズム加工を選ぶと、地色を保ったまま細かな反射面がランダムにきらめき、光が当たると輝きが増します。

ブラウザの描画に合わせて最大 120 fps で更新し、フレームが抜けても速度は変わりません。無効にすると静止状態に戻ります。設定を変更したら `card.ready` を待ちます。アニメーションの各フレームは同じ Promise を使います。

```ts
import { resolveNameFinish } from 'yugioh-card';

card.setData({ rarity: 'pser', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
resolveNameFinish(card.data); // 'silver-prism'

card.setData({ nameFinish: 'blue-prism' }); // カード名だけを青色プリズムに変更します
await card.ready;

card.setData({ nameFinish: '' }); // カード名は通常印刷に戻り、カード表面の光は動き続けます
await card.ready;

card.setData({ rarity: '' }); // プリシクの加工を外し、紙面の光だけを残します
await card.ready;
```

ブラウザで PNG に書き出すと 1 フレームが保存されます。結果を固定するにはアニメーションを無効にします。Node.js では常に正面から光が当たる静止画を描画します。カードの破棄時にアニメーションも停止します。

### レアリティ別のおすすめの組み合わせ {#rarity-pairings}

[Playground](../playground/) でレアリティを選ぶと、`rarity` とおすすめの `nameFinish` が同時に JSON に反映されます。その後、カード名の加工だけを変更できます。レアリティの選択を解除すると、カード名は通常印刷に戻ります。OCG カードでは、レアリティを選択または解除すると、全面パラレル加工も解除されます（`parallel: ''`）。光のアニメーションの設定は変わりません。JSON を直接編集する場合と `setData()` を呼び出す場合は、各項目を個別に設定できます。

#### 遊戯王 OCG {#ocg-pairings}

日本版のカードを参考に、Playground と同じくレアリティの低い順に並べています。ノーマルとレアはどちらも `rarity` が空文字列で、レアには銀箔のカード名を使います。コレクターズのカード名にも、実物の光沢に近い銀箔を使います。

| レアリティ | `rarity` | `nameFinish` | `stamp` |
| --- | --- | --- | --- |
<!-- rarity-rows:yugioh -->

表の最後の 3 種類は Playground のショートカットです。選択すると `rarity` が `'pser'` になり、表のとおりにカード名の加工と[刻印](./cards/yugioh.md#stamp)が設定されます。JSON を編集すると、`rarity`、`nameFinish`、`stamp` の 3 項目が表の組み合わせと一致した場合にのみ、対応するショートカットが選択されます。

ショートカットが選択された状態で通常のレアリティに切り替えると、刻印が解除されます。「20thシークレットレア」を選んでからカード名を「青色プリズム」に変更すると、メニューの表示は「プリシク · PSER」に変わります。この状態で別の通常のレアリティを選んでも、20周年記念の刻印は残ります。

#### PR・デュエルターミナル（DT）の組み合わせ {#dt-pairings}

Playground では、先にレアリティを選んでから「全面パラレル加工」で PR または DT を選びます。例えば「ノーマル · N」の後に「パラレル · PR」を選ぶと、ノーマルパラレル（NPR）になります。`parallel` だけを変更・解除しても、レアリティ、カード名の加工、刻印は変わりません。下表の DT の例では、3種類の柄を自由に入れ替えられます。

| 組み合わせの例 | `rarity` | `parallel` | `nameFinish` |
| --- | --- | --- | --- |
<!-- rarity-rows:parallel -->

#### ラッシュデュエル {#rush-pairings}

| レアリティ | `rarity` | `nameFinish` |
| --- | --- | --- |
<!-- rarity-rows:rush-duel -->

## Leafer での書き出しと破棄 {#export-and-destroy}

`card.leafer` はカードを描画する Leafer インスタンスです。`export()` と `destroy()` はこのインスタンスから呼び出します。

- カードの書き出しには `card.leafer.export()` を使います。Node.js では `'png'` と `{ screenshot: true, blob: true }` を指定すると、成功時に `data` に PNG の `Buffer` が入ります。ファイル形式とオプションの詳細は LeaferJS の公式ドキュメントを参照してください。 [ブラウザでのダウンロード例](../guide/browser.md) · [Leafer の export API（英語）](https://www.leaferjs.com/ui/en/reference/UI/export.html)
- コンポーネントのアンマウント時やスクリプトの終了時に `card.leafer.destroy(true)` を呼び出します。`true` を指定すると同期的に破棄します。 [Leafer の destroy API（英語）](https://www.leaferjs.com/ui/en/reference/UI/destroy.html#destroy-engine)

## 用語の参照先 {#terminology}

カードの用語は OCG、TCG、ラッシュデュエルの公式カードデータベースを参照しています。フィールド名と列挙値は各言語で共通です。 [日本語 OCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=ja) · [英語 TCG](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=en) · [簡体字 OCG](https://db.yugioh-card-cn.com/card_search.action.html) · [ラッシュデュエル](https://www.db.yugioh-card.com/rushdb/?request_locale=ja)
