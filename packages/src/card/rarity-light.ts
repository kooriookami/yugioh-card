import { cosine, noise } from './foil-math.ts';
import { diagonal } from './rarity-diagonal.ts';
import { hologram } from './rarity-hologram.ts';
import {
  addAmbient, addFilmWhite, ambientLight, clamp, filmLight, filmWhite, front, gain, lightLane, palette, smooth,
  spectralPhase, spot, textureFill, type Film,
} from './rarity-math.ts';
import { materialFor, polishedFrame } from './rarity-metal.ts';
import { parallel } from './rarity-parallel.ts';
import { shards } from './rarity-shards.ts';

/** 镭射膜的固定切面与入射光。距离以卡面设计坐标表示，时间以一次单向循环表示。 */
export const ocgFilmRarities = ['sr', 'ur', 'utr', 'cr', 'ser', 'esr', 'pser', 'gr', 'gser', 'hr'] as const;
// N 和 R 共用纸面光，无需创建闪膜或分配覆盖率图。
export const ocgRarities = ['n', 'r', ...ocgFilmRarities] as const;
export const rushRarities = ['sr', 'rr', 'pser'] as const;
export const parallelFilms = ['cross', 'dot', 'shard', 'square', 'millennium'] as const;
export type Parallel = '' | typeof parallelFilms[number];
export type OcgRarity = '' | typeof ocgRarities[number];
export type Rarity = typeof ocgFilmRarities[number] | typeof rushRarities[number] | typeof parallelFilms[number];

/** 只从 parallel 读取全卡闪膜图案，空值或无效值不覆膜。 */
export function resolveParallel({ parallel }: { parallel?: Parallel }): Parallel {
  return parallelFilms.find(value => value === parallel) ?? '';
}

const tau = 2 * Math.PI;
function spectrum(t: number) {
  const c = .5 + .5 * cosine(tau * t);
  return .035 + .965 * c * c;
}

// 圆点图案的中心、肩部和外缘分别取样。
const facet = [0, .36, .76, 1];

// SR 的切面与十字膜的竖槽间距不同。高 24 位存 SR 表项，低 8 位存独立的可见度。
export function makeRainbowBase(width: number, height: number, strength: number) {
  const film = makeFilm('sr', width, height);
  const map = new Uint32Array(width * height);
  const { table } = film;
  return {
    film, map, strength,
    cover(x: number, y: number, coverage: number) {
      const alpha = Math.round(coverage);
      map[y * width + x] = alpha ? (film.index(x + .5, y + .5, false, 0) << 8) | alpha : 0;
    },
    // 十字膜在上。底膜只透过表膜未遮住的部分，输出仍是 ImageData 的非预乘颜色。
    blend(rgba: Uint8ClampedArray, k: number, sample: number) {
      const j = (sample >>> 8) * 4;
      const top = rgba[k + 3];
      const bottom = Math.round(table[j + 3] * (sample & 255) / 255) * strength * (1 - top / 255);
      if (!bottom) return;
      const ratio = bottom / (top + bottom);
      for (let c = 0; c < 3; c++) rgba[k + c] += (table[j + c] - rgba[k + c]) * ratio;
      rgba[k + 3] = top + bottom;
    },
  };
}

