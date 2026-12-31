import { ImageManager } from '#leafer';
import type { LightCanvas } from './light.ts';
import { cosine, sine } from './foil-math.ts';
import { writeDiffraction } from './rarity-diffraction.ts';
import {
  ambientLight, cycle, diffractionOrder, diffractionPeak, diffractionPitch, diffractionShoulder, front, gain, lightLane, lightScale,
  inkProtection, makeSpectrum, patternScale, phaseIndex, rollingPalette, spectralPhase, spot, steps, textureFill,
  whiteBand, whitePeak, type LightTable,
} from './rarity-math.ts';
import { filmSampling } from './rarity-presets.ts';
import { edgeSpectrum } from './rarity-squares.ts';

// 原色取样不含普通墨字，最亮的字形和闪点也要让底下的笔画透出来。
export const millenniumMix = {
  opacity: .82, inkScale: 224, inkBoost: .34,
  direct: .49, ambient: .67, sparkle: .49, pigment: .72, grain: .72,
} as const;
const mask = steps - 1;
let curves: Uint32Array | undefined;

// 三行依次存字形的分光与强度、同轴光照与闪点强度、细颗粒的分光。
function reflectionCurves() {
  const tint = makeSpectrum(1.65, .026), spark = edgeSpectrum();
  const table = new Uint8ClampedArray(steps * 3 * 4);
  for (let i = 0; i < steps; i++) {
    const d = cycle(i / steps), beam = whiteBand(d), direct = diffractionPeak(beam, 4);
    const halo = spot(d, .105 * lightScale), fill = textureFill(d);
    const hue = .408 - spectralPhase(d, 3.16);
    const k = i * 4, j = (steps + i) * 4;
    for (let c = 0; c < 3; c++) {
      const order = diffractionOrder(Math.abs(d) + .073, diffractionPitch.millennium, c, .016 - .0015 * c);
      const ray = (.92 - .52 * order) * tint(hue - c / 3) + order * (d < 0 ? 1.36 : 1.18);
      table[k + c] = patternScale * ray;
      table[j + steps * 4 + c] = patternScale * spark[k + c];
    }
    table[k + 3] = 255 * gain * (.012 + .25 * halo + .821 * beam + 1.071 * fill);
    table[j] = 255 * (direct + diffractionShoulder(d));
    table[j + 1] = 127.5 * gain * (.025 + .23 * halo + 1.253 * beam + 1.483 * fill);
    table[j + 2] = 255 * direct;
    table[j + 3] = 255 * ambientLight(d);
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
  for (let i = 0; i < filmSampling.millennium.grains; i++) {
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
export function millenniumPattern(scratch: LightCanvas, url: string, w: number, h: number) {
  const source = ImageManager.get({ url });
  const ctx = scratch.context;
  const { columnWidth: step, columns } = filmSampling.millennium;
  const period = columns * step;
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
  const lane = phaseIndex(lightLane(u, v) - front);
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
  tone[p] = millenniumMix.inkScale * surface * ink * (1 - .68 * l * l - .085 * l) * (.58 + .42 * Math.min(1, l * 6));
}

// 输出透明表膜。用底图补偿彩色反光的透光量，保留下面的印字和独立动画层。
export function reflectMillennium(rgba: Uint8ClampedArray, map: Uint32Array, coverage: Uint8ClampedArray,
  tone: Uint8ClampedArray, pixels: Uint8ClampedArray, table: Uint8ClampedArray) {
  for (let p = 0; p < map.length; p++) {
    if (!coverage[p]) continue;
    const k = p * 4, packed = map[p], lane = packed & mask;
    const j = (steps + lane) * 4;
    const gloss = table[j] * coverage[p] / (255 * 255);
    const mark = tone[p], dot = pixels[k + 3];
    if (!mark && !dot) {
      rgba[k] = rgba[k + 1] = rgba[k + 2] = 255;
      rgba[k + 3] = gloss * 255;
      continue;
    }
    // 只扩大字形自身的色相偏移，白光和受光强度仍取原光位。
    const local = (packed >>> 12) & mask;
    const hue = ((2 * local - lane) & mask) * 4;
    const micro = (lane + (packed >>> 24) - 128) & mask;
    const q = (2 * steps + micro) * 4;
    const protect = inkProtection(pixels, k);
    const ink = protect * mark / millenniumMix.inkScale * (1 + millenniumMix.inkBoost * (1 - mark / 255));
    const sparkle = protect * dot * table[(steps + micro) * 4 + 1] / (255 * 127.5);
    const inkWhite = millenniumMix.direct * table[j + 2] + millenniumMix.ambient * table[j + 3];
    const white = Math.min(whitePeak, gloss + ink * inkWhite / 255) + millenniumMix.sparkle * sparkle;
    const pigment = ink * (table[lane * 4 + 3] + millenniumMix.pigment * table[j + 3]) / (255 * patternScale);
    const spark = millenniumMix.grain * sparkle / patternScale;
    writeDiffraction(rgba, k, pixels, white,
      pigment * table[hue] + spark * table[q],
      pigment * table[hue + 1] + spark * table[q + 1],
      pigment * table[hue + 2] + spark * table[q + 2], 0, millenniumMix.opacity);
  }
}
