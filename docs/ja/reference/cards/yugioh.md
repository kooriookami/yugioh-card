# 遊戯王

<script setup>
import CardExample from '../../../.vitepress/components/CardExample.vue';
</script>

`yugioh-card` から `YugiohCard` をインポートします。フィールドはコンストラクターの `data` または `setData()` に指定します。

<CardExample type="yugioh" />

## サンプルデータ {#example}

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

## パラメーター {#parameters}

| フィールド | 型 | 既定値 | 用途と選択肢 |
| --- | --- | --- | --- |
| `language` | `enum` | `'sc'` | `sc` 簡体字中国語、`tc` 繁体字中国語、`jp` 日本語、`kr` 韓国語、`en` 英語、`astral` アストラル文字 |
| `textStylePreset` | `enum` | `''` | フォントと文字組みのプリセット。`''` 言語の既定値、`custom1` カスタム1、`custom2` カスタム2 |
| `name` | `string` | `''` | カード名 |
| `nameColor` | `string` | `''` | 通常印刷の色。空文字列で枠に応じた既定色を使用 |
| `nameFinish` | `enum` | `''` | [カード名の加工](../index.md#name-finish)。`''`、`silver`、`gold`、`blue`、`red`、`silver-prism`、`gold-prism`、`blue-prism`、`red-prism` |
| `animateLight` | `boolean` | `false` | ブラウザで[紙面・表面加工・刻印・カード名の反射](../index.md#name-finish)を 5 秒周期、最大 120 fps で動かす |
| `nameTextAlign` | `enum` | `'left'` | `left` 左揃え、`center` 中央揃え、`right` 右揃え |
| `cardLayout` | `enum` | `'monster'` | `monster` モンスター、`spell` 魔法、`trap` 罠、`pendulum` ペンデュラム |
| `attribute` | `enum` | `'dark'` | モンスターの属性は `dark` 闇、`light` 光、`earth` 地、`water` 水、`fire` 炎、`wind` 風、`divine` 神、`''` 属性を非表示 |
| `spellTrapIcon` | `enum` | `''` | `''` アイコンなし、`equip` 装備、`field` フィールド、`quick-play` 速攻、`ritual` 儀式、`continuous` 永続、`counter` カウンター |
| `artwork` | `string` | `''` | イラストの URL または絶対パス |
| `monsterFrame` | `enum` | `'normal'` | モンスターのフレームは `normal` 通常、`effect` 効果、`ritual` 儀式、`fusion` 融合、`synchro` シンクロ、`xyz` エクシーズ、`link` リンク、`token` トークン |
| `pendulumFrame` | `enum` | `'normal-pendulum'` | ペンデュラムのフレームは `normal-pendulum` 通常ペンデュラム、`effect-pendulum` 効果ペンデュラム、`ritual-pendulum` 儀式ペンデュラム、`fusion-pendulum` 融合ペンデュラム、`synchro-pendulum` シンクロペンデュラム、`xyz-pendulum` エクシーズペンデュラム |
| `level` | `number` | `0` | モンスターのレベル |
| `rank` | `number` | `0` | エクシーズモンスターのランク |
| `pendulumScale` | `number` | `0` | 左右共通のペンデュラムスケール |
| `pendulumEffect` | `string` | `''` | ペンデュラム効果のテキスト |
| `monsterTypeLine` | `string` | `''` | モンスターの種族・種類の行 |
| `showBattleStats` | `boolean` | `true` | ATK / DEF または ATK / LINK 欄の罫線、ラベル、数値を表示 |
| `atk` | `number` | `0` | 攻撃力。`-1` は `?`、`-2` は `∞` を表示 |
| `def` | `number` | `0` | 守備力。`-1` は `?`、`-2` は `∞` を表示 |
| `linkArrows` | `number[]` | `[]` | [リンクマーカーの位置](#link-arrows) |
| `cardText` | `string` | `''` | カードテキスト。`\n` で段を区切る |
| `compressCardTextSegments` | `number[]` | `[]` | 指定した段を各1行に収める。段番号は `1` から |
| `cardTextAlign` | `enum` | `'justify'` | `left` 左揃え、`center` 中央揃え、`right` 右揃え、`justify` 両端揃え |
| `bodyTextFontSizeScale` | `number` | `1` | カードテキスト、ペンデュラム効果、およびそれぞれのルビの文字サイズ倍率 |
| `bodyTextStrokeWidth` | `number` | `0` | カードテキスト、ペンデュラム効果、種族・種類行、およびそれぞれのルビの縁取り幅 |
| `cardNumber` | `string` | `''` | 収録番号 |
| `password` | `string` | `''` | カードのパスワード。先頭のゼロを保つ文字列 |
| `copyrightLanguage` | `enum` | `''` | `''` 著作権表記を非表示、`sc` 簡体字中国語、`jp` 日本語、`en` 英語 |
| `cornerMark` | `enum` | `''` | `''` マークなし、`laser1` ホログラム柄1、`laser2` ホログラム柄2、`laser3` ホログラム柄3、`laser4` 単色マーク |
| `rarity` | `enum` | `''` | `''` 標準の仕上げ、<!-- rarity-options:yugioh --> |
| `parallel` | `Parallel` | パラレルなし | [全面パラレル加工](#parallel)。<!-- rarity-options:parallel --> |
| `stamp` | `Stamp` | `''` | [刻印](#stamp)。<!-- rarity-options:stamp --> |
| `roundCorners` | `boolean` | `true` | 角を丸める |
| `renderScale` | `number` | `1` | カードの基準サイズに対する倍率 |

### スーパー・ウルトラ・ゴールド {#sr-ur}

`sr` の虹色のフィルムがかかるのは、イラストの見えている部分、属性、レベル・ランクの星、魔法・罠のアイコン、ペンデュラムスケールのひし形、点灯中のリンクマーカーだけです。カード名欄、背景、効果テキスト、スケールの数字には虹色のフィルムがかかりません。`animateLight` を有効にすると、紙面がほのかに光ります。

`ur` のカード表面は `sr` と同じです。`gr` は同じ加工に滑らかな金枠を加えます。`setData()` で `rarity` だけを更新すると、カード名の加工は変わりません。Playground でレアリティを選ぶと、[おすすめのカード名の加工](../index.md#rarity-pairings)が自動的に適用されます。

### アルティメットとコレクターズ {#relief}

`utr` は日本版第13期のアルティメット加工を再現します。カード枠には粒状の凹凸があり、外縁とイラスト枠には光沢があります。イラストの被写体には光沢を、背景には細い曲線状の溝を加えます。属性アイコンとレベル・ランクの星には同心円状の溝があり、光の位置に合わせてハイライトが回転します。

`cr` は日本版 LIMIT OVER COLLECTION のコレクターズ加工を再現します。色の付いたカード枠とアイコンにはガラス片状のパラレル加工がかかります。外縁にはさらに細かい破片が並び、各面に平行な細い溝が入ります。イラスト背景の溝は破片ごとに向きが変わります。

どちらもイラストから被写体の輪郭を自動で推定するため、仕上がりは画像によって異なります。魔法・罠のアイコンは輪郭に沿って光り、隣の文字とルビは元の色を保ちます。カード名の加工は `nameFinish` で個別に設定します。

### 全面パラレル加工 {#parallel}

`parallel` でどのレアリティにもフィルムを1枚重ねられます。クロス（`cross`）は実物のパラレル（PR）加工に相当します。ノーマルに重ねるとノーマルパラレル（NPR）になり、ウルトラに重ねるとイラストやアイコンの虹色の反射が残ります。ドット（`dot`）、破片（`shard`）、スクエア（`square`）は、デュエルターミナル（DT）の千鳥状のドット、不規則な破片、中空の正方形を再現します。

ミレニアム（`millennium`）では、カード全面に古代エジプトの象形文字が縦に並びます。文字と縦の区切り線は白い光の帯の中心で最も明るく輝きます。帯の両側では反射の色が異なり、光の動きに合わせて細かな粒がきらめきます。ミレニアムを選んだときだけ、`resourcePath` 配下の `yugioh/image/parallel-millennium.svg` を読み込みます。

通常印刷のカード名、魔法・罠の表記、効果テキストにもフィルムがかかります。箔加工のカード名と右下の偽造防止マークはフィルムの上に描画します。アニメーション中はフィルムと元のレアリティの加工が同じ光に合わせて変化し、紙面の反射は加わりません。

プリシク（`pser`）は金属調の枠を使い、テキスト欄には十字模様が入りません。シークレットにクロスを重ねると（`ser` + `cross`）、元の枠のままテキスト欄まで模様が入ります。プリシクにもクロスを重ねられます（`pser` + `cross`）。クロスを外してもプリシクの加工は残ります。

```ts
import { resolveParallel } from 'yugioh-card';

card.setData({ rarity: 'ur', nameFinish: 'gold', parallel: 'cross' });
await card.ready;
resolveParallel(card.data); // 'cross'

card.setData({ parallel: 'millennium' }); // ウルトラと金箔のカード名を保ち、柄をミレニアムに変更
await card.ready;

card.setData({ parallel: '' }); // 全面のフィルムだけを解除
await card.ready;
```

`resolveParallel(data)` は現在の全面パラレル加工の柄を返します。`parallel` が空文字列、未指定、または無効な値の場合は `''` を返します。

### シークレット各種とホログラフィック {#secret}

`ser`・`pser`・`gser` はそれぞれ独立したレアリティです。`cross` と共通の十字模様を使い、横に走る光の帯の中に細い縦線が現れます。以下は全面パラレル加工を追加していない場合の説明です。

`ser`・`pser`・`gser` は、イラストの見えている部分とアイコンに `sr` の55%の強さで虹色の反射を加え、その上に十字模様を重ねます。どちらの層も同じ光に合わせて変化します。`ser` はこの範囲だけを加工し、元の枠を保ちます。

`pser` と `gser` の十字模様は背景と金属枠にも広がります。効果テキスト、攻守の数値、ペンデュラムスケールの数字にはフィルムをかけません。`gser` は細かな縦線が光る金枠です。`pser` の外枠とイラスト枠は銀色で、テキスト枠には `gser` と同じ金枠を使います。`pser` のペンデュラムカードではすべての枠が銀色になります。

`esr` は背景からイラスト全体にかけて左下から右上へ細い斜線が走り、光の位置に合わせて帯状に輝きます。外枠とイラスト枠は銀色です。`pser` と同じく、テキスト欄、攻守の数値、ペンデュラム効果欄、ペンデュラムスケールの数字にはフィルムをかけません。赤と青のひし形は光ります。ペンデュラムカード以外のテキスト枠には斜線を重ねず、元の色を保ちます。

`hr` の外枠とイラスト枠には `pser` と共通の銀色の下地を使い、ホログラムの分光を重ねます。

光の動きは `animateLight`、カード名の加工は `nameFinish` で個別に指定します。

```js
card.setData({ rarity: 'esr', nameFinish: 'silver-prism', animateLight: true });
await card.ready;
```

### 刻印 {#stamp}

`stamp` でテキスト欄の背景に入れる刻印を選びます。「10000」の刻印には文字列 `'10000'` を指定してください。Playground で刻印を切り替えたり解除したりしても、`rarity`、全面パラレル加工、カード名の加工、光のアニメーションの設定は変わりません。レアリティのメニューには、現在の組み合わせに一致する[ショートカット](../index.md#ocg-pairings)があれば、その名前が表示されます。

どの刻印も同じ半透明のライトグレーで、紙の色や質感が透けて見えます。ブラウザで `animateLight` を有効にすると、カードに当たる光に合わせて刻印に柔らかな白い光が走ります。くり抜いた部分は透明なままです。アニメーションを無効にした場合と Node.js で描画する場合は、刻印の地色と輪郭だけが表示されます。

```js
card.setData({ rarity: 'pser', nameFinish: 'red-prism', stamp: '20th', animateLight: true });
await card.ready;

card.setData({ stamp: '10000' }); // 刻印だけを変更
await card.ready;

card.setData({ stamp: '' }); // PSER と赤色プリズムのカード名を残し、刻印だけを解除
await card.ready;
```

### 日本語の効果テキスト {#jp-effect-text}

日本語の標準スタイルで両端揃えにした複数行の `cardText` は、行ごとに字間を調整し、残りの高さに合わせて横方向の縮小率を選びます。最終行に数文字だけ残る場合は、可能な範囲で字間を詰めて自動的に行数を減らします。明示的な改行は維持されます。

段落を指定して圧縮する場合、本文の縁取りを有効にした場合、または両端揃え以外の場合は、通常の組版処理を使用します。カード名、種族欄、ペンデュラム効果欄には影響しません。

### 日本語のカード名と本文のルビ {#jp-ruby}

日本語の標準スタイルでは、`name` と `cardText` でルビの字間を個別に調整します。親文字が一字なら `[竜(りゅう)]`、複数の文字にまとめてルビを振る場合は `[異解△(イカイ)]` と入力します。カード名全体に一組のルビを振っても、名前は一行に収まります。

カード名は親文字の配置を先に決めてから、ルビの位置と横幅を調整します。短いルビは複数の親文字の上に分散させます。英字の略称は `[C(カオス)][i(イマジナリー)][No.(ナンバーズ)]1000` のように分けて入力できます。長いルビは後ろの数字を含めず、略称全体の幅に合わせて配置します。

本文とペンデュラム効果のルビは、できるだけ親文字の中央にそろえます。`て[X(エクシーズ)][召(しょう)][喚(かん)]` のような組み合わせでは、X の左右の字間を個別に調整します。隣り合うルビが重なりそうな場合は、それぞれ必要な分だけ左右にずらします。

行頭と行末では、それぞれルビの 0.75 字分まではみ出すことがあります。特に長いルビは左右の空きを使いながら横幅を縮め、隣の短いルビがずれにくくなるようにします。本文に縁取りを付けた場合は通常のルビ処理を使います。

### リンクマーカーと LINK の数値 {#link-arrows}

`1` から `8` は順に上、右上、右、右下、下、左下、左、左上です。有効な方向を重複なしで数えた値が LINK です。`[1, 4, 6, 6]` は `LINK-3` と表示されます。
