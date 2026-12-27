import { spot } from './rarity-math.ts';

// 各色箔面的光晕增量、彩光增量和高光目标值，按 RGB 排列。合成后再限制到 8 位色道。
const reflections = {
  'silver-prism': { glow: [12, 11, 16], tint: [105, 97, 116], peak: [270, 268, 268] },
  'gold-prism': { glow: [48, 36, 18], tint: [42, 29, 49], peak: [270, 255, 214] },
  'blue-prism': { glow: [4, 33, 47], tint: [22, 37, 39], peak: [220, 260, 270] },
  'red-prism': { glow: [62, 8, 17], tint: [17, 12, 32], peak: [270, 211, 242] },
};

type Prism = keyof typeof reflections;

interface Sample {
  x: number;
  y: number;
  lane: number;
  fine: number;
  coarse: number;
  chip: number;
  coverage: number;
}

interface Flash {
  time: number;
  width: number;
  power: number;
}

interface Facet {
  lane: number;
  flashes: Flash[];
  hue: number;
  weight: number;
}

const tau = Math.PI * 2;
// 每个切面每轮闪两到三次，控制慢闪时同时亮起的切面比例。
const flashSpeed = 0.5;
const extraFlashShare = 0.5;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const profile = (t: number) => {
  const v = Math.max(0, 1 - t * t);
  return v * v * v;
};

// 每块切面只算一次亮度、光晕和三个色道。取当前时刻与峰值的最短周期距离，保证循环接缝连续。
function updateLights(facets: Facet[], lights: Float32Array, progress: number) {
  for (let i = 0; i < facets.length; i++) {
    const { flashes, hue, weight, lane } = facets[i];
    let peak = 0, glow = 0, tint = 0;
    for (const flash of flashes) {
      const delta = progress - flash.time;
      const dt = (delta - Math.round(delta)) * flashSpeed;
      // 快亮慢收。只拉长单次反光，不改变共用时钟的周期。
      const offset = dt * (dt < 0 ? 1.34 : 0.79) / flash.width;
      if (Math.abs(offset) >= 1.68) continue;
      const value = profile(offset) * flash.power;
      if (value > peak) {
        peak = value;
        tint = hue + 0.86 * offset;
      }
      glow = Math.max(glow, profile(offset / 1.68) * flash.power);
    }
    const k = i * 5;
    if (!glow) {
      lights[k] = lights[k + 1] = 0;
      continue;
    }
    // 主光只调制已亮起的闪点，保留每个切面的闪烁时序和未受光笔画的底色。
    const d = lane - progress;
    const incoming = .82 + .57 * spot(d, .128) + .22 * spot(d - .008, .043) + .10 * spot(d + .117, .05);
    lights[k] = peak * incoming * weight;
    lights[k + 1] = glow * incoming;
    for (let c = 0; c < 3; c++) {
      lights[k + 2 + c] = clamp(0.15 + 0.85 * Math.cos(tint - c * tau / 3));
    }
  }
}

// 只在首次播放碎光时划分切面。固定随机序列让换色、跳帧和重播时的闪点位置与时刻一致。
function prepareFacets(pixels: Float32Array, sample: (pixel: number) => Sample) {
  let seed = 550117;
  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }
  const regions = new Map<number, number[]>();
  const indices = new Map<number, number>();
  const facets: Facet[] = [];
  const candidates: Flash[][] = [];
  for (let j = 0; j < pixels.length; j += 4) {
    const { x, y, lane, fine, coarse, chip, coverage } = sample(j / 4);
    const ax = (x - 0.082 * y + 1.4 * coarse) / 6.1;
    const ay = (y + 0.054 * x + 0.76 * fine) / 5.2;
    const fx = Math.floor(ax), fy = Math.floor(ay);
    const key = fy * 1000 + fx;
    let index = indices.get(key);
    if (index === undefined) {
      const region = Math.floor((fx + 0.4 * fy) / 2.65) + Math.floor((fy - 0.2 * fx) / 2.1) * 1000;
      let times = regions.get(region);
      if (!times) {
        const phase = random();
        times = Array.from({ length: 5 }, (_, n) => (phase + n / 5 + 0.142 * random()) % 1);
        regions.set(region, times);
      }
      // 相邻切面在同一个时段错开反光，每块切面另有一次独立闪光。
      const shared = times.map(time => ({
        time: time + (random() - 0.5) * 0.044, width: 0.040 + 0.043 * random(), power: 0.32 + 0.76 * random(),
      }));
      const solo = Array.from({ length: 3 }, () => ({
        time: random(), width: 0.032 + 0.025 * random(), power: 0.58 + 0.49 * random(),
      }));
      index = facets.length;
      indices.set(key, index);
      facets.push({ lane, flashes: [shared[0], solo[0]], hue: random() * tau, weight: random() * 0.55 + 0.60 });
      candidates.push([...shared.slice(1), ...solo.slice(1)]);
    }
    const u = ax - fx - 0.5, v = ay - fy - 0.5;
    const radius = Math.max(Math.abs(u + 0.16 * v), Math.abs(v - 0.09 * u), 0.65 * (Math.abs(u) + Math.abs(v)));
    const bevel = clamp(1.04 - 1.68 * radius * radius);
    pixels[j] = index * 5;
    pixels[j + 1] = bevel * ((u > 0.38 * v ? 0.92 : 0.57) + 0.14 * chip + 0.14 * fine);
    pixels[j + 2] = (0.48 + 0.52 * bevel) * (0.7 + 0.19 * fine + 0.18 * coarse);
    pixels[j + 3] = coverage;
  }
  // 将额外反光分散到不同切面。
  for (let i = 0; i < facets.length; i++) {
    const choices = candidates[i];
    const extra = choices[Math.floor(random() * choices.length)];
    if ((i * 317 % 547) / 547 < extraFlashShare) facets[i].flashes.push(extra);
  }
  return facets;
}

/** 从静态箔面逐帧叠加局部高光，保持压边、透明度和未受光的笔画原样。 */
export function preparePrismLight(data: Uint8ClampedArray, positions: Uint32Array,
  base: Uint8Array, sample: (pixel: number) => Sample) {
  const pixels = new Float32Array(positions.length * 4);
  const facets = prepareFacets(pixels, sample);
  const lights = new Float32Array(facets.length * 5);
  return (mode: Prism, progress: number, strength: number) => {
    updateLights(facets, lights, progress);
    const color = reflections[mode];
    for (let p = 0, j = 0; p < positions.length; p++, j += 4) {
      const k = positions[p], light = pixels[j];
      const glow = lights[light + 1] * pixels[j + 2];
      if (!glow) {
        data[k] = base[3 * p];
        data[k + 1] = base[3 * p + 1];
        data[k + 2] = base[3 * p + 2];
        continue;
      }
      const shine = clamp(pixels[j + 1] * lights[light] * 1.44);
      const white = shine * shine;
      const tint = glow * (1 - 0.57 * white);
      const a = pixels[j + 3] * strength;
      for (let c = 0; c < 3; c++) {
        const value = base[3 * p + c];
        const reflection = glow * color.glow[c] + tint * color.tint[c] * lights[light + 2 + c]
          + white * Math.max(0, color.peak[c] - value);
        data[k + c] = value + a * Math.min(255 - value, reflection);
      }
    }
  };
}
