import { cosine, noise, sine } from './foil-math.ts';
import { preparePrismLight } from './prism-light.ts';
import {
  cycle, diffractionOrder, diffractionWhite, front, lightLane, litChannel, softWhite, spot, steps, wavelengths, whiteBand,
} from './rarity-math.ts';

const metals = ['silver', 'gold', 'blue', 'red'] as const;
type Metal = typeof metals[number];
export const foilFinishes = [...metals, ...metals.map(color => `${color}-prism` as const)] as const;
export type Foil = typeof foilFinishes[number];
const isPlain = (mode: Foil): mode is Metal => !mode.endsWith('-prism');

// 光滑箔面的中性光权重、宽光与中心的 RGB 能量，以及光带两侧的偏色量。
const reflections = {
  silver: { white: .90, body: [.545, .562, .600], peak: [.647, .670, .688], shift: [.102, -.012, -.123] },
  gold: { white: .67, body: [.775, .575, .173], peak: [.788, .795, .707], shift: [.102, -.069, -.156] },
  blue: { white: .54, body: [.060, .808, .910], peak: [.346, .959, .918], shift: [.094, -.073, .107] },
  red: { white: .52, body: [.895, .124, .169], peak: [.961, .548, .603], shift: [.016, .053, -.092] },
} as const;

// 同色箔面共用一轮反光，每个光位存中性光和三路彩光。首次受光时才建表。
const sweepTables: Partial<Record<Metal, Float32Array>> = {};
function makeSweepTable(mode: Metal) {
  const { white, body, peak, shift } = reflections[mode];
  const table = new Float32Array(steps * 4);
  const pitch = .00019;
  const center = pitch * (wavelengths[0] + wavelengths[2]) * .5;
  for (let i = 0, k = 0; i < steps; i++, k += 4) {
    const d = cycle(i / steps), main = whiteBand(d);
    const sheen = main + .80 * softWhite(d, .5, .24);
    const core = spot(d, .0265);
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

// 三种正面卡片共用 1394 × 2031 设计稿，卡名纹理以卡名栏左上角为原点。
export const foilOrigin = { x: 70, y: 78 } as const;

const tau = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ramp = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};

const fourth = (x: number) => x * x * x * x;
const eighth = (x: number) => fourth(x * x);

// 固定在卡面坐标上的切面。方向只影响反射，不移动纹理或重新随机取样。
function tile(x: number, y: number, seed: number, feather: number) {
  const u = Math.floor(x), v = Math.floor(y);
  const fx = ramp((x - u - 0.5) / feather + 0.5);
  const fy = ramp((y - v - 0.5) / feather + 0.5);
  return mix(
    mix(noise(u, v, seed), noise(u + 1, v, seed), fx),
    mix(noise(u, v + 1, seed), noise(u + 1, v + 1, seed), fx),
    fy,
  );
}

function outline(alpha: Uint8Array, width: number, scale: number, radius: number) {
  const rim = new Float32Array(alpha.length);
  const reach = Math.ceil(radius * scale + 0.5);
  const offsets: [number, number][] = [];
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      const weight = clamp(0.5 + radius * scale - Math.hypot(x, y));
      if (weight) offsets.push([x + y * width, weight]);
    }
  }
  // 字形四周已留出压边宽度。半透明边缘内侧的实心像素也必须向外扩张。
  for (let i = 0; i < alpha.length; i++) {
    if (!alpha[i]) continue;
    const a = alpha[i] / 255;
    for (const [delta, weight] of offsets) {
      if (a * weight > rim[i + delta]) rim[i + delta] = a * weight;
    }
  }
  return rim;
}