export function makeFilm(mode: Exclude<Rarity, 'square' | 'millennium' | 'utr' | 'cr'>, width: number, height: number,
  { pendulum = false, map }: { pendulum?: boolean; map?: Uint32Array } = {}): Film {
  const material = materialFor(mode);
  if (material?.film === 'cross') return parallel(width, height, material, pendulum);
  const frame = material?.frame ? polishedFrame(width, height, material.frame) : null;
  if (material?.film === 'diagonal' && frame) return diagonal(width, height, frame);
  if (material?.film === 'hologram' && frame) return hologram(width, height, frame);
  if (mode === 'shard') return shards(width, height, map);

  // 这里只处理平滑反光、超速浮雕与圆点。碎闪统一由 parallel 计算。
  const dots = mode === 'dot';
  const relief = material?.artworkRelief;
  const pitchX = dots ? 20.7 : 8, pitchY = dots ? 22.2 : 8;
  const cols = Math.ceil((width + 4) / pitchX) + 2;
  const rows = Math.ceil((height + 1) / pitchY);
  const count = dots ? facet.length : relief ? 9 : 1;
  const columns = cols * count;
  const frameStart = columns * rows;
  const { table } = palette(columns, frameStart + (frame?.count ?? 0));
  const cells = Array.from({ length: cols * rows }, (_, i) => {
    const x = i % cols - 1, y = Math.floor(i / cols);
    const u = (x + .5) * pitchX / width, v = (y + .5) * pitchY / height;
    const a = noise(x, y, 13), b = noise(x, y, 31), c = noise(x, y, 97);
    const block = noise(x >> 2, Math.floor(y / 3), 73);
    const hue = .072 * (c - .5) + .067 * (block - .5);
    return {
      u, a, b, c, block, lane: lightLane(u, v),
      glint: .75 + hue + .42 * (a - .5),
      dot: smooth(.45, .62, a * .59 + .41 * block),
      used: false,
    };
  });

  function index(x: number, y: number, rim: boolean, slope: number) {
    if (rim && frame) return frameStart + frame.index(x, y);
    const qy = (y + 1) / pitchY;
    const row = Math.floor(qy);
    const qx = (x + 4) / pitchX + ((row % 2) - .5) * (dots ? .36 : .125);
    const col = Math.floor(qx);
    const i = row * cols + col + 1;
    const cell = cells[i];
    const base = i * count;
    cell.used = true;
    if (relief) return base + Math.round(8 * clamp(.5 + .85 * slope));
    if (!dots) return base;
    const dx = qx - col - .5 + (cell.b - .5) * .118;
    const dy = qy - row - .5 + (cell.c - .5) * .118;
    const rx = Math.abs(dx + .087 * dy), ry = Math.abs(dy - .066 * dx);
    const d = Math.sqrt(rx * rx + ry * ry) * 1.31;
    if (d > .377) return base;
    if (d > .339) return base + 1;
    if (d > .292) return base + 2;
    return base + 3;
  }

  const pearl = new Float64Array(3), ray = new Float64Array(3), glint = new Float64Array(3);
  const film = new Float64Array(3);
  // 在各个切面的中心采样同一束光。光斑只向右下方推进，跨周期无需重新生成随机数。
  function illuminate(progress: number, exposed = true) {
    frame?.illuminate(table, frameStart, progress, exposed);
    const t = (progress + front) % 1;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (!cell.used) continue;
      const { u, a, c, block } = cell;
      const phase = cell.lane - t;
      const white = exposed ? filmWhite(phase) : 0;
      const ambient = exposed ? ambientLight(phase) : 0;
      const body = filmLight(phase), strip = body * body;
      const fill = textureFill(phase);
      const sheen = .104 * strip + .032 * body;
      const offset = i * count * 4;
      let patch = 0;
      if (dots) {
        const hit = spot(phase + .34 * (a - .5) + .15 * (block - .5), .043);
        const extra = spot(phase + .125 + .27 * (c - .5), .026);
        patch = cell.dot * (.022 + (body + fill) * (.403 + .33 * hit + .28 * extra));
      }
      const smoothFoil = .71 * (.54 * body + .13 * strip + .67 * fill);
      const dispersion = spectralPhase(phase, 2);
      const hue = .40 + dispersion + .10 * body;
      const tint = .094 + spectralPhase(phase, 3);
      for (let channel = 0; channel < 3; channel++) {
        const shift = channel === 0 ? 0 : channel === 1 ? -1 / 3 : 1 / 3;
        pearl[channel] = channel === 0 ? 1 - .17 * u : channel === 1 ? .965 - .015 * u : .89 + .11 * u;
        ray[channel] = spectrum(hue + shift);
        if (dots) glint[channel] = spectrum(cell.glint + dispersion + shift);
        else film[channel] = spectrum(tint + shift) * (.87 - .25 * strip) + pearl[channel] * (.13 + .25 * strip);
      }
      // 同一切面的反射系数由三个色道共用。一次求出各光源的权重，再混合成透明膜。
      for (let j = 0; j < count; j++) {
        const light = sheen * .17;
        let alpha = sheen, soft = sheen * .83;
        let sparkle = 0, rainbow = 0;
        if (dots) {
          const amount = patch * facet[j];
          sparkle = amount * .73;
          soft += amount * .27;
          alpha += amount;
        } else {
          const amount = relief ? .53 : 1;
          alpha += amount * (.017 * body + .052 * (1 - body) + .83 * smoothFoil);
          rainbow = amount * smoothFoil;
          if (relief) {
            const glaze = (.24 + .74 * body + .18 * strip) * ((j - 4) / 6.8);
            soft += Math.max(0, glaze) * .63;
            alpha += Math.abs(glaze) * .68;
          }
        }
        const k = offset + j * 4, scale = 255 / Math.max(.0001, alpha);
        for (let n = 0; n < 3; n++) {
          table[k + n] = scale * (soft * pearl[n] + light * ray[n] + sparkle * glint[n] + rainbow * film[n]);
        }
        table[k + 3] = 255 * gain * alpha;
        addFilmWhite(table, k, white);
        const pattern = dots ? facet[j] * (.64 + .36 * cell.dot) : .62;
        addAmbient(table, k, ambient * pattern);
      }
    }
  }

  return { index, illuminate, table, columns };
}
