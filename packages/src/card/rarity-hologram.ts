import { noise, cosine } from './foil-math.ts';
import {
  addFilmWhite, ambientLight, filmLight, filmWhite, lightLane, front, cycle, bell, gain, clamp, makeSpectrum,
  palette, textureFill, type Film,
} from './rarity-math.ts';
import type { polishedFrame } from './rarity-metal.ts';

const color = makeSpectrum(1.72, 0.024);

// 每个单元的三个相邻色值分别保存表膜、全息底色和光谱。银框单独叠加同一位置的分光。
export function hologram(w: number, h: number, frame: ReturnType<typeof polishedFrame>): Film {
  const step = 5, cols = Math.ceil(w / step), rows = Math.ceil(h / step);
  const n = cols * rows, stride = 3;
  const light = new Float32Array(n), hue = new Float32Array(n);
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
    light[i] = lightLane(u, v);
    hue[i] = 0.066 - 0.85 * (v - 0.43) + 0.038 * (u - 0.5) ** 2
      + 0.009 * cosine(2 * Math.PI * (16 * v + 0.14 * u)) + 0.008 * (noise(i % cols, Math.floor(i / cols), 132) - 0.5);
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

  function illuminate(t: number, exposed = true) {
    const time = t + front;
    for (let i = 0; i < n; i++) {
      if (!body[i]) continue;
      const off = i * stride * 4;
      const d = cycle(light[i] - time);
      const white = exposed ? filmWhite(d) : 0;
      const room = exposed ? ambientLight(d) : 0;
      const band = bell(d / .148), peak = filmLight(d);
      const shine = .56 * bell(d / .082) + .44 * peak;
      const angle = 0.368 - 2 * d + hue[i];
      const u = 0.85 * band + 0.125 * shine;
      const film = clamp(.33 * u + .22 * peak + .23 * shine + .67 * textureFill(d));
      const vivid = clamp(.115 + .22 * shine + .33 * band - .125 * peak);
      for (let c = 0; c < 3; c++) {
        const rgb = color(angle - c / 3);
        const glide = color(angle + 0.23 - c / 3);
        const coat = 0.36 + 0.54 * rgb + 0.1 * glide;
        table[off + c] = 255 * (0.76 * coat + 0.24 + 0.25 * peak);
        // 全息卡图使用独立银底，淡银反射随中间调显现，不把暗部整片漂白。
        const base = (c === 0 ? 150 : c === 1 ? 167 : 186) + 19 * shine + 255 * gain * white;
        table[off + c + 4] = base + gain * band * (93 * rgb + 18 * peak - 27);
        table[off + c + 8] = 12 + gain * (band * (148 * rgb - 21) + 12 * peak) + 168 * room;
      }
      table[off + 3] = gain * 255 * (0.026 + 0.49 * film);
      addFilmWhite(table, off, white);
      table[off + 7] = gain * 255 * clamp(.24 * shine + .69 * band);
      table[off + 11] = 255 * vivid;
    }
    frame.illuminate(silver, 0, t, exposed);
    for (let i = 0; i < n; i++) {
      if (rim[i] < 0) continue;
      const base = 4 * (rimBase + i);
      const d = cycle(light[i] - time);
      const band = bell(d / .145), glare = filmLight(d);
      for (let c = 0; c < 3; c++) {
        const rgb = color(0.368 - 2 * d + hue[i] - c / 3);
        const spectrum = gain * (.60 * band * (163 * rgb - 72) + .32 * 103 * glare);
        table[base + c] = silver[rim[i] + c] + spectrum;
      }
      table[base + 3] = 255;
    }
  }
  return { ...lut, hologramEntries: rimBase, index, illuminate };
}
