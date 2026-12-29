import type { makeRainbowBase } from './rarity-light.ts';
import type { LightTable } from './rarity-math.ts';
import { crossStride } from './rarity-parallel.ts';

// 珠点只照亮同一刻槽的近邻。复用底图已采完的 alpha 存八邻域权重，逐帧只查一次珠心颜色。
const center = crossStride - 1;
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
      detail[p * 4 + 3] += (t === 0 || t === 2 || t === 5 || t === 7 ? .39 : 1) * 64 * coverage[i] / 255;
    }
  }
}

// 求受光后的色道增量。高光以外不会把整幅底图重新印在文字上。
function increase(stock: number, energy: number, white: number, glow: number) {
  const paper = stock + (255 - stock) * white;
  const light = energy * (255 - .18 * stock);
  const result = Math.sqrt(paper * paper + light * light);
  const lit = result + Math.max(0, 255 - result) * glow;
  return Math.min(255, lit) - stock;
}

export function reflectDiffraction(rgba: Uint8ClampedArray, k: number, index: number, weight: number,
  detail: Uint8ClampedArray, table: Uint8ClampedArray, base: ReturnType<typeof makeRainbowBase> | null,
  kind: NonNullable<LightTable['diffraction']>) {
  const j = 4 * index;
  const white = table[j + 3] * weight / 255;
  // 十字的珠点保留超亮能量，平滑彩虹膜将整个字节用于 0 到 1 的连续色阶。
  const cross = kind === 'cross', scale = cross ? 100 : 255;
  let r = table[j] * weight / scale, g = table[j + 1] * weight / scale, b = table[j + 2] * weight / scale;
  const sample = base?.map[k >> 2];
  if (sample && base) {
    // 底膜只贡献彩色分量，先扣去大部分公共灰度，避免再次抬亮整张插画。
    const lower = base.film.table, offset = (sample >>> 8) * 4;
    const power = 1.49 * base.strength * lower[offset + 3] * (sample & 255) / (255 * 255 * 255);
    const neutral = .92 * Math.min(lower[offset], lower[offset + 1], lower[offset + 2]);
    r += (lower[offset] - neutral) * power;
    g += (lower[offset + 1] - neutral) * power;
    b += (lower[offset + 2] - neutral) * power;
  }
  let gr = 0, gg = 0, gb = 0;
  if (cross && detail[k + 3]) {
    const q = (index - index % crossStride + center) * 4;
    const peak = Math.max(table[q], table[q + 1], table[q + 2]) * 2.55 * weight;
    if (peak > 190) {
      const amount = Math.min(.18, (peak - 190) * .00069) * detail[k + 3] / (64 * 100);
      gr = table[q] * amount;
      gg = table[q + 1] * amount;
      gb = table[q + 2] * amount;
    }
  }
  const dr = increase(detail[k], r, white, gr);
  const dg = increase(detail[k + 1], g, white, gg);
  const db = increase(detail[k + 2], b, white, gb);
  let alpha = white + Math.max(r + gr, g + gg, b + gb);
  if (!cross && alpha < 1) {
    // 反算直通色时，浅色卡图的亮部容易溢出。根据各通道剩余亮度求足以还原目标颜色的透明度。
    alpha = Math.max(alpha, dr / Math.max(1, 255 - detail[k]), dg / Math.max(1, 255 - detail[k + 1]),
      db / Math.max(1, 255 - detail[k + 2]));
  }
  // 全卡十字膜还覆盖普通印字，亮点的透明度也受浅色纸面的透光率限制。
  alpha = Math.min(cross && !base ? weight : 1, alpha);
  rgba[k + 3] = 255 * alpha;
  if (!rgba[k + 3]) return;
  rgba[k] = detail[k] + dr / alpha;
  rgba[k + 1] = detail[k + 1] + dg / alpha;
  rgba[k + 2] = detail[k + 2] + db / alpha;
}
