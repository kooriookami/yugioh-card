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
| `nameFinish` | `enum` | `''` | [カード名の加工](../effects.md#name-finish)。`''`、`silver`、`gold`、`blue`、`red`、`silver-prism`、`gold-prism`、`blue-prism`、`red-prism` |
| `animateLight` | `boolean` | `false` | [光のアニメーション](../effects.md#animate-light)はブラウザのみで再生。5 秒周期 |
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
| `cardText` | `string` | `''` | カードテキスト。`\n` で段を区切る。英語の融合・シンクロ・エクシーズ・リンクモンスターでは、最初の段に素材の条件だけを記載できる |
| `compressCardTextSegments` | `number[]` | `[]` | 指定した段を各1行に収める。段番号は `1` から |
| `cardTextAlign` | `enum` | `'justify'` | `left` 左揃え、`center` 中央揃え、`right` 右揃え、`justify` 両端揃え |
| `bodyTextFontSizeScale` | `number` | `1` | カードテキスト、ペンデュラム効果とそれぞれのルビの文字サイズ倍率。英語の標準スタイルでは、`1` より大きい値を指定すると本文の文字サイズは自動で小さくならない |
| `bodyTextStrokeWidth` | `number` | `0` | カードテキスト、ペンデュラム効果、種族・種類行、およびそれぞれのルビの縁取り幅 |
| `cardNumber` | `string` | `''` | 収録番号 |
| `password` | `string` | `''` | カードのパスワード。先頭のゼロを保つ文字列 |
| `copyrightLanguage` | `enum` | `''` | `''` 著作権表記を非表示、`sc` 簡体字中国語、`jp` 日本語、`en` 英語 |
| `cornerMark` | `enum` | `''` | `''` マークなし、`laser1` ホログラム柄1、`laser2` ホログラム柄2、`laser3` ホログラム柄3、`laser4` 単色マーク |
| `rarity` | `enum` | `''` | [レアリティ](../effects.md#rarity)。<!-- rarity-options:yugioh --> |
| `parallel` | `Parallel` | パラレルなし | [全面パラレル加工](../effects.md#parallel)。<!-- rarity-options:parallel --> |
| `stamp` | `Stamp` | `''` | [刻印](../effects.md#stamp)。<!-- rarity-options:stamp --> |
| `roundCorners` | `boolean` | `true` | 角を丸める |
| `renderScale` | `number` | `1` | カードの基準サイズに対する倍率 |

### 日本語のルビ {#jp-ruby}

`name`、`cardText`、`pendulumEffect` では、`[文字(読み)]` の形式でルビを振れます。`[竜(りゅう)]` のように1文字ずつ指定することも、`[異解△(イカイ)]` のように複数の文字にまとめて指定することもできます。

### リンクマーカーと LINK の数値 {#link-arrows}

`1` から `8` は順に上、右上、右、右下、下、左下、左、左上です。有効な方向を重複なしで数えた値が LINK です。`[1, 4, 6, 6]` は `LINK-3` と表示されます。
