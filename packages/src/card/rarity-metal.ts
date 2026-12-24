import { cosine, noise } from './foil-math.ts';
import type { Rarity } from './rarity-light.ts';
import { clamp, front, gain, lightLane, makeSpectrum, spot } from './rarity-math.ts';

// 纹理与覆盖范围独立选择。共用的十字膜按各卡种的实际版式裁切。
export interface Material {
  frame: 'gold' | 'silver' | null;
  effect?: 'bronze';
  film: 'cross' | 'warm' | 'hologram';
  scope: 'whole' | 'body' | 'artwork';
  iconMetal: 'neutral' | 'warm' | null;
}

const materials: Partial<Record<Rarity, Material>> = {
  ser: { frame: null, film: 'cross', scope: 'artwork', iconMetal: 'neutral' },
  pser: { frame: 'silver', effect: 'bronze', film: 'cross', scope: 'body', iconMetal: 'neutral' },
  gser: { frame: 'gold', film: 'cross', scope: 'body', iconMetal: 'neutral' },
  gr: { frame: 'gold', film: 'warm', scope: 'body', iconMetal: 'warm' },
  hr: { frame: 'silver', film: 'hologram', scope: 'body', iconMetal: 'neutral' },
  npr: { frame: null, film: 'cross', scope: 'whole', iconMetal: null },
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

const steps = 4096;
const mask = steps - 1;
const tint = makeSpectrum(1.85);
const cos = (phase: number) => cosine(2 * Math.PI * phase);

// 光滑面与碎纹面共用这条金属反射曲线。只计算一个周期，动画时平移查表。
function metalCurve(gold: boolean) {
  const fields = new Float32Array(steps * 7);
  for (let i = 0; i < steps; i++) {
    const d = i / steps, k = i * 7;
    const main = spot(d, .153), stripe = spot(d - .008, .049), rim = spot(d - .006, .015);
    const pre = spot(d + .117, .039), back = spot(d - .426, .064);
    const shine = .27 * main + .43 * stripe + .19 * rim + .24 * pre + .24 * back;
    const satin = .49 + .13 * cos(2 * d - .10) + .09 * cos(3 * d - .33) + .052 * cos(6 * d - .12) + .41 * shine;
    const cold = spot(d + .06, .041) + .72 * spot(d - .46, .073);
    const warm = spot(d - .121, .071) + .50 * spot(d + .37, .098);
    fields[k] = gold ? 102 + 153 * satin + 21 * shine : 60 + 150 * satin + 23 * shine + 12 * warm;
    fields[k + 1] = gold ? 65 + 140 * satin + 26 * shine : 73 + 146 * satin + 22 * shine + 5 * cold;
    fields[k + 2] = gold ? 9 + 44 * satin + 75 * shine ** 2 : 93 + 136 * satin + 17 * shine + 10 * cold - 10 * warm;
    fields[k + 3] = .075 + .78 * main + .23 * pre + .18 * back;
    const twin = spot(d - .056, .019) + .48 * spot(d - .088, .012) + .57 * spot(d + .102, .021) + .27 * spot(d - .45, .022);
    fields[k + 4] = .28 * main + .11 * back + .95 * rim + .82 * twin + .09;
    fields[k + 5] = spot(d - .025, .008) + .56 * spot(d + .091, .007) + .65 * spot(d - .119, .007) + .36 * spot(d - .419, .007);
    fields[k + 6] = spot(d, .026);
  }
  return fields;
}

const gold = metalCurve(true), silver = metalCurve(false);

export function polishedFrame(w: number, h: number, colour: NonNullable<Material['frame']>) {
  const fields = colour === 'gold' ? gold : silver;
  return {
    count: steps,
    index: (x: number, y: number) => Math.round((lightLane(x / w, y / h) - front) * steps) & mask,
    illuminate(table: Uint8ClampedArray, offset: number, progress: number) {
      const tick = Math.round(steps * progress);
      for (let i = 0; i < steps; i++) {
        const j = ((i - tick) & mask) * 7, k = (offset + i) * 4;
        const heat = gain * (.34 * fields[j + 3] + .29 * fields[j + 4] + .51 * fields[j + 5]);
        for (let c = 0; c < 3; c++) {
          const base = fields[j + c];
          table[k + c] = base + heat * (255 - base) * (c === 2 && colour === 'gold' ? .8 : 1);
        }
        table[k + 3] = 255;
      }
    },
  };
}

// 一道竖槽的肩部、槽心与碎点按同一亮带分光，再覆上与相邻卡面连续的十字膜。
export function engrave(table: Uint8ClampedArray, dest: number, source: number, metal: 'gold' | 'silver' | 'bronze',
  phase: number, focus: number, hue: number, hair: number, core: number, speck: number, coat: number) {
  const bronze = metal === 'bronze', yellow = metal !== 'silver';
  const fields = yellow ? gold : silver;
  const k = (Math.round(steps * phase) & mask) * 7;
  const face = fields[k + 3], beam = fields[k + 4], flare = fields[k + 5];
  const streak = fields[(Math.round(steps * (phase + focus)) & mask) * 7 + 6];
  const glint = speck * (.40 + .55 * face + 1.66 * streak) + core * streak * .48;
  const shine = gain * (glint * 219 + core * beam * 29 + beam * 8 + flare * (21 + 81 * hair));
  const power = gain * ((.10 + .22 * face + .68 * beam + .82 * flare) * hair + .79 * core * streak + .44 * glint);
  const temper = bronze ? 1 - clamp(.50 * beam + .25 * flare + .35 * power) : 0;
  const band = (yellow ? .54 : .88) * (.29 + face) * (beam + .89 * flare);
  const mix = coat * table[source + 3] / 255;
  for (let c = 0; c < 3; c++) {
    const base = fields[k + c] - (c === 0 ? 61 : c === 1 ? 68 : 11) * temper;
    const wave = tint(hue + 2 * phase - c / 3);
    const colour = bronze ? (c === 0 ? 1 : c === 1 ? .61 + .33 * wave : .13 + .34 * wave) : wave;
    const rainbow = yellow ? (c === 0 ? 45 + 82 * colour : c === 1 ? 28 + 155 * colour : 11 + 132 * colour) : 18 + 165 * colour;
    const added = shine * (yellow && c === 2 ? .85 : 1) + power * rainbow;
    const reflected = (added * .80 + Math.min(1, power) * .22 * base) * (1 - .29 * base / 255);
    const etching = Math.min(.85, hair + speck) * ((yellow ? 23 : 31) + 17 * face) * (1 - colour);
    const value = base + (wave - .41) * (yellow ? 25 : 66) * band - etching
      + .43 * power * (colour - .5) * (yellow ? 154 : 214) + reflected;
    table[dest + c] = value + (table[source + c] - value) * mix;
  }
  table[dest + 3] = 255;
}
