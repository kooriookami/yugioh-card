# 行高、横向压缩与小字回退

[设计索引](README.md) · [CompressText 主流程](compress-text-refactor.md) · [高度测试](../packages/src/compress-text/__tests__/height.test.js)

**只有减少行数，压窄文字才能降低正文高度。** 如果容器连一行都放不下，或者前面的段落已经占满容器，继续收窄末段也腾不出高度。通用排版先算高度下界，再做有限次试排。现代日文效果正文若成功采用[整段排版](jp-font-sidebearings.md)，会直接提交该方案，跳过通用的 `compressRuby()`。

## 一套行框贯穿测量和输出

[CompressText](../packages/src/compress-text/compress-text.ts) 的 `getCurrentFontSize()` 在正常字号和小字号中选一档。`getLineHeight()`、`addLine()`、`getLayoutHeight()` 和 `createBounds()` 共用同一组局部坐标。

```text
H = 当前字号 × lineHeight × fontSizeScale
currentY = currentLine × H                 // 行号从 0 开始
局部高度 = 有排版项时 currentY + H，否则为 0
bounds.height = 局部高度 × Group.scaleY
```

`height` 约束局部布局，`bounds.height` 输出应用组缩放后的逻辑高度。注音、描边、阴影可能越出行框。画布上的墨迹高度、文本框的 `top` 和正文行框高度各有不同用途。`bodyTextFontSizeScale` 在卡片层映射为 `fontSizeScale`，不要再乘一次组倍率。

| 输入 | 字号 20、`lineHeight = 1.05`、无自动折行时 | 原因 |
| --- | --- | --- |
| `ABC\nDEF` | 42 | 控制项让游标换行，自身不再贡献一行 |
| `ABC\n\nDEF` | 63 | 中间空行保留 |
| `\nABC` | 42 | 开头空行保留 |
| `ABC\n\n` | 21 | 解析时清理末尾换行 |
| 空字符串 | 0 | 没有排版项 |

显式换行不占行宽，不能推偏居中或右对齐的文字。换行的归一化和空白处理见[断行规则](text-breaking.md)。

## 两种不同的横向压缩

| | 指定段压成一行 | 高度不足时自动压缩 |
| --- | --- | --- |
| 入口 | `updateSegmentScales()` → `calculateSegmentScaleX()` | `findScaleXForHeight()` → `measureLayoutHeight()` |
| 范围 | `compressCardTextSegments` 指定的显式段，映射为 `compressSegments` | 只改变最后一个显式段的可压缩正文 |
| 精度 | 按 0.001 的步长寻找可用倍率，最大为 1 | 每档字号最多 32 次，试到可行解且上下界相差不超过 0.01 时提前停止 |
| 无可用倍率 | 不登记该段的指定倍率，保留常规折行 | 返回 `null`，交给小字选择和最终回退 |

输入段号从 1 开始。只保留正整数，去重、排序，内部 `segmentScaleX` 用从 0 开始的段索引。简单段直接用剩余宽度除以原宽并向下取整到千分位。有字偶距、注音借位或行边标点时，需要按候选倍率重新算整行宽度。

[getBodyScaleX](../packages/src/compress-text/layout/body-scale.ts) 优先采用指定段倍率。没有指定时，末段的 `●`、`①` 至 `⑩` 在通用自动缩放中保留原倍率。这个保护集合不同于[带圈数字的留白分类](jp-font-sidebearings.md)，后者覆盖 `①` 至 `⑳`。显式指定整段压缩时，保护符号也服从该段倍率。

## 高度搜索怎样结束

1. 没有高度限制、没有正文项或已经放得下时保留当前倍率。
2. `getMinimumLayoutHeight()` 用最后一个硬换行所在的视觉行号加 2，计算固定前缀加末段至少一行的高度。没有硬换行且有正文时，下界是一行。前缀已发生的软折行也要计入。
3. 下界已超高时直接返回 `null`。否则在 0 和当前倍率之间二分，记录已试过的最大可行倍率。候选必须为正且能推进区间。固定符号过多时，即使下界放得下也可能找不到解。
4. 标准方法走 [trialLayoutHeight](../packages/src/compress-text/layout/trial-layout.ts)，只算行数和局部高度。存在注音借位时共用 `layoutAnnotationLines`，普通路径也按最终顺序累计宽度、换行和标点收缩。方法被覆写时走真实 `relayoutBody()` 以保留自定义行为。
5. 数值试排结束后同步最后一次候选节点，`compressRuby()` 再应用选中的倍率。不能直接把最后一次失败的候选当成最终结果。

### 小字何时生效

同时满足 `autoSmallSize`、`fontSizeScale <= 1`、当前未用小字和 `0 < smallFontSize < fontSize` 时，正常档无解或可行倍率**小于** 0.7 才触发小字。比如[英文正文](../packages/src/yugioh-card/style/en-style.ts)配置了 42 和 36 两档。

`updateFontSize()` 从原字号度量重算宽度、行高、注音可用宽度和指定段倍率，避免反复切换引入累计缩放。

| 正常档 | 小字档 | 最终选择 |
| --- | --- | --- |
| 有解且未触发小字 | 未尝试 | 正常档的可行倍率 |
| 触发小字 | 有解 | 使用小字及其倍率 |
| 有解但太窄 | 无解 | 恢复正常字号及先前的可行倍率 |
| 无解 | 不可用或也无解 | 保留最后使用的字号档，末段自动倍率回到 1，指定段倍率独立保留 |

无解时保留可见文字及真实边界，允许越过容器。`card.ready` 成功只表明排版和绘制已完成。单行日文卡名还有 `#fitTitleWidth()`，即使不超高也会检查整组汉字与读音是否超宽。

## 小数与像素为什么不能混用

`exceedsHeight` 仅当 `actual − limit > 8 × Number.EPSILON × max(1, |actual|, |limit|)` 时判定超高。`57.120000000000005` 与 `57.12` 的尾差不能触发压缩，真实的高度不足仍须处理。试排保留 `line × H + H` 的运算顺序，避免临界值和最终布局分歧。

行高为 43.2 时，1 倍 PNG 上相邻行可能相隔 43 或 44 像素，2 倍可能相隔 86 或 87 像素。只把换行步长取整会改变可容纳行数，例如 `18 × 1.2 × 3 = 64.8`。若今后引入像素对齐，必须让步长、末行、溢出判断与边界共同采用目标导出倍率下的行高。当前保留小数逻辑坐标。

## 验证与历史依据

- [height.test.js](../packages/src/compress-text/__tests__/height.test.js) 覆盖空行、浮点临界、固定前缀、字号切换和无解退出。[trial-layout.test.js](../packages/src/compress-text/__tests__/trial-layout.test.js) 检查试排与实际布局是否一致。
- 运行 `pnpm test:pages` 打开[高度验证页](../packages/src/compress-text/__tests__/browser/height.html)，对照橙色容器、逻辑边界和 1 倍、2 倍导出。比较同一实例反复更新后的结果与新实例。
- [Issue #32](https://github.com/kooriookami/yugioh-card/issues/32) 的旧实现曾把两行 42 算成 63，遇到无解输入时试排 1076 次并缩到 0。2026-11-15 的修复记录中，23 个正常样例在相同 Skia 后端解码后的 PNG 一致。该记录只覆盖当时的样例，性能和像素回归方法见[验证工具](text-layout-performance.md)。
