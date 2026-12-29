import type { makeRainbowBase } from './rarity-light.ts';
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

// 先在素材原色上合成反射，再反算为透明叠层。高光以外不会把整幅底图重新印在文字上。
function channel(stock: number, energy: number, white: number, glow: number, alpha: number) {
  const paper = stock + (255 - stock) * white;
  const light = energy * (255 - .18 * stock);
  const result = Math.sqrt(paper * paper + light * light);
  const lit = result + Math.max(0, 255 - result) * glow;
  return stock + (lit - stock) / alpha;
}

export function reflectDiffraction(rgba: Uint8ClampedArray, k: number, index: number, weight: number,
  detail: Uint8ClampedArray, table: Uint8ClampedArray, base: ReturnType<typeof makeRainbowBase> | null) {
  const j = 4 * index;
  const white = table[j + 3] * weight / 255;
  let r = table[j] * weight / 100, g = table[j + 1] * weight / 100, b = table[j + 2] * weight / 100;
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
  if (detail[k + 3]) {
    const q = (index - index % crossStride + center) * 4;
    const peak = Math.max(table[q], table[q + 1], table[q + 2]) * 2.55 * weight;
    if (peak > 190) {
      const amount = Math.min(.18, (peak - 190) * .00069) * detail[k + 3] / (64 * 100);
      gr = table[q] * amount;
      gg = table[q + 1] * amount;
      gb = table[q + 2] * amount;
    }
  }
  // 全卡膜还覆盖普通印字，亮点的透明度也受浅色纸面的透光率限制。
  const alpha = Math.min(base ? 1 : weight, white + Math.max(r + gr, g + gg, b + gb));
  rgba[k + 3] = 255 * alpha;
  if (!rgba[k + 3]) return;
  rgba[k] = channel(detail[k], r, white, gr, alpha);
  rgba[k + 1] = channel(detail[k + 1], g, white, gg, alpha);
  rgba[k + 2] = channel(detail[k + 2], b, white, gb, alpha);
}
