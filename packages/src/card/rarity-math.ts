import { cosine } from './foil-math.ts';

export const gain = 0.85;
export const front = 0.387;
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const cycle = (x: number) => x - Math.floor(x + .5);
// 归一化距离超过 4 后光强低于 1/65536。
const profile = new Float32Array(16385);
for (let i = 0; i < profile.length; i++) profile[i] = 2 ** -((i / 4096) ** 2);
export const spot = (x: number, width: number) => profile[Math.min(16384, Math.floor(Math.abs(cycle(x)) * 4096 / width + .5))];
// 全息分光在同一张强度表中按 1/1024 采样。
export const bell = (x: number) => profile[4 * Math.min(4096, Math.floor(Math.abs(x) * 1024 + .5))];

// 主光在整卡宽、高方向各跨过的周期数。所有材质都从同一个平面光位取样。
const spanX = .525, spanY = .32;
export function lightLane(u: number, v: number) {
  return spanX * u + spanY * v + .061;
}

// 纸面和方块闪的画布渐变使用设计单位。还原宽高比后，光轴向右下约 23°。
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
  illuminate(progress: number): void;
  dualReflection?: boolean;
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
