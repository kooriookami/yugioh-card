import { noise } from './foil-math.ts';
import { cycle, lightLane, front, spot, gain, clamp, makeSpectrum, palette, type Film } from './rarity-math.ts';

const spectrum = makeSpectrum(2.32);

// 平爆只有一层点阵。两组垂直相交的亮带分别在点心、肩部和外缘衍射。
export function parallel(w: number, h: number): Film {
  const cols = 116, pitch = w / cols, rows = Math.ceil(h / pitch);
  const facet = [0, 0.42, 0.9, 1];
  const lut = palette(cols * facet.length, cols * rows * facet.length);
  const { table } = lut;
  const boxes = Array.from({ length: cols * rows }, (_, i) => {
    const row = Math.floor(i / cols),
      col = i % cols;
    const u = ((col + 0.5) * pitch) / w,
      v = ((row + 0.5) * pitch) / h;
    const a = noise(col, row, 116),
      b = noise(col, row, 534),
      c = noise(col, row, 188);
    const dx = cycle((col - 10) / 36),
      dy = cycle((row - 15) / 36);
    const xBeam =
      spot(dx, 0.016) + 0.7 * spot(dx + 0.081, 0.013) + 0.29 * spot(dx - 0.055, 0.012) + 0.048 * spot(dx, 0.097);
    const yBeam =
      spot(dy, 0.015) + 0.83 * spot(dy - 0.058, 0.013) + 0.28 * spot(dy + 0.078, 0.016) + 0.045 * spot(dy, 0.099);
    const broadX = spot(dx, 0.116),
      broadY = spot(dy, 0.113);
    const lane = lightLane(u, v);
    return {
      a,
      b,
      c,
      lane,
      xBeam,
      yBeam,
      broadX,
      broadY,
      strength: 0.64 + 0.36 * noise(Math.floor(col / 4), Math.floor(row / 3), 819),
      tx: 0.04 + 0.11 * dx + 0.054 * b,
      ty: 0.46 - 0.23 * dy + 0.053 * a,
    };
  });
  function index(x: number, y: number) {
    const x0 = x / pitch,
      y0 = y / pitch;
    const col = Math.floor(x0),
      row = Math.floor(y0);
    const j = row * cols + col;
    const { a, b, c } = boxes[j];
    const dx = x0 - col - 0.5 + 0.076 * (a - 0.5),
      dy = y0 - row - 0.5 + 0.076 * (b - 0.5);
    const r = Math.sqrt(1.27 * dx * dx + 0.81 * dy * dy) + 0.053 * (c - 0.5);
    return j * facet.length + (r < 0.164 ? 3 : r < 0.246 ? 2 : r < 0.321 ? 1 : 0);
  }

  function illuminate(t: number) {
    const phase = (t + front) % 1;
    for (let j = 0; j < boxes.length; j++) {
      const { a, b, c, lane, xBeam, yBeam, broadX, broadY, strength, tx, ty } = boxes[j];
      const d = lane - phase;
      const big = spot(d, 0.151),
        main = spot(d - 0.01, 0.052),
        echo = spot(d + 0.115, 0.056);
      const sharpX = spot(d + 0.025 + 0.05 * (a - 0.5), 0.086);
      const sharpY = spot(d - 0.021 + 0.042 * (b - 0.5), 0.076);
      const glint = spot(d + 0.44 * (c - 0.5), 0.028);
      const x = xBeam * strength * (0.025 + 1.24 * sharpX + 0.32 * big + 0.19 * echo + 0.237 * glint);
      const y = yBeam * strength * (0.024 + 1.25 * sharpY + 0.34 * big + 0.21 * echo + 0.21 * glint);
      const dust =
        (0.014 + 0.076 * big + 0.043 * main) * (0.53 + 0.47 * a) +
        (0.32 + 0.33 * big) * glint * clamp(3.3 * (b - 0.71));
      const soft = 0.047 * big + 0.085 * main + 0.033 * echo;
      const bandGlow = 0.115 * (x + y) + 0.037 * big * (broadX + broadY);
      for (let z = 0; z < 3; z++) {
        const dispersion = 2 * d - z / 3;
        const r = 0.106 + 0.894 * spectrum(tx + dispersion + 0.14 * sharpX);
        const g = 0.107 + 0.893 * spectrum(ty + dispersion + 0.086 * sharpY);
        const dot = 0.153 + 0.847 * spectrum(0.24 + dispersion + 0.22 * a);
        const diff = soft * (z === 0 ? 0.987 : z === 1 ? 0.975 : 0.955) + bandGlow * (0.73 + 0.14 * r + 0.13 * g);
        const mix = r * x + g * y + dust * dot;
        for (let p = 0; p < facet.length; p++) {
          const f = facet[p],
            amount = soft + bandGlow + f * (x + y + dust);
          const k = 4 * (j * facet.length + p);
          table[k + z] = (255 * (diff + f * mix)) / Math.max(0.0000001, amount);
          if (!z) table[k + 3] = 255 * gain * amount;
        }
      }
    }
  }
  return { ...lut, index, illuminate };
}
