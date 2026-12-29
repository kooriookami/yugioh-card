import { cosine, noise } from './foil-math.ts';
import { diagonal } from './rarity-diagonal.ts';
import { hologram } from './rarity-hologram.ts';
import {
  addAmbient, addFilmWhite, ambientLight, clamp, cycle, diffractionOrder, diffractionWhite, filmWhite, front, gain,
  lightLane, palette, patternScale, smooth, spectralPhase, spot, textureFill, whiteBand, type Film,
} from './rarity-math.ts';
import { materialFor, polishedFrame } from './rarity-metal.ts';
import { parallel } from './rarity-parallel.ts';
import { rainbowFilm, rainbowSpread } from './rarity-rainbow.ts';
import { facetSpectrum, shards } from './rarity-shards.ts';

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

// 十字膜下的彩虹底膜独立取色。高 24 位存底膜表项，低 8 位存独立的可见度。
export function makeRainbowBase(width: number, height: number, strength: number) {
  const film = facetFilm('base', width, height);
  const map = new Uint32Array(width * height);
  return {
    film, map, strength,
    cover(x: number, y: number, coverage: number) {
      const alpha = Math.round(coverage);
      map[y * width + x] = alpha ? (film.index(x + .5, y + .5, false, 0) << 8) | alpha : 0;
    },
  };
}

export function makeFilm(mode: Exclude<Rarity, 'square' | 'millennium' | 'utr' | 'cr'>, width: number, height: number,
  { pendulum = false, map }: { pendulum?: boolean; map?: Uint32Array } = {}): Film {
  const material = materialFor(mode);
  if (material?.film === 'cross') return parallel(width, height, material, pendulum);
  const frame = material?.frame ? polishedFrame(width, height, material.frame) : null;
  if (material?.film === 'rainbow' && !material.artworkRelief) return rainbowFilm(width, height, frame);
  if (material?.film === 'diagonal' && frame) return diagonal(width, height, frame);
  if (material?.film === 'hologram' && frame) return hologram(width, height, frame);
  if (mode === 'shard') return shards(width, height, map);

  if (mode === 'dot' || mode === 'rr') return facetFilm(mode, width, height);
  throw new Error(`Missing film for ${mode}`);
}

interface Cell {
  u: number;
  a: number;
  b: number;
  c: number;
  block: number;
  lane: number;
  glint: number;
  dot: number;
  used: number;
}

// 三种膜共用固定切面网格。光位在切面中心取样，只有局部的分光角度随图案变化。
function facetFilm(mode: 'base' | 'rr' | 'dot', width: number, height: number): Film {
  const dots = mode === 'dot';
  const relief = mode === 'rr';
  const pitchX = dots ? 20.7 : 8, pitchY = dots ? 22.2 : 8;
  const cols = Math.ceil((width + 4) / pitchX) + 2;
  const rows = Math.ceil((height + 1) / pitchY);
  const count = dots ? facet.length : relief ? 9 * 2 : 1;
  const lut = palette(relief ? 1024 : cols * count, cols * rows * count);
  const { table } = lut;
  const cells: Cell[] = Array.from({ length: cols * rows }, (_, i) => {
    const x = i % cols - 1, y = Math.floor(i / cols);
    const u = (x + .5) * pitchX / width, v = (y + .5) * pitchY / height;
    const a = noise(x, y, 13), b = noise(x, y, 31), c = noise(x, y, 97);
    const block = noise(x >> 2, Math.floor(y / 3), 73);
    const hue = .072 * (c - .5) + .067 * (block - .5);
    return {
      u, a, b, c, block, lane: lightLane(u, v),
      glint: .75 + hue + .42 * (a - .5),
      dot: smooth(.45, .62, a * .59 + .41 * block),
      used: 0,
    };
  });

  function index(x: number, y: number, _rim: boolean, slope: number) {
    const qy = (y + 1) / pitchY;
    const row = Math.floor(qy);
    const qx = (x + 4) / pitchX + ((row % 2) - .5) * (dots ? .36 : .125);
    const col = Math.floor(qx);
    const i = row * cols + col + 1;
    const cell = cells[i];
    const base = i * count;
    if (relief) {
      // 只更新该切面实际使用的浮雕坡度。
      const level = Math.round(8 * clamp(.5 + .85 * slope));
      cell.used |= 1 << level;
      return base + 2 * level;
    }
    cell.used = 1;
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

  function illuminate(progress: number, exposed = true) {
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (!cell.used) continue;
      const k = 4 * i * count, d = cycle(cell.lane - front - progress);
      if (dots) lightDot(table, k, cell, d, exposed);
      else if (relief) lightRush(table, k, cell, d, exposed);
      else lightBase(table, k, cell.u, d, exposed);
    }
  }

  const diffraction = dots ? 'pattern' : relief ? 'rush' : undefined;
  return { ...lut, index, illuminate, diffraction };
}

