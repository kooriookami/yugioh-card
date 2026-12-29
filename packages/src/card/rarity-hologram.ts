import { noise, cosine } from './foil-math.ts';
import {
  ambientLight, bell, clamp, cycle, diffractionEnergy, diffractionLoss, diffractionOrder, diffractionPitch, diffractionWhite,
  front, lightLane, palette, textureFill, whiteBand, type Film,
} from './rarity-math.ts';
import type { polishedFrame } from './rarity-metal.ts';
import { filmSampling, filmSpectra } from './rarity-presets.ts';

// 静态和动画共用全息底色、浮雕深度和明暗响应。
export const hologramMix = {
  silver: [11, 14, 17], relief: .10, reliefGain: .19,
  white: .18, whiteLight: .77, whiteMid: .20, energyMid: .84, energyLight: .32,
} as const;

// 每个单元的三个相邻色值分别保存表膜、全息底色和光谱。银框单独叠加同一位置的分光。
export function hologram(w: number, h: number, frame: ReturnType<typeof polishedFrame>): Film {
  const spectrum = filmSpectra.silver();
  const step = filmSampling.hologram.size, cols = Math.ceil(w / step), rows = Math.ceil(h / step);
  const n = cols * rows, stride = 3;
  const light = new Float32Array(n), hue = new Float32Array(n), tilt = new Float32Array(n);
  const rimBase = stride * n;
  const lut = palette(cols * stride, rimBase + n);
  const silver = new Uint8ClampedArray(frame.count * 4);
  const { table } = lut;
  // 同一单元可能跨越图框边缘，两侧分别更新。
  const body = new Uint8Array(n), rim = new Int32Array(n).fill(-1);
  // 光谱沿卡图高度分色，卡图和金属边上的亮区同时跟随主光。
  for (let i = 0; i < n; i++) {
    const u = (((i % cols) + 0.5) * step) / w,
      v = ((Math.floor(i / cols) + 0.5) * step) / h;
    light[i] = lightLane(u, v) - front;
    const ripple = .009 * cosine(2 * Math.PI * (16 * v + .14 * u)) + .008 * (noise(i % cols, Math.floor(i / cols), 132) - .5);
    hue[i] = .066 - .85 * (v - .43) + .038 * (u - .5) ** 2 + ripple;
    tilt[i] = .54 * ripple;
  }

  function index(x: number, y: number, metal: boolean) {
    const i = Math.floor(y / step) * cols + Math.floor(x / step);
    if (metal) {
      if (rim[i] < 0) rim[i] = 4 * frame.index((i % cols + .5) * step, (Math.floor(i / cols) + .5) * step);
      return rimBase + i;
    }
    body[i] = 1;
    return i * stride;
  }

  function illuminate(progress: number, exposed = true) {
    frame.illuminate(silver, 0, progress, exposed);
    for (let i = 0; i < n; i++) {
      if (!body[i] && rim[i] < 0) continue;
      const d = cycle(light[i] - progress), peak = whiteBand(d), band = bell(d / .148);
      const fill = textureFill(d), shine = .56 * bell(d / .082) + .44 * peak;
      const local = cycle(d - tilt[i]), angle = .368 - 2 * d + hue[i];
      const incidence = Math.abs(local) + .079;
      const intensity = (.16 + .31 * band + .24 * peak + .86 * fill) * (local < 0 ? 1 : .77);
      const base = .26 * band + .18 * peak + .66 * fill;
      const room = exposed ? ambientLight(d) : 0;
      const white = exposed ? diffractionWhite(d, peak, 3.5) : 0;
      const k = i * stride * 4, metal = 4 * (rimBase + i);
      for (let c = 0; c < 3; c++) {
        const tint = spectrum(angle - c / 3);
        const order = diffractionOrder(incidence, diffractionPitch.hologram, c, .024 - .002 * c);
        const energy = diffractionEnergy(base * tint, intensity, order, diffractionLoss.hologram);
        table[k + c] = 255 * (.78 * energy + .26 * room * tint);
        table[k + 4 + c] = 170 + 15 * c + 12 * shine + band * (35 * tint - 13);
        table[k + 8 + c] = 255 * (1.09 * energy + .58 * room * tint);
        if (rim[i] >= 0) table[metal + c] = silver[rim[i] + c] + 118 * energy - 27 * band;
      }
      table[k + 3] = 255 * (white + .10 * room);
      table[k + 7] = 255 * clamp(.24 * shine + .69 * band);
      table[k + 11] = 255 * (.11 + .22 * band + .25 * peak);
      if (rim[i] >= 0) table[metal + 3] = 255;
    }
  }
  return { ...lut, hologramEntries: rimBase, index, illuminate, diffraction: 'rainbow' };
}