interface FoilMask {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** 将母字蒙版原位转换成透明箔层。预计算压边和微表面，只在有笔画的像素上重新着色。 */
export function prepareFoil(mask: FoilMask, scale: number, left: number, top: number, pale: boolean) {
  const { width, height, data } = mask;
  const alpha = new Uint8Array(width * height);
  let count = 0;
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = data[i * 4 + 3];
    if (alpha[i]) count++;
  }
  const rim = outline(alpha, width, scale, 2.18);
  const bevel = Math.max(1, Math.round(scale * 0.86));
  const under = Math.round(0.57 * scale) * width;
  const positions = new Uint32Array(count);
  const stride = 13;
  const fields = new Float32Array(count * stride);
  for (let i = 0, p = 0; i < alpha.length; i++) {
    const lip = rim[i], shadow = rim[i - under] || 0;
    if (!alpha[i] && !lip && !shadow) continue;
    const k = i * 4;
    const depth = lip * 0.62 + (1 - 0.62 * lip) * shadow * 0.50;
    // 母字盖在深色压边之上。保留合成后的 alpha，卡框、插画均交给 Leafer 混合。
    const a = alpha[i] / 255;
    const opacity = a + (1 - a) * depth;
    data[k] = 13;
    data[k + 1] = 16;
    data[k + 2] = 19;
    data[k + 3] = opacity * 255;
    if (!a) continue;

    const slope = (offset: number) => ((alpha[i + offset] - alpha[i - offset]) * 0.78
      + (alpha[i + 2 * offset] - alpha[i - 2 * offset]) * 0.22) / 255;
    const x = left + ((i % width) + 0.5) / scale;
    const y = top + (Math.floor(i / width) + 0.5) / scale;
    const u = (x + 0.024 * y) / 5.1 + 0.48 * tile(x / 13, y / 6.8, 5, 1);
    const v = (y - 0.014 * x) / 4.35 + 0.39 * tile(x / 8.6, y / 20, 8, 1);
    const bigX = (x + 0.07 * y) / 8.9;
    const bigY = (y - 0.029 * x) / 6.3 + 0.22 * tile(x / 14, y / 20, 153, 1);
    const fine = tile(x / 2.23, y / 1.5, 72, 0.79);
    const chip = tile(x / 3.6 + y * 0.036, y / 2.75, 102, 0.72);
    const j = p * stride;
    positions[p++] = k;
    fields[j] = (x - 0.94 * y) * 0.0097;
    fields[j + 1] = (y - 24) * 0.065 - 0.42;
    fields[j + 2] = slope(bevel);
    fields[j + 3] = slope(bevel * width);
    fields[j + 4] = tile(u, v, 13, 0.66);
    fields[j + 5] = ramp((0.95 - tile(u, v, 789, 0.64) + 0.38 * (chip - 0.5)) * 1.34);
    fields[j + 6] = (tile(u - 0.05, v + 0.1, 159, 0.52) + 0.1) * tau;
    fields[j + 7] = tile(bigX, bigY, 7331, 0.19);
    fields[j + 8] = fine - 0.5;
    fields[j + 9] = noise(Math.floor(x * 1.5), Math.floor(y * 1.5), 807) - 0.5;
    fields[j + 10] = chip;
    fields[j + 11] = a / opacity;
    fields[j + 12] = lightLane((x + foilOrigin.x) / 1394, (y + foilOrigin.y) / 2031) - front;
  }

  function paintBase(mode: Foil) {
    const plain = isPlain(mode);
    const gold = mode.startsWith('gold');
    const blue = mode.startsWith('blue');
    const silver = mode.startsWith('silver');
    for (let p = 0, j = 0; p < positions.length; p++, j += stride) {
      const k = positions[p];
      const nx = fields[j + 2], ny = fields[j + 3];
      const fine = fields[j + 8], grain = fields[j + 9];
      const edge = nx * 0.36 + ny * 0.84;
      const rise = Math.min(1, Math.abs(nx) + Math.abs(ny));
      const phase = fields[j];
      const reflection = cosine(phase);
      let lum, hue, amp;
      if (plain) {
        // 底色只保留金属起伏和压边，反射方向由整卡光位决定。
        const face = fields[j + 1] - .26 * reflection;
        const roll = sine(face * .97 - .65);
        const edgeLine = eighth(Math.max(0, cosine(face - 1.74)));
        lum = 157 + 30 * roll + 38 * edgeLine + 8 * cosine(phase * 2.35) + 7 * reflection
          + 86 * edge + 9 * rise + 9 * grain + 6 * fine;
        // 提亮暗部和中间调，越接近镜面高光，增量越小。
        lum += 18 * ramp((250 - lum) / 82);
        hue = 3.72;
        amp = silver ? 11.5 : 0;
      } else {
        const t = fields[j + 4], colored = fields[j + 5], d = fields[j + 7], chip = fields[j + 10];
        // 碎光固定使用正面光下的金属底色和切面纹理。
        const shine = (1 + reflection) * 0.5;
        const env = fields[j + 1] - 0.43 * reflection;
        const high = sine(env * 0.97 - 0.65);
        const narrow = eighth(Math.max(0, cosine(env - 1.74)));
        const spec = cosine(t * tau + phase * 0.33);
        const glint = cosine(d * tau + phase * 1.19);
        const bright = spec > 0 ? eighth(spec) * spec : 0;
        const spectrum = fields[j + 6] + 0.29 * sine(phase * 1.6);
        hue = spectrum - 0.61 * sine(2 * (spectrum - 0.61)) + 0.55 * fine;
        amp = 3 + colored * (20 + 34 * t) * (0.8 + 0.4 * spec) + 35 * eighth(chip);
        const speckle = 16 * (d - 0.5) + 19 * fine + 9 * grain + 19 * (chip - 0.5)
          + (16 * spec + 24 * bright);
        // 碎光的正面光只提亮笔画，保留切面和边缘自身的明暗。
        const highlight = Math.max(0, 12 * high + 18 * narrow + 13 * (shine - 0.5));
        lum = 217 + highlight
          + 1.13 * speckle + 10 * glint - 0.34 * amp + edge * 39 + 4 * rise;
        if (!silver) {
          amp *= gold ? 0.45 : 0.22;
          lum += -36 + (21 * glint + fourth(Math.max(0, glint)) ** 3 * 32) + speckle * 0.59 + 18 * edge;
        }
      }
      if (pale) lum -= 19 * (1 - rise);
      const hot = clamp((lum - 207) / 91);
      let r = lum, g = lum, b = lum;
      if (gold) {
        const warm = plain ? 0 : 0.28;
        r = lum * 1.19 + 9;
        g = lum * (0.88 + 0.09 * hot + warm * 0.12);
        b = lum * (0.28 + 0.53 * hot * hot + warm * 0.58);
      } else if (blue) {
        // 青蓝底色随受光增强趋近亮青，保留笔画边缘的金属高光。
        r = lum * (0.016 + 0.17 * hot * hot);
        g = lum * (0.67 + 0.18 * hot);
        b = lum * 0.84 + 3;
      } else if (mode === 'red') {
        r = lum * 1.31 - 48;
        g = lum * (0.08 + 0.28 * hot + 0.36 * hot * hot);
        b = lum * (0.13 + 0.16 * hot + 0.41 * hot * hot);
      } else if (mode === 'red-prism') {
        r = lum * 1.03 + 11;
        g = lum * (0.075 + 0.32 * hot * hot);
        b = lum * (0.14 + 0.42 * hot * hot);
      }
      const h1 = amp * cosine(hue), h2 = 0.8660254 * amp * sine(hue);
      const coverage = fields[j + 11];
      data[k] = mix(13, Math.min(255, Math.max(0, r + h1)), coverage);
      data[k + 1] = mix(16, Math.min(255, Math.max(0, g - 0.5 * h1 + h2)), coverage);
      data[k + 2] = mix(19, Math.min(255, Math.max(0, b - 0.5 * h1 - h2)), coverage);
    }
  }

