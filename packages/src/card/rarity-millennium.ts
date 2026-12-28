import { type Canvas, ImageManager } from 'leafer-unified';
import { cosine, sine } from './foil-math.ts';
import {
  addAmbient, ambientLight, cycle, filmLight, filmPeakBeforeGain, front, gain, lightLane, lightScale, makeSpectrum,
  rollingPalette, softWhite, spectralPhase, spot, textureFill, type LightTable,
} from './rarity-math.ts';

const steps = 4096;
const mask = steps - 1;
let curves: Uint32Array | undefined;

// 第一行存光谱和字形强度，第二行存透明膜白光与闪点。两行的峰值都在主光轴上。
function reflectionCurves() {
  const tint = makeSpectrum(1.18, .04);
  const table = new Uint8ClampedArray(steps * 2 * 4);
  // 透明膜的底光和光晕也在光轴上叠加，主光只补到公共峰值。
  const baseWhite = .005, haloWhite = .031;
  const beamWhite = filmPeakBeforeGain - baseWhite - haloWhite;
  for (let i = 0; i < steps; i++) {
    const d = cycle(i / steps);
    const beam = filmLight(d), halo = spot(d, .105 * lightScale), fill = textureFill(d);
    const white = .044 + .435 * beam + .055 * halo;
    const hue = .408 - spectralPhase(d, 3.16);
    const k = i * 4;
    for (let c = 0; c < 3; c++) {
      const colour = tint(hue - c / 3);
      table[k + c] = 255 * (white + (1 - white) * colour);
    }
    // 漫反射激活字形与细颗粒，环境光只留在第一行，透过字形自身的透明度显现。
    table[k + 3] = 255 * gain * (.011 + .25 * halo + .821 * beam + 1.071 * fill);
    addAmbient(table, k, ambientLight(d));
    // 透明膜的平均覆盖率约为一半。只在主光之外补偿微粒衰减，避免两侧比中心更亮。
    const soft = 2 * (1 - beam) * softWhite(d);
    table[k + steps * 4] = 255 * (gain * (baseWhite + haloWhite * halo + beamWhite * beam) + soft);
    table[k + steps * 4 + 1] = 127.5 * gain * (.045 + .23 * halo + 1.253 * beam + 1.483 * fill);
  }
  return new Uint32Array(table.buffer);
}

// 固定在卡纸上的微粒与分栏线各自取样，转动卡片时只改变亮度。
function scatter(pixels: Uint8ClampedArray, w: number, h: number) {
  let seed = 3245727;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 37600; i++) {
    const cx = w * random() - .5, cy = h * random() - .5;
    const f = random(), s = random(), ratio = .8 + .45 * random();
    const radius = .38 + 1.14 * s * s;
    const power = 255 * (.12 + .88 * f ** 3) * Math.min(1, radius * 1.6);
    for (let y = Math.max(0, Math.floor(cy - radius)); y < h && y <= cy + radius + 1; y++) {
      for (let x = Math.max(0, Math.floor(cx - radius)); x < w && x <= cx + radius + 1; x++) {
        const a = Math.min(1, radius + .63 - Math.hypot(x - cx, (y - cy) * ratio));
        const k = 4 * (y * w + x) + 3;
        pixels[k] = Math.max(pixels[k], a * power);
      }
    }
  }
}

// 七列为一个重复单元。取 SVG 的 alpha，复用暂存画布的另一通道记录闪点。
export function millenniumPattern(scratch: Canvas, url: string, w: number, h: number) {
  const source = ImageManager.get({ url });
  const ctx = scratch.context;
  const step = 197.5, period = 7 * step;
  try {
    ctx.clearRect(0, 0, w, h);
    for (let y = -208; y < h; y += period) {
      for (let x = 103 - 3 * step; x < w; x += period) {
        ctx.drawImage(source.view, x, y, period, period);
      }
    }
    const pixels = ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = pixels[i + 3];
      pixels[i + 3] = 0;
    }
    scatter(pixels, w, h);
    return pixels;
  } finally {
    ImageManager.recycle(source);
  }
}

export function millenniumTable(): LightTable {
  return { ...rollingPalette(steps, curves ??= reflectionCurves()), millennium: true };
}

// 低 12 位为共用光位，接下来 12 位只偏移色相，最高 8 位为细颗粒的局部相位差。
export function sampleMillennium(x: number, y: number, u: number, v: number, p: number, pattern: Uint8ClampedArray,
  pixels: Uint8ClampedArray, map: Uint32Array, coverage: Uint8ClampedArray, tone: Uint8ClampedArray) {
  const k = p * 4;
  const l = (.25 * pixels[k] + .60 * pixels[k + 1] + .15 * pixels[k + 2]) / 255;
  let hash = Math.imul(x, 2654435761) ^ Math.imul(y, 2246822519);
  hash = Math.imul(hash ^ (hash >>> 13), 1597334677);
  const noise = (hash >>> 0) / 4294967296;
  const lane = Math.round((lightLane(u, v) - front) * steps) & mask;
  u -= .5;
  const dispersion = Math.round(28 * sine(7 * u + 4.5 * v) + 11 * cosine(11 * u - 7 * v) + 4 * (noise - .5));
  const micro = Math.round(100 * (noise - .5));
  map[p] = lane | (((lane + dispersion) & mask) << 12) | ((micro + 128) << 24);
  pixels[k + 3] = pattern[k + 3];
  coverage[p] = 255 * (.35 + .65 * noise) * (.88 - .30 * l);
  if (!pattern[k]) return;
  const glyph = pattern[k] / 255 * (.81 + .31 * noise + .24 * Number(noise > .94));
  const edge = k >= 4 && k + 4 < pattern.length ? Math.abs(pattern[k + 4] - pattern[k - 4]) / 255 : 0;
  const surface = .91 + .09 * cosine(31 * u + 9 * v) * cosine(14 * v - 5 * u);
  const ink = Math.min(1.11, glyph * (.89 + .35 * (1 - glyph) + .29 * edge));
  tone[p] = 224 * surface * ink * (1 - .68 * l * l - .085 * l) * (.58 + .42 * Math.min(1, l * 6));
}

// 输出透明表膜。用底图补偿彩色反光的透光量，保留下面的印字和独立动画层。
export function reflectMillennium(rgba: Uint8ClampedArray, map: Uint32Array, coverage: Uint8ClampedArray,
  tone: Uint8ClampedArray, pixels: Uint8ClampedArray, table: Uint8ClampedArray) {
  for (let p = 0; p < map.length; p++) {
    if (!coverage[p]) continue;
    const k = p * 4, packed = map[p], lane = packed & mask;
    const j = ((packed >>> 12) & mask) * 4;
    const flash = (lane + (packed >>> 24) - 128) & mask;
    const sparkle = pixels[k + 3] * table[(steps + flash) * 4 + 1] / (255 * 127.5);
    const gloss = table[(steps + lane) * 4] * coverage[p] / (255 * 255) + .59 * sparkle;
    const colour = (tone[p] * table[lane * 4 + 3] / (224 * 255) + .32 * sparkle) * (1 - gloss);
    const alpha = gloss + colour;
    rgba[k + 3] = alpha * 255;
    if (!rgba[k + 3]) continue;
    const weight = colour / alpha;
    for (let c = 0; c < 3; c++) {
      rgba[k + c] = 255 + (table[j + c] + .31 * pixels[k + c] - 255) * weight;
    }
  }
}
