# 场地中心卡

<script setup>
import CardExample from '../../.vitepress/components/CardExample.vue';
</script>

从 `yugioh-card` 导入 `FieldCenterCard`。各字段可通过构造选项的 `data` 或 `setData()` 提供。

<CardExample type="field-center" />

## 示例数据 {#example}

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

## 参数 {#parameters}

| 字段 | 类型 | 默认值 | 说明与可选值 |
| --- | --- | --- | --- |
| `language` | `enum` | `'sc'` | 金框文字，可选 `sc` 简中、`tc` 繁中、`jp` 日文、`en` 英文 |
| `background` | `FieldCenterBackground` | `'silver'` | 正反面的外圈底纹 |
| `centerBackground` | `enum` | `'egypt-orange'` | 背面魔法阵下的彩色底纹，不含 `silver` |
| `backLogo` | `enum` | `'normal'` | 背面标志，可选 `normal` 普通版或 `20th` 20 周年版 |
| `artwork` | `string` | `''` | 卡图 URL 或本地绝对路径 |
| `roundCorners` | `boolean` | `true` | 使用圆角 |
| `renderBackSide` | `boolean` | `false` | 切换到背面，卡图用于正面 |
| `renderScale` | `number` | `1` | 卡片原始尺寸的倍率 |

将示例中的 `/artwork.png` 换成你的卡图地址。

## 底纹选项 {#backgrounds}

从 `yugioh-card` 导入 `fieldCenterBackgrounds` 可获得全部 18 个名称。正面按金框轮廓裁切 `artwork`。背面只加载所选外圈、中心底纹、魔法阵、标志和边框，切回正面沿用原来的卡图和语言。

- **银灰拉丝**　`silver`
- **古埃及纹**　`egypt-blue`, `egypt-purple`, `egypt-pink`, `egypt-red`, `egypt-yellow`, `egypt-orange`, `egypt-black`
- **线条纹**　`line-purple`, `line-lime`, `line-emerald`, `line-lake-blue`, `line-royal-blue`, `line-yellow`, `line-red`, `line-fuchsia`, `line-watermelon`, `line-black`
