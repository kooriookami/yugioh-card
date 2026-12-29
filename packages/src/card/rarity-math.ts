import { cosine } from './foil-math.ts';

export const gain = 0.85;
export const front = 0.387;
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const cycle = (x: number) => x - Math.floor(x + .5);
// 归一化距离超过 4 后光强低于 1/65536。
const profile = new Float32Array(16385);
for (let i = 0; i < profile.length; i++) profile[i] = 2 ** -((i / 4096) ** 2);
export const spot = (x: number, width: number) => profile[Math.min(16384, Math.floor(Math.abs(cycle(x)) * 4096 / width + .5))];

// 一个周期只有一道宽光。由同一光位预计算纸面、表膜和刻纹的入射量，动画时只平移表项。
export const steps = 4096;
export const beamWidth = .0782;
// 闪膜的白光峰值。裸露纸面单独使用平滑的宽光曲线。
export const whitePeak = .20;
// 柔光补偿和环境光淡出共用固定的参考曲线，独立于表面白光的峰值。
const referencePeak = .28;
const direct = new Float32Array(steps);
const halo = new Float32Array(steps);
const diffuse = new Float32Array(steps);
const fill = new Float32Array(steps);
const ambient = new Float32Array(steps);

// 周期表的长度都为 2 的幂。先按各自精度取整，再将负相位和周期末尾折回表内。
export const phaseIndex = (phase: number, count = steps) => Math.round(phase * count) & (count - 1);

let fillPeak = 0;
for (let i = 0; i < steps; i++) {
  const d = Math.min(i, steps - i) / steps;
  const main = spot(d, beamWidth) * (1 - smooth(.13872, .19176, d));
  const broad = spot(d, 3.6 * beamWidth) * (1 - smooth(.33, .5, d));
  // 只补主光之外的亮度。按剩余透光量归一化，避免中心重复涂白。
  const remaining = (1 - main) / (1 - referencePeak * main);
  direct[i] = main;
  halo[i] = .07 * spot(d, 1.8 * beamWidth) * remaining;
  diffuse[i] = .035 * broad * remaining;
  fill[i] = (1 - main) * broad;
  fillPeak = Math.max(fillPeak, fill[i]);
  ambient[i] = .08 * (1 - smooth(.005, referencePeak, referencePeak * main));
}
for (let i = 0; i < steps; i++) fill[i] *= .12 / fillPeak;

export const whiteBand = (phase: number) => direct[phaseIndex(phase)];
export const textureFill = (phase: number) => fill[phaseIndex(phase)];
// 纸面只接收一道宽光和漫反射。漫反射在主光中心为零，最亮处取 12% 的八分之一。
export function paperWhite(phase: number) {
  const i = phaseIndex(phase);
  return .135 * direct[i] + .125 * fill[i];
}
export function textureLight(phase: number) {
  const i = phaseIndex(phase);
  return direct[i] + fill[i];
}
export const ambientLight = (phase: number) => ambient[phaseIndex(phase)];
export function softWhite(phase: number, haloScale = .8, diffuseScale = .71) {
  const i = phaseIndex(phase);
  return haloScale * halo[i] + diffuseScale * diffuse[i];
}

// RGB 波长用微米，分光系数用周期/微米。两者相乘得到色峰在光照周期中的偏移。
export const wavelengths = [.645, .532, .450] as const;
export const diffractionPitch = {
  rainbow: .259, facet: .162, cross: .138, hologram: .286, edge: .218, millennium: .245,
} as const;
export const spectralWidth = (greenWidth: number, channel: number) => greenWidth * wavelengths[channel] / wavelengths[1];
export const crossScale = 100;
export const patternScale = 128;

// 斜纹、圆点和碎片之间的空隙只保留这部分公共白光。刻面倾角不能移动白光。
export const gapWhite = .14;
type PeakPower = 3.5 | 4 | 5;
export function diffractionPeak(beam: number, power: PeakPower) {
  const squared = beam * beam;
  return whitePeak * squared * (power === 3.5 ? beam * Math.sqrt(beam) : power === 5 ? squared * beam : squared);
}
export const diffractionShoulder = (d: number) => .32 * gain * softWhite(d);
export const diffractionWhite = (d: number, beam: number, power: PeakPower) =>
  diffractionPeak(beam, power) + diffractionShoulder(d);
export const diffractionOrder = (incidence: number, pitch: number, channel: number, width: number) =>
  spot(incidence - pitch * wavelengths[channel], width);

// 逐色道从原反射中扣除一部分能量，再加上该色道的分光峰。十字纹按三色最大峰统一扣减。
export const diffractionLoss = {
  hologram: .32, rainbow: .34, rush: .37,
  dot: .61, shard: .62, relief: .64, cross: .79,
} as const;
export const diffractionEnergy = (base: number, peak: number, order: number, loss: number) =>
  base * (1 - loss * order) + peak * order;

