import { makeSpectrum } from './rarity-math.ts';

// 按纹理模型取样。长度以卡片设计像素计，offset 和 stagger 用格数，刻纹角频率用弧度。
export const filmSampling = {
  rainbow: { size: 4, baseSize: 8 },
  hologram: { size: 5 },
  cross: { pitchX: 9.13, pitchY: 9.54, offsetX: .12, offsetY: .145, steps: 8192 },
  diagonal: { pitch: 19.55, segment: 11 },
  relief: {
    steps: 2048,
    utr: { grainPitch: 3.4, grooveFrequency: 1.19, ringFrequency: 48 },
    cr: { edgePitchX: 39, edgePitchY: 40, edgeFrequency: 1.68, grooveFrequency: 1.7 },
  },
  dot: { pitchX: 20.7, pitchY: 22.2, stagger: .36 },
  rr: { pitchX: 8, pitchY: 8, stagger: .125 },
  shard: { pitch: 102.2, jitter: .96, extraPoint: .11, gapSize: 23 },
  square: { columns: 8.02, outerHalfWidth: 5.3, middleHalfWidth: 2.275, innerHalfWidth: .70 },
  millennium: { columnWidth: 197.5, columns: 7, grains: 37600 },
} as const;

export type Spectrum = ReturnType<typeof makeSpectrum>;

// 每个模型只保留一张只读光谱表。创建膜层时取得取色函数，逐帧绘制直接调用。
function sharedSpectrum(power: number, minimum = 0) {
  let sample: Spectrum | undefined;
  return () => sample ??= makeSpectrum(power, minimum);
}

export const filmSpectra = {
  rainbow: sharedSpectrum(2.06, .015),
  silver: sharedSpectrum(2.05, .023), // 斜钻和全息
  facet: sharedSpectrum(2.13, .015), // 圆点、碎片和超速浮雕
  cross: sharedSpectrum(2.12, .028),
  metal: sharedSpectrum(1.85), // 十字纹的金属刻槽
} as const;
