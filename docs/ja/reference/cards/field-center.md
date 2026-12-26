# フィールドセンターカード

<script setup>
import CardExample from '../../../.vitepress/components/CardExample.vue';
</script>

`yugioh-card` から `FieldCenterCard` をインポートします。フィールドはコンストラクターの `data` または `setData()` に指定します。

<CardExample type="field-center" />

## サンプルデータ {#example}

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

## パラメーター {#parameters}

| フィールド | 型 | 既定値 | 用途と選択肢 |
| --- | --- | --- | --- |
| `language` | `enum` | `'sc'` | 枠の言語。簡体字中国語（`sc`）、繁体字中国語（`tc`）、日本語（`jp`）、英語（`en`） |
| `background` | `FieldCenterBackground` | `'silver'` | 表裏に共通の外周の背景 |
| `centerBackground` | `enum` | `'egypt-orange'` | 裏面の魔法陣の下に置くカラー背景。`silver` は指定不可 |
| `backLogo` | `enum` | `'normal'` | 裏面のロゴ。通常版は `normal`、20 周年版は `20th` |
| `artwork` | `string` | `''` | イラストの URL または絶対パス |
| `roundCorners` | `boolean` | `true` | 角を丸める |
| `renderBackSide` | `boolean` | `false` | 裏面を表示。イラストは表面に使用 |
| `renderScale` | `number` | `1` | カードの基準サイズに対する倍率 |

サンプルの `/artwork.png` を使用するイラストの URL に置き換えてください。

## 背景の指定 {#backgrounds}

`yugioh-card` の `fieldCenterBackgrounds` から 18 種類の名前を取得できます。表面では枠の形に合わせてイラストを切り抜きます。裏面では外周と中央の背景、魔法陣、ロゴと縁のみを読み込みます。表面に戻すと元のイラストと言語が適用されます。

- **シルバー**　`silver`
- **古代エジプト柄**　`egypt-blue`, `egypt-purple`, `egypt-pink`, `egypt-red`, `egypt-yellow`, `egypt-orange`, `egypt-black`
- **ストライプ**　`line-purple`, `line-lime`, `line-emerald`, `line-lake-blue`, `line-royal-blue`, `line-yellow`, `line-red`, `line-fuchsia`, `line-watermelon`, `line-black`
