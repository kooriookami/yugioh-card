import {
  ambientLight, clamp, cycle, diffractionOrder, diffractionWhite, litChannel, softWhite, spot,
  textureFill, wavelengths, whiteBand,
} from './rarity-math.ts';

// 彩光和闪点按 RGB 着色。银底较亮，分光时要为色差留出更多空间。
const reflections = {
  'silver-prism': { ray: [1.25, 1.19, 1.29], pin: [.98, 1.02, 1.06], exchange: .368, white: .48 },
  'gold-prism': { ray: [1.12, .81, .52], pin: [1.10, .96, .80], exchange: .19, white: .13 },
  'blue-prism': { ray: [.423, 1.06, 1.12], pin: [.87, 1.10, 1.23], exchange: .18, white: .13 },
  'red-prism': { ray: [1.08, .45, .62], pin: [1.14, .82, .94], exchange: .16, white: .13 },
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
  tilt: number;
  pitch: number;
  width: number;
}

const tau = Math.PI * 2;
// 每个切面缓存中性光、闪点、原始色峰和着色后的 RGB 能量。
const lightStride = 6;
// 每个切面每轮闪两到三次，控制慢闪时同时亮起的切面比例。
const flashSpeed = 0.5;
const extraFlashShare = 0.5;
const profile = (t: number) => {
  const v = Math.max(0, 1 - t * t);
  return v * v * v;
};

function updateLights(facets: Facet[], lights: Float32Array, mode: Prism, progress: number) {
  const { ray } = reflections[mode];
  for (let i = 0; i < facets.length; i++) {
    const { flashes, hue, weight, lane, tilt, pitch, width } = facets[i];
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
    // 白光取整卡光位，局部倾角只移动切面的闪点和色峰。
    const d = cycle(lane - progress), q = cycle(d - tilt);
    const beam = whiteBand(d), fill = textureFill(d), ambient = ambientLight(d);
    const incoming = .45 + 1.08 * beam + softWhite(d, .5, .24);
    const flash = peak * incoming * weight;
    glow *= incoming;
    const k = i * lightStride;
    lights[k] = .78 * diffractionWhite(d, beam, 4) + .038 * fill + .075 * ambient;
    lights[k + 1] = (.45 + 1.14 * weight) * (.61 * beam + fill) * spot(q, .0127) + .74 * flash;
    const intensity = (.84 * beam + 1.8 * fill + .94 * ambient + .18 * glow)
      * (.69 + .40 * weight) * (q < 0 ? 1.04 : .97);
    const incidence = Math.abs(q) + 286 * pitch;
    const shoulder = .075 * spot(q, .033);
    for (let c = 0; c < 3; c++) {
      const band = diffractionOrder(incidence, pitch, c, width * wavelengths[c] / 532);
      const fine = glow ? .27 * glow * clamp(.15 + .85 * Math.cos(tint - c * tau / 3)) : 0;
      lights[k + 3 + c] = intensity * (shoulder + 1.16 * band) + fine;
    }
    // 用调色前的最强色峰控制底色保留量，各色箔面的补色只影响反射。
    const r = lights[k + 3], g = lights[k + 4], b = lights[k + 5];
    lights[k + 2] = Math.max(r, g, b);
    let red = r, green = g, blue = b;
    if (mode === 'gold-prism') red += .70 * g + .51 * b;
    if (mode === 'red-prism') red += .74 * g + .74 * b;
    if (mode === 'blue-prism') {
      green += .34 * b + .32 * r;
      blue += .74 * g + .60 * r;
    }
    lights[k + 3] = ray[0] * red;
    lights[k + 4] = ray[1] * green;
    lights[k + 5] = ray[2] * blue;
  }
}

// 只在首次受光时划分切面。复用原有的色相和权重派生分光参数，不额外抽取随机数。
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
      const hue = random() * tau, weight = random() * .55 + .60;
      facets.push({
        lane, flashes: [shared[0], solo[0]], hue, weight,
        tilt: (hue / Math.PI - 1) * .096,
        pitch: .000222 * (1 + .18 * (weight - .86) + .039 * Math.sin(2 * hue)),
        width: .0096 + .0052 * (weight - .60),
      });
      candidates.push([...shared.slice(1), ...solo.slice(1)]);
    }
    const u = ax - fx - 0.5, v = ay - fy - 0.5;
    const radius = Math.max(Math.abs(u + 0.16 * v), Math.abs(v - 0.09 * u), 0.65 * (Math.abs(u) + Math.abs(v)));
    const bevel = clamp(1.04 - 1.68 * radius * radius);
    pixels[j] = index * lightStride;
    pixels[j + 1] = bevel * ((u > 0.38 * v ? 0.92 : 0.57) + 0.14 * chip + 0.14 * fine);
    const grain = (0.48 + 0.52 * bevel) * (0.7 + 0.19 * fine + 0.18 * coarse);
    pixels[j + 2] = .40 * pixels[j + 1] + .60 * grain;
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

/** 从缓存的箔面底色合成分光，只改母字的 RGB，保留压边、投影和透明度。 */
export function preparePrismLight(data: Uint8ClampedArray, positions: Uint32Array,
  base: Uint8Array, sample: (pixel: number) => Sample) {
  const pixels = new Float32Array(positions.length * 4);
  const facets = prepareFacets(pixels, sample);
  const lights = new Float32Array(facets.length * lightStride);
  return (mode: Prism, progress: number, strength: number) => {
    updateLights(facets, lights, mode, progress);
    const color = reflections[mode];
    for (let p = 0, j = 0; p < positions.length; p++, j += 4) {
      const k = positions[p], light = pixels[j];
      const bevel = pixels[j + 1], edge = pixels[j + 2];
      const white = lights[light] * (color.white + .48 * bevel);
      const shine = lights[light + 1] * bevel;
      const spark = Math.min(1.36, shine * (.57 + 1.06 * shine));
      const retain = 1 - color.exchange * clamp(lights[light + 2] * edge) * (1 - .80 * clamp(spark));
      const a = pixels[j + 3] * strength;
      for (let c = 0; c < 3; c++) {
        const value = base[3 * p + c];
        const energy = lights[light + 3 + c] * edge + color.pin[c] * spark;
        const lit = litChannel(value * retain, white, energy);
        data[k + c] = value + a * (lit - value);
      }
    }
  };
}
