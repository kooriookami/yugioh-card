import { crossScale, litChannel, patternScale, type LightTable } from './rarity-math.ts';
import { crossStride } from './rarity-parallel.ts';
import type { makeRainbowBase } from './rarity-rainbow.ts';

// 珠点只照亮同一刻槽的近邻。复用底图已采完的 alpha 存八邻域权重，逐帧只查一次珠心颜色。
const center = crossStride - 1;
export const crossGlint = { threshold: 190, gain: .00069, limit: .18, weightScale: 64 } as const;
export function prepareGlints(width: number, map: Uint32Array, coverage: Uint8ClampedArray,
  tone: Uint8ClampedArray | null, detail: Uint8ClampedArray) {
  const row = width * 2;
  const offsets = [-row - 2, -row, -row + 2, -2, 2, row - 2, row, row + 2];
  for (let i = 3; i < detail.length; i += 4) detail[i] = 0;
  for (let i = 0; i < map.length; i++) {
    if (!coverage[i] || tone?.[i] || map[i] % crossStride !== center) continue;
    const start = map[i] - center;
    for (let t = 0; t < offsets.length; t++) {
      const p = i + offsets[t];
      if (!coverage[p] || map[p] < start || map[p] >= map[i]) continue;
      detail[p * 4 + 3] += (t === 0 || t === 2 || t === 5 || t === 7 ? .39 : 1) * crossGlint.weightScale * coverage[i] / 255;
    }
  }
}

// 把目标颜色还原为透明反射层。只叠加相对原色的增量，避免在上层重印整张卡。
export function writeLit(rgba: Uint8ClampedArray, k: number, stock: Uint8ClampedArray,
  r: number, g: number, b: number, alpha: number, opacityLimit = 1, keepHighlights = true) {
  const dr = r - stock[k], dg = g - stock[k + 1], db = b - stock[k + 2];
  if (keepHighlights && alpha < opacityLimit) {
    // 反算直通色时，浅色卡图的亮部容易溢出。求足以还原三个色道的透明度。
    alpha = Math.max(alpha, dr / Math.max(1, 255 - stock[k]), dg / Math.max(1, 255 - stock[k + 1]),
      db / Math.max(1, 255 - stock[k + 2]));
  }
  alpha = Math.min(opacityLimit, alpha);
  rgba[k + 3] = 255 * alpha;
  if (!rgba[k + 3]) return;
  rgba[k] = stock[k] + dr / alpha;
  rgba[k + 1] = stock[k + 1] + dg / alpha;
  rgba[k + 2] = stock[k + 2] + db / alpha;
}

export function writeDiffraction(rgba: Uint8ClampedArray, k: number, stock: Uint8ClampedArray,
  white: number, r: number, g: number, b: number, shadow = 0, opacityLimit = 1) {
  const base = 1 - shadow;
  writeLit(rgba, k, stock, litChannel(stock[k] * base, white, r), litChannel(stock[k + 1] * base, white, g),
    litChannel(stock[k + 2] * base, white, b), Math.max(shadow, white + Math.max(r, g, b)), opacityLimit);
}

export function reflectDiffraction(rgba: Uint8ClampedArray, k: number, index: number, weight: number,
  detail: Uint8ClampedArray, table: Uint8ClampedArray, base: ReturnType<typeof makeRainbowBase> | null,
  kind: NonNullable<LightTable['diffraction']>, coating: boolean) {
  const j = 4 * index;
  const white = table[j + 3] * weight / 255;
  // 十字的珠点保留超亮能量，平滑彩虹膜将整个字节用于 0 到 1 的连续色阶。
  const cross = kind === 'cross', scale = cross ? crossScale : kind === 'rainbow' ? 255 : patternScale;
  let r = table[j] * weight / scale, g = table[j + 1] * weight / scale, b = table[j + 2] * weight / scale;
  if (!cross) {
    const shadow = kind === 'rush' ? table[j + 4] * weight / 255 : 0;
    writeDiffraction(rgba, k, detail, white, r, g, b, shadow, coating ? weight : 1);
    return;
  }
  const pixel = k >> 2;
  if (base && base.coverage[pixel]) {
    // 底膜的 RGB 是按 255 编码的能量。只乘自身覆盖率和强度，白光由表膜提供。
    const lower = base.film.table, offset = base.offset(pixel);
    const power = base.strength * base.coverage[pixel] / (255 * 255);
    r += lower[offset] * power;
    g += lower[offset + 1] * power;
    b += lower[offset + 2] * power;
  }
  let gr = 0, gg = 0, gb = 0;
  if (detail[k + 3]) {
    const q = (index - index % crossStride + center) * 4;
    const peak = Math.max(table[q], table[q + 1], table[q + 2]) * (255 / crossScale) * weight;
    if (peak > crossGlint.threshold) {
      const glow = Math.min(crossGlint.limit, (peak - crossGlint.threshold) * crossGlint.gain);
      const amount = glow * detail[k + 3] / (crossGlint.weightScale * crossScale);
      gr = table[q] * amount;
      gg = table[q + 1] * amount;
      gb = table[q + 2] * amount;
    }
  }
  const red = litChannel(detail[k], white, r), green = litChannel(detail[k + 1], white, g);
  const blue = litChannel(detail[k + 2], white, b);
  // 全卡十字膜还覆盖普通印字，亮点的透明度也受浅色纸面的透光率限制。
  writeLit(rgba, k, detail, red + (255 - red) * gr, green + (255 - green) * gg, blue + (255 - blue) * gb,
    white + Math.max(r + gr, g + gg, b + gb), coating ? weight : 1, false);
}
