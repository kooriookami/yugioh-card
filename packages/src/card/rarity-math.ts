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
const steps = 4096;
const width = .0782;
// 纸面直接使用白光峰值，膜层在写入色表时还会乘以 gain。
const whitePeak = .20;
export const filmPeakBeforeGain = whitePeak / gain;
// 柔光补偿和环境光淡出共用固定的参考曲线，独立于表面白光的峰值。
const referencePeak = .28;
const direct = new Float32Array(steps);
const halo = new Float32Array(steps);
const diffuse = new Float32Array(steps);
const fill = new Float32Array(steps);
const ambient = new Float32Array(steps);
const sample = (phase: number) => Math.round(phase * steps) & (steps - 1);

let fillPeak = 0;
for (let i = 0; i < steps; i++) {
  const d = Math.min(i, steps - i) / steps;
  const main = spot(d, width) * (1 - smooth(.13872, .19176, d));
  const broad = spot(d, 3.6 * width) * (1 - smooth(.33, .5, d));
  // 只补主光之外的亮度。按剩余透光量归一化，避免中心重复涂白。
  const remaining = (1 - main) / (1 - referencePeak * main);
  direct[i] = main;
  halo[i] = .07 * spot(d, 1.8 * width) * remaining;
  diffuse[i] = .035 * broad * remaining;
  fill[i] = (1 - main) * broad;
  fillPeak = Math.max(fillPeak, fill[i]);
  ambient[i] = .08 * (1 - smooth(.005, referencePeak, referencePeak * main));
}
for (let i = 0; i < steps; i++) fill[i] *= .12 / fillPeak;

export const whiteBand = (phase: number) => direct[sample(phase)];
export const filmLight = whiteBand;
export const textureFill = (phase: number) => fill[sample(phase)];
export function textureLight(phase: number) {
  const i = sample(phase);
  return direct[i] + fill[i];
}
export const ambientLight = (phase: number) => ambient[sample(phase)];
export function softWhite(phase: number, haloScale = .8, diffuseScale = .71) {
  const i = sample(phase);
  return haloScale * halo[i] + diffuseScale * diffuse[i];
}
export function paperWhite(phase: number) {
  const main = whiteBand(phase);
  return whitePeak * main + (1 - referencePeak * main) * softWhite(phase, 1, 1);
}
export const filmWhite = (phase: number) => filmPeakBeforeGain * whiteBand(phase) + softWhite(phase);

// 环境光只沿现有膜纹调制。按普通透明叠色计算，保留已饱和的亮部。
export function addAmbient(table: Uint8ClampedArray, k: number, amount: number) {
  if (amount < .5 / 255) return;
  const alpha = table[k + 3] * (1 - amount) + 255 * amount;
  const mix = 255 * amount / alpha;
  for (let c = k; c < k + 3; c++) table[c] += (255 - table[c]) * mix;
  table[k + 3] = alpha;
}

// 给预乘 RGB 和 Alpha 增加等量白光，保留色道差。颜色表仍存直通色。
export function addFilmWhite(table: Uint8ClampedArray, k: number, white: number) {
  if (white < .5 / (255 * gain)) return;
  const alpha = table[k + 3];
  if (alpha === 255) return;
  const extra = Math.min(255 - alpha, Math.round(255 * gain * white));
  const ratio = extra / (alpha + extra);
  for (let c = k; c < k + 3; c++) table[c] += (255 - table[c]) * ratio;
  table[k + 3] = alpha + extra;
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

// 纸面和方块图案的画布渐变使用设计单位。还原宽高比后，光轴向右下约 23°。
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
  millennium?: boolean;
  // 全息卡图占据表头，每个采样点使用三个相邻表项。金属框只取一项。
  hologramEntries?: number;
}

export interface Film extends LightTable {
  index(x: number, y: number, rim: boolean, slope: number): number;
}

// CPU 的线性查色表同时是一张 WebGL 纹理。末行补齐。
export function palette(columns: number, entries: number) {
  const rows = Math.ceil(entries / columns);
  return { columns, table: new Uint8ClampedArray(columns * rows * 4) };
}

// 每行表示一个完整的光照周期。列数是 2 的幂，流光只平移预先计算的各行。
export function rollingPalette(steps: number, curves: Uint32Array, covered = curves): LightTable {
  const lut = palette(steps, curves.length);
  const colours = new Uint32Array(lut.table.buffer);
  return {
    ...lut,
    illuminate(progress, exposed = true) {
      const source = exposed ? curves : covered;
      const tick = Math.round(progress * steps) & (steps - 1);
      for (let start = 0; start < colours.length; start += steps) {
        colours.set(source.subarray(start + steps - tick, start + steps), start);
        colours.set(source.subarray(start, start + steps - tick), start + tick);
      }
    },
  };
}
