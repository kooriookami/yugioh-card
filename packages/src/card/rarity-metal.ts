import { noise } from './foil-math.ts';
import type { Rarity } from './rarity-light.ts';
import { front, gain, lightLane, litChannel, makeSpectrum, steps, whiteBand } from './rarity-math.ts';
import { makeSweepTable } from './smooth-light.ts';

type Metal = 'gold' | 'silver';

// 纹理与覆盖范围独立选择。共用的膜按各卡种的实际版式裁切。
export interface Material {
  frame: Metal | null;
  effect?: Metal | null;
  film: 'rainbow' | 'cross' | 'millennium' | 'diagonal' | 'hologram' | 'relief';
  scope: 'whole' | 'body' | 'artwork';
  rainbowBase?: number;
  artworkRelief?: boolean;
}

// 彩虹底膜只随 SR 的可见卡图和图标。扩大十字膜的范围不会扩大底膜。
const sr: Material = { frame: null, film: 'rainbow', scope: 'artwork' };
const ser: Material = { ...sr, film: 'cross', rainbowBase: .55 };

const materials: Partial<Record<Rarity, Material>> = {
  sr,
  ur: sr,
  utr: { frame: null, film: 'relief', scope: 'body' },
  cr: { frame: null, film: 'relief', scope: 'body' },
  gr: { ...sr, frame: 'gold' },
  rr: { ...sr, artworkRelief: true },
  ser,
  esr: { frame: 'silver', effect: null, film: 'diagonal', scope: 'body' },
  pser: { ...ser, frame: 'silver', effect: 'gold', scope: 'body' },
  gser: { ...ser, frame: 'gold', scope: 'body' },
  hr: { frame: 'silver', effect: null, film: 'hologram', scope: 'body' },
  cross: { frame: null, film: 'cross', scope: 'whole' },
  millennium: { frame: null, film: 'millennium', scope: 'whole' },
};

export function materialFor(mode: Rarity) {
  return materials[mode];
}

// 以整卡为原点采样底图的压边和微粒。金属经过光斑时保留原有明暗起伏。
export function frameRelief(x: number, y: number, w: number, h: number, edgeWidth: number, pendulum: boolean, slope: number) {
  let bevel = slope * 106;
  if (edgeWidth) {
    const d = Math.min(x, w - 1 - x, y, h - 1 - y);
    bevel = d === 0 ? 22 : d === 1 ? 10 : d === edgeWidth - 1 ? -34 : d === edgeWidth - 2 ? 18 : d === edgeWidth - 3 ? 9 : 0;
  } else if (!pendulum && y < 1490) {
    const d = Math.min(x - 149, w - 150 - x, y - 354, 1449 - y);
    bevel += (x < 170 || y < 375 ? 1 : -1) * (d === 0 ? 19 : d === 1 ? 12 : d > 17 ? -8 : 0);
  }
  return 128 + Math.max(-125, Math.min(125, bevel + (noise(x, y, 143) - .5) * 8 + (noise(x, 12, 75) - .5) * 3));
}

const mask = steps - 1;
const tint = makeSpectrum(1.85);

const metals = {
  gold: {
    base: [171, 129, 29], white: .73, body: [.82, .614, .213], peak: [.895, .856, .859], shift: [.081, -.070, -.122],
    reflection: .54, groove: [.58, .81, .68],
  },
  silver: {
    base: [129, 140, 156], white: .85, body: [.67, .67, .666], peak: [.86, .849, .815], shift: [.104, -.009, -.128],
    reflection: .56, groove: [.89, .89, .89],
  },
} as const;

// 金属底保持不透明。叠加全卡膜时只去掉公共白光，保留金属自身的分光。
function metalCurves(colour: Metal) {
  const finish = metals[colour], light = makeSweepTable(finish, .027);
  const surface = new Float32Array(steps * 4), covered = new Float32Array(steps * 4);
  for (let k = 0; k < light.length; k += 4) {
    for (let c = 0; c < 3; c++) {
      const base = finish.base[c], energy = light[k + 1 + c];
      surface[k + c] = litChannel(base, light[k], energy);
      covered[k + c] = litChannel(base, 0, energy);
    }
    surface[k + 3] = covered[k + 3] = 255;
  }
  return { surface, covered };
}

const curves: Partial<Record<Metal, ReturnType<typeof metalCurves>>> = {};
function metalCurve(colour: Metal, exposed: boolean) {
  const pair = curves[colour] ??= metalCurves(colour);
  return exposed ? pair.surface : pair.covered;
}

export function polishedFrame(w: number, h: number, colour: Metal) {
  return {
    count: steps,
    index: (x: number, y: number) => Math.round((lightLane(x / w, y / h) - front) * steps) & mask,
    illuminate(table: Uint8ClampedArray, offset: number, progress: number, exposed = true) {
      const fields = metalCurve(colour, exposed);
      const tick = (Math.round(steps * progress) & mask) * 4;
      const split = fields.length - tick;
      table.set(fields.subarray(split), offset * 4);
      table.set(fields.subarray(0, split), offset * 4 + tick);
    },
  };
}

// 一道竖槽的肩部、槽心与碎点按同一亮带分光，再覆上与相邻卡面连续的十字膜。
export function engrave(table: Uint8ClampedArray, dest: number, source: number, metal: Metal,
  phase: number, focus: number, hue: number, hair: number, core: number, speck: number, coat: number, exposed: boolean) {
  const yellow = metal === 'gold';
  const finish = metals[metal], fields = metalCurve(metal, exposed);
  const k = (Math.round(steps * phase) & mask) * 4;
  const main = whiteBand(phase), rim = main * main;
  const face = .075 + .78 * main, beam = .09 + .73 * main + .43 * rim, flare = .98 * rim;
  const streak = whiteBand(phase + focus);
  const glint = speck * (.40 + .55 * face + 1.66 * streak) + core * streak * .48;
  const shine = gain * (glint * 219 + core * beam * 29 + beam * 8 + flare * (21 + 81 * hair));
  const power = gain * ((.10 + .22 * face + .68 * beam + .82 * flare) * hair + .79 * core * streak + .44 * glint);
  const band = (yellow ? .54 : .88) * (.29 + face) * (beam + .89 * flare);
  const mix = coat * table[source + 3] / 255;
  for (let c = 0; c < 3; c++) {
    // 先为刻槽和碎点的高光留出亮度，再按槽向逐色道合成。
    const base = finish.base[c] + (fields[k + c] - finish.base[c]) * finish.reflection;
    const colour = tint(hue + 2 * phase - c / 3);
    const etching = Math.min(.85, hair + speck) * ((yellow ? 23 : 31) + 17 * face) * (1 - colour);
    const trough = base + (colour - .41) * (yellow ? 23 : 55) * band - etching
      + .32 * power * (colour - .5) * (yellow ? 154 : 214);
    const ray = .84 * power * colour * finish.groove[c];
    const white = .68 * shine / 255 * (yellow && c === 2 ? .78 : 1);
    const value = litChannel(Math.max(0, trough), Math.min(.65, white), ray + .32 * white);
    table[dest + c] = value + (table[source + c] - value) * mix;
  }
  table[dest + 3] = 255;
}
