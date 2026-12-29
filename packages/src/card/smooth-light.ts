import { cycle, diffractionOrder, diffractionWhite, softWhite, spot, steps, wavelengths, whiteBand } from './rarity-math.ts';

type RGB = readonly [number, number, number];
interface Reflection {
  white: number;
  body: RGB;
  peak: RGB;
  shift: RGB;
}

// 普通卡名箔、钢印与金属框共用高光半宽，角标单独收窄。
const smoothCoreWidth = .0265;

// 光滑表面共用同一光轴和分光间距。每个光位依次存中性光和三路彩光能量。
export function makeSweepTable({ white, body, peak, shift }: Reflection, coreWidth = smoothCoreWidth) {
  const table = new Float32Array(steps * 4);
  const pitch = .190;
  const center = pitch * (wavelengths[0] + wavelengths[2]) * .5;
  for (let i = 0, k = 0; i < steps; i++, k += 4) {
    const d = cycle(i / steps), main = whiteBand(d);
    const sheen = main + .80 * softWhite(d, .5, .24);
    const core = spot(d, coreWidth);
    // 红蓝两峰围绕主光对称，取差后中心偏色为零，光带两侧平滑变色。
    const split = 2.1 * (diffractionOrder(d + center, pitch, 0, .052) - diffractionOrder(d + center, pitch, 2, .052));
    table[k] = white * diffractionWhite(d, main, 4);
    for (let c = 0; c < 3; c++) {
      const energy = body[c] * sheen + (peak[c] - body[c]) * core + shift[c] * split;
      table[k + 1 + c] = Math.max(0, energy);
    }
  }
  return table;
}