// 十字膜下的彩虹底色使用独立的直通色和透明度，分光由上层十字膜负责。
function lightBase(table: Uint8ClampedArray, k: number, u: number, d: number, exposed: boolean) {
  const body = whiteBand(d), strip = body * body;
  const sheen = .104 * strip + .032 * body;
  const rainbow = .71 * (.54 * body + .13 * strip + .67 * textureFill(d));
  const hue = .40 + spectralPhase(d, 2) + .10 * body;
  const tint = .094 + spectralPhase(d, 3);
  const alpha = sheen + (.017 * body + .052 * (1 - body) + .83 * rainbow);
  const scale = 255 / Math.max(.0001, alpha);
  for (let c = 0; c < 3; c++) {
    const shift = c === 0 ? 0 : c === 1 ? -1 / 3 : 1 / 3;
    const pearl = c === 0 ? 1 - .17 * u : c === 1 ? .965 - .015 * u : .89 + .11 * u;
    const film = spectrum(tint + shift) * (.87 - .25 * strip) + pearl * (.13 + .25 * strip);
    table[k + c] = scale * (sheen * .83 * pearl + sheen * .17 * spectrum(hue + shift) + rainbow * film);
  }
  table[k + 3] = 255 * gain * alpha;
  if (exposed) {
    addFilmWhite(table, k, filmWhite(d));
    addAmbient(table, k, ambientLight(d) * .62);
  }
}

function lightDot(table: Uint8ClampedArray, start: number, cell: Cell, d: number, exposed: boolean) {
  const { a, b, c, block, dot } = cell;
  const beam = whiteBand(d), sun = beam + textureFill(d);
  const white = exposed ? diffractionWhite(d, beam, 4) : 0;
  const ambient = exposed ? ambientLight(d) : 0;
  const shift = .34 * (a - .5) + .15 * (block - .5);
  const hit = spot(d + shift, .043), echo = spot(d + .125 + .27 * (c - .5), .026);
  const energy = dot * (.017 + sun * (.53 + .57 * hit + .45 * echo));
  const hue = cell.glint + spectralPhase(d, 2);
  const pitch = .000162 * (1 + .14 * (b - .5) + .10 * (block - .5));
  const tilt = .46 * shift + .029 * (c - .5);
  // 空隙只留白光，外缘到圆心按弧面倾角逐级分光。
  table[start + 3] = 255 * .14 * white;
  for (let j = 1; j < facet.length; j++) {
    const k = start + 4 * j, f = facet[j];
    const incidence = Math.abs(cycle(d + tilt + .011 * (1 - f)));
    const strength = energy * f, room = ambient * f * (.30 + .62 * dot);
    const flash = f * (.22 + .78 * dot) * (.15 + .93 * sun + .21 * hit);
    table[k + 3] = 255 * (white * (.14 + .86 * f * f) + room * .34);
    for (let channel = 0; channel < 3; channel++) {
      const band = diffractionOrder(incidence, pitch, channel, .012 + .006 * b);
      const tint = facetSpectrum(hue - channel / 3);
      const base = strength * (.17 + .80 * tint) + room * (.32 + .75 * tint);
      table[k + channel] = patternScale * (base * (1 - .61 * band) + flash * band);
    }
  }
}

function lightRush(table: Uint8ClampedArray, start: number, cell: Cell, d: number, exposed: boolean) {
  const beam = whiteBand(d), fill = textureFill(d);
  const white = exposed ? diffractionWhite(d, beam, 3.5) : 0;
  const room = exposed ? .62 * ambientLight(d) : 0;
  const tilt = .005 * (cell.block - .5);
  const background = .165 * beam + .56 * fill + 1.16 * room;
  const pitch = .000256 * (1 + .039 * (cell.u - .5) + .017 * (cell.c - .5));
  for (let j = 0; j < 9; j++) {
    if (!(cell.used & (1 << j))) continue;
    const slope = (j - 4) * .25, k = start + 8 * j;
    const q = cycle(d - tilt - .062 * slope);
    const ledge = spot(q, .047), step = spot(q - .017, .023);
    const hue = .094 + spectralPhase(q, 3);
    const energy = (.267 + .44 * beam + .74 * fill) * (.9 + .27 * slope) * (q < 0 ? 1 : .71);
    const raised = Math.max(0, slope), recessed = Math.max(0, -slope);
    for (let c = 0; c < 3; c++) {
      const band = diffractionOrder(Math.abs(q) + .069, pitch, c, rainbowSpread[c]);
      const tint = facetSpectrum(hue - c / 3);
      table[k + c] = patternScale * (background * tint * (1 - .37 * band) + energy * band + .17 * ledge * raised);
    }
    table[k + 3] = 255 * (white * (1 - .51 * recessed) + .15 * room + raised * (.054 + .26 * ledge + .1 * step));
    // 相邻表项另存背光面的衰减，在叠加反射能量之前按原图的亮度压暗。
    table[k + 4] = 255 * recessed * (.068 + .214 * beam + .114 * ledge);
  }
}
