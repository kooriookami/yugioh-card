# 1.x から 2.0 へ移行する

Yugioh Card 2.0 ではカードデータのフィールドを変更しました。コンストラクターの `data`、`setData()` の引数、保存済み JSON を併せて更新してください。このページでは 1.9.2 を基準にしています。 [yugioh-card 1.9.2](https://www.npmjs.com/package/yugioh-card/v/1.9.2)

## 移行例 {#example}

モンスターカードのデータの一部です。段番号は `1` から始まり、`cardText` の改行が段の区切りになります。

```diff
- { "description": "A demo monster.", "image": "/dragon.png", "scale": 1,
-   "firstLineCompress": true, "descriptionAlign": false }
+ { "cardText": "A demo monster.", "artwork": "/dragon.png", "renderScale": 1,
+   "compressCardTextSegments": [1], "cardTextAlign": "justify" }
```

## フィールドの対応表 {#field-mapping}

### 全カード共通 {#all}

| 1.x | 2.0 |
| --- | --- |
| `scale` | `renderScale` |
| `radius` | `roundCorners` |

### イラストを持つカード {#image}

| 1.x | 2.0 |
| --- | --- |
| `image` | `artwork` |

### 遊戯王・ラッシュデュエル・第2期 {#front}

| 1.x | 2.0 |
| --- | --- |
| `color` | `nameColor` |
| `type` | `cardLayout` |
| `icon` | `spellTrapIcon` |
| `cardType` | `monsterFrame` |
| `monsterType` | `monsterTypeLine` |
| `description` | `cardText` |
| `descriptionZoom` | `bodyTextFontSizeScale` |
| `descriptionWeight` | `bodyTextStrokeWidth` |
| `package` | `cardNumber` |
| `laser` | `cornerMark` |
| `firstLineCompress: true / false` | `compressCardTextSegments: [1] / []` |
| `descriptionAlign: true / false` | `cardTextAlign: 'center' / 'justify'` |

### 遊戯王と第2期 {#pair}

| 1.x | 2.0 |
| --- | --- |
| `align` | `nameTextAlign` |
| `copyright` | `copyrightLanguage` |
| `font` | `textStylePreset` |

`gradient`、`gradientColor1`、`gradientColor2` を削除してください。2.0 ベータ版の `applyNameGradient`、`nameGradientColor1`、`nameGradientColor2` も削除します。2色から箔の加工には直接変換できません。細かな銀色の反射には `nameFinish: 'silver-prism'`、常に通常印刷にする場合は `nameFinish: ''` を指定します。[カード名の加工](../reference/effects.md#name-finish)と[光のアニメーション](../reference/effects.md#animate-light)

### 遊戯王 {#ygo}

| 1.x | 2.0 |
| --- | --- |
| `pendulumType` | `pendulumFrame` |
| `pendulumDescription` | `pendulumEffect` |
| `atkBar` | `showBattleStats` |
| `arrowList` | `linkArrows` |
| `rare` | `rarity` |
| `twentieth: true / false` | `stamp: '20th' / ''` |

2.0 ベータ版の `show20thAnniversaryMark` は廃止されました。`true` の場合は [`stamp: '20th'`](../reference/effects.md#stamp)、`false` の場合は `stamp: ''` に置き換えてください。旧フィールドは自動変換されません。

`resourcePath` 配下の `yugioh/image/` ディレクトリで `stamp-20th.svg` を更新し、`stamp-25th.svg` と `stamp-10000.svg` を追加してください。25周年記念刻印には `stamp: '25th'`、「10000」の刻印には `stamp: '10000'` を指定します。

既存のデータの `rarity: ''` は「レアリティなし」に対応します。静止画で[ノーマルやレア](../reference/effects.md#n-r)の紙面に反射を加えるには、`rarity` に `'n'` または `'r'` を指定します。レアでカード名を銀箔にする場合は `nameFinish: 'silver'` も指定します。カード名の加工からレアリティを自動判定することはありません。

基本のレアリティは `rarity` に、[全面パラレル加工](../reference/effects.md#parallel)の柄は `parallel` に指定します。以前の加工の値は自動変換されません。`parallel` には <!-- rarity-options:parallel --> を指定できます。

ミレニアム（`parallel: 'millennium'`）を使う場合は、`resourcePath` 配下に `yugioh/image/parallel-millennium.svg` を追加してください。

以前レアリティの項目で全面パラレル加工を指定していた場合は、`rarity` を `''` にします。すでに両方の項目を使っている場合は、`parallel` だけを変更します。どちらの場合も `nameFinish` はそのままにします。`parallel` を省略するか `''` を指定すると、全面パラレル加工はかかりません。

### ラッシュデュエル {#rush}

| 1.x | 2.0 |
| --- | --- |
| `legend` | `showLegendMark` |
| `rare` | `rarity` |

有効な `rarity` を指定すると、[光のアニメーション](../reference/effects.md#animate-light)を無効にした場合や Node.js で書き出す場合もハイライトが表示されます。ラッシュデュエルで指定できるレアリティは変わりません。

### 遊戯王カードの裏面 {#back}

| 1.x | 2.0 |
| --- | --- |
| `type` | `backDesign` |
| `logo` | `gameLogo` |
| `konami` | `showKonamiLogo` |
| `register` | `showRegisteredMark` |

### フィールドセンターカード {#center}

| 1.x | 2.0 |
| --- | --- |
| `cardBack` | `renderBackSide` |

[フィールドセンターカード](../reference/cards/field-center.md)の既定値は簡体字中国語、シルバー、裏面の通常ロゴです。英語の枠には `language: 'en'` を指定します。

## 値と描画の変更 {#behavior}

`arrowList` は `linkArrows` に変更します。LINK の数値は有効な位置を重複なしで数えた値です。旧データに同じ位置が複数ある場合、LINK の数値が変わることがあります。

`cardTextAlign` には `'left'` と `'right'` も指定できます。`compressCardTextSegments: [1, 3]` を指定すると、第1段と第3段がそれぞれ1行に収まります。

第2期のデータから `rare` を削除できます。ラッシュデュエルの保存データには `password` を引き続き保持できます。

## 移行後の確認 {#checklist}

対応する SVG とフォントをまとめて配信し、静的リソースのキャッシュを更新してください。

1. 2.0 をインストールし、`resourcePath` の[静的リソース](../guide/resources.md)を対応バージョンに更新します。新版の `ygo-jp.woff2` も含めてください。
2. 保存済み JSON を変換し、[API リファレンス](../reference/)のフィールドと列挙値を確認します。元のクラスに対応する行を選んでください。例えば `type` の意味はカードの表面と裏面で異なります。
3. ブラウザと Node.js の両方で、`setData()` のたびに `card.ready` を取得して待ってから書き出します。一括書き出しは [Node.js のサンプル](../guide/node.md)で確認できます。
4. 代表的なカードを書き出し直します。特に日本語のルビ、長いカードテキスト、リンクモンスターで、改行とサイズを確認してください。