// 色光按能量合成。白光只占用剩余亮度，暗部和亮部均保留原色差。
export const stockAttenuation = .18;
export function litChannel(stock: number, white: number, energy: number) {
  const paper = stock + (255 - stock) * white;
  const ray = energy * (255 - stockAttenuation * stock);
  return Math.min(255, Math.sqrt(paper * paper + ray * ray));
}

// 方块和千年膜按底色亮度衰减，最暗处保留相同比例的纹理反射。
export const inkThreshold = 120;
export const inkFloor = .30;
export function inkProtection(pixels: Uint8ClampedArray, k: number) {
  const level = pixels[k] + 2 * pixels[k + 1] + pixels[k + 2];
  return inkFloor + (1 - inkFloor) * Math.min(1, level / inkThreshold);
}

// 环境光只沿现有膜纹调制。按普通透明叠色计算，保留已饱和的亮部。
export function addAmbient(table: Uint8ClampedArray, k: number, amount: number) {
  if (amount < .5 / 255) return;
  const alpha = table[k + 3] * (1 - amount) + 255 * amount;
  const mix = 255 * amount / alpha;
  for (let c = k; c < k + 3; c++) table[c] += (255 - table[c]) * mix;
  table[k + 3] = alpha;
}

// 全息分光在同一张强度表中按 1/1024 采样。
export const bell = (x: number) => profile[4 * Math.min(4096, Math.floor(Math.abs(x) * 1024 + .5))];

// 主光在整卡宽、高方向各跨过的周期数。所有材质都从同一个平面光位取样。
export const lightScale = .68;
const spanX = .525 * lightScale, spanY = .32 * lightScale;
export function lightLane(u: number, v: number) {
  return spanX * u + spanY * v + front + (.061 - front) * lightScale;
}

// 在受光区保留原来的分光间距，远离主光后平滑过渡到整数圈，使首尾颜色相接。
export function spectralPhase(phase: number, frequency: number) {
  const d = cycle(phase), turns = frequency / lightScale;
  return d * (turns + (Math.round(turns) - turns) * smooth(.32, .5, Math.abs(d)));
}

// 按卡面宽高换算设计坐标上的光位变化率和单位方向，标准卡面向右下约 23°。
export function lightAxis(width: number, height: number) {
  const dx = spanX / width, dy = spanY / height;
  const rate = Math.hypot(dx, dy);
  return { x: dx / rate, y: dy / rate, rate };
}

export function smooth(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// 分光曲线的指数由材质决定。相位查表避免动画中逐色道重复计算幂。
export function makeSpectrum(power: number, minimum = 0) {
  const values = new Float32Array(16384);
  for (let i = 0; i < values.length; i++) {
    const wave = .5 + .5 * cosine(2 * Math.PI * i / values.length);
    values[i] = minimum + (1 - minimum) * wave ** power;
  }
  return (phase: number) => values[Math.floor(phase * values.length + .5) & (values.length - 1)];
}

export interface LightTable {
  table: Uint8ClampedArray;
  columns: number;
  // 叠膜时只在最外层绘制公共白光。
  illuminate(progress: number, exposed?: boolean): void;
  dualReflection?: boolean;
  // 分光表的 RGB 存反射能量，第四通道存中性光。金属框仍为普通 RGBA。
  diffraction?: 'cross' | 'rainbow' | 'pattern' | 'rush';
  millennium?: boolean;
  // 全息卡图占据表头，每个采样点使用三个相邻表项。金属框只取一项。
  hologramEntries?: number;
}

export type FilmMap = Uint16Array | Uint32Array;

// 单索引切面在写入前按可寻址表项的上界选位宽。双层压纹和复合标记始终用 32 位。
export function facetMap(pixels: number, entries: number): FilmMap {
  return entries <= 65536 ? new Uint16Array(pixels) : new Uint32Array(pixels);
}

export interface Film extends LightTable {
  // 碎片生成几何时已填好索引，可直接用于合成。
  indices?: FilmMap;
  index(x: number, y: number, rim: boolean, slope: number): number;
}

// CPU 的线性查色表同时是一张 WebGL 纹理。末行补齐。
export function palette(columns: number, entries: number) {
  const rows = Math.ceil(entries / columns);
  return { columns, table: new Uint8ClampedArray(columns * rows * 4) };
}

// 每行表示一个完整的光照周期。列数是 2 的幂，流光只平移预先计算的各行。
export function rollingPalette(steps: number, curves: Uint32Array, coveredLastRow?: Uint32Array): LightTable {
  const lut = palette(steps, curves.length);
  const colours = new Uint32Array(lut.table.buffer);
  return {
    ...lut,
    illuminate(progress, exposed = true) {
      const tick = phaseIndex(progress, steps);
      for (let start = 0; start < colours.length; start += steps) {
        const covered = !exposed && coveredLastRow && start + steps === colours.length;
        const source = covered ? coveredLastRow : curves;
        const from = covered ? 0 : start;
        colours.set(source.subarray(from + steps - tick, from + steps), start);
        colours.set(source.subarray(from, from + steps - tick), start + tick);
      }
    },
  };
}