  function prepareSweep(base: Uint8Array) {
    const reflectance = new Float32Array(positions.length);
    for (let p = 0, j = 0; p < reflectance.length; p++, j += stride) {
      const edge = .36 * fields[j + 2] + .84 * fields[j + 3];
      reflectance[p] = Math.max(.45, Math.min(1.08, 1 + .45 * edge));
    }
    return (mode: Metal, progress: number, strength: number) => {
      const table = sweepTables[mode] ??= makeSweepTable(mode);
      for (let p = 0, i = 0, j = 0; p < positions.length; p++, i += 3, j += stride) {
        const d = fields[j + 12] - progress;
        const offset = 4 * (Math.round(d * steps) & (steps - 1));
        const k = positions[p], slope = reflectance[p];
        const white = table[offset] * slope;
        // 在能量合成之后混合覆盖率和淡入强度，半透明笔画保留原有的压边。
        const amount = fields[j + 11] * strength;
        for (let c = 0; c < 3; c++) {
          const value = base[i + c];
          const lit = litChannel(value, white, table[offset + 1 + c] * slope);
          data[k + c] = mix(value, lit, amount);
        }
      }
    };
  }

  let base: Uint8Array | undefined, cachedMode: Foil | undefined;
  let paintSweep: ReturnType<typeof prepareSweep> | undefined;
  let sparkle: ReturnType<typeof preparePrismLight> | undefined;
  return function illuminate(mode: Foil, progress: number, strength = 1) {
    if (!strength) return paintBase(mode);
    // 所有箔面共用一份笔画 RGB 缓存，换色时原位更新。每帧都从静态底色开始。
    base ??= new Uint8Array(positions.length * 3);
    if (mode !== cachedMode) {
      paintBase(mode);
      for (let p = 0; p < positions.length; p++) {
        const k = positions[p];
        base[3 * p] = data[k];
        base[3 * p + 1] = data[k + 1];
        base[3 * p + 2] = data[k + 2];
      }
      cachedMode = mode;
    }
    if (isPlain(mode)) {
      paintSweep ??= prepareSweep(base);
      return paintSweep(mode, progress, strength);
    }
    sparkle ??= preparePrismLight(data, positions, base, p => {
      const i = positions[p] / 4, j = p * stride;
      return {
        x: left + ((i % width) + 0.5) / scale,
        y: top + (Math.floor(i / width) + 0.5) / scale,
        lane: fields[j + 12],
        fine: fields[j + 4], coarse: fields[j + 7], chip: fields[j + 10], coverage: fields[j + 11],
      };
    });
    sparkle(mode, progress, strength);
  };
}
