import { noise, sine } from './foil-math.ts';
import {
  ambientLight, clamp, cycle, diffractionWhite, front, gapWhite, lightLane, palette, patternScale,
  phaseIndex, smooth, spot, steps, stockAttenuation, textureFill, wavelengths, whiteBand, type Film,
} from './rarity-math.ts';
import type { polishedFrame } from './rarity-metal.ts';
import { filmSampling, filmSpectra } from './rarity-presets.ts';

const { pitch, segment } = filmSampling.diagonal;

// 一组宽窄不等的衍射亮带扫过固定的斜槽。槽间的散点按各自的入射角闪亮。
function diffraction() {
  const bands = [
    [.014, .015, .96], [.079, .011, .74], [.162, .021, 1.09], [.272, .013, .83], [.405, .017, .97],
    [.505, .011, .61], [.628, .026, 1.12], [.767, .013, .76], [.842, .016, .92], [.932, .008, .50],
  ];
  const beam = new Float32Array(steps), spark = new Float32Array(steps);
  const positive = new Float32Array(steps * 3), negative = new Float32Array(steps * 3);
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    for (const [center, width, power] of bands) {
      beam[i] += power * (.86 * spot(t - center, width) + .21 * spot(t - center, width * .37));
      for (let c = 0; c < 3; c++) {
        const shift = (wavelengths[c] - wavelengths[1]) * (.045 + 4.5 * width);
        positive[3 * i + c] += power * spot(t - center - shift, .74 * width);
        negative[3 * i + c] += power * spot(t - center + shift, .74 * width);
      }
    }
    spark[i] = spot(t, .015) + .67 * spot(t - .29, .024) + .56 * spot(t + .293, .013);
  }
  return { beam, positive, negative, spark };
}

let curves: ReturnType<typeof diffraction> | undefined;

// 以 x+y 定位从左下向右上的刻线，沿线分段取光。最后两档分别是槽间与槽上的亮屑。
const profiles = [0, .26, .61, .91, 1.24, 0, .92];
export function diagonal(w: number, h: number, frame: ReturnType<typeof polishedFrame>): Film {
  const spectrum = filmSpectra.silver();
  const { beam, positive, negative, spark } = curves ??= diffraction();
  // 每行只存横跨卡面的斜槽，给首尾两条偏离中心的斜槽各留一格。
  const columns = Math.ceil((w + segment) / pitch) + 2;
  const stride = profiles.length, rimStart = columns * Math.ceil(h / segment) * stride;
  const lut = palette(columns * stride, rimStart * 2);
  const silver = new Uint8ClampedArray(frame.count * 4);
  const { table } = lut;
  const cells = Array.from({ length: rimStart / stride }, (_, i) => {
    const row = Math.floor(i / columns), line = Math.floor(row * segment / pitch) + i % columns;
    const y = (row + .5) * segment, x = line * pitch - y;
    const u = x / w, v = y / h, grain = noise(line, 0, 47) - .5;
    const axis = .40 * u + .585 * v + .011 * sine(3.32 * u + 2.14 * v + .28) + .01 * u * (u - v);
    return {
      lane: lightLane(u, v) - front, zone: axis - .01 + .004 * grain,
      hue: .734 - .885 * v - .08 * u + .039 * sine(8 * axis + 1.27) + .044 * grain,
      offset: .72 * (noise(line, row, 16) - .5), cut: 1 + .41 * grain,
      metal: frame.index(x, y) * 4, rim: false, used: false,
    };
  });

  function index(x: number, y: number, metal: boolean) {
    const px = Math.floor(x), py = Math.floor(y);
    const fine = noise(px, py, 19), grain = noise(px >> 1, py >> 1, 7);
    const across = (x + y + 1.35 * (fine - .5) + .93 * (grain - .5)) / pitch;
    const row = Math.floor(y / segment), line = Math.round(across);
    const i = row * columns + line - Math.floor(row * segment / pitch);
    const cell = cells[i];
    // 颗粒只微调槽宽和反光强度，槽心沿整条斜纹保持连续。
    const amount = (fine + grain) * .5;
    const width = .237 + .063 * (amount - .5);
    const fill = clamp(.5 + (width - Math.abs(across - line)) / .083);
    const strength = fill * cell.cut * (.66 + .48 * amount);
    const level = grain > .91 ? (fill > .5 ? 6 : 5) : Math.min(4, Math.round(strength * 3.3));
    cell.used = true;
    if (metal) cell.rim = true;
    return (metal ? rimStart : 0) + i * stride + level;
  }

  const lineColor = new Float32Array(3), fleckColor = new Float32Array(3);
  function illuminate(progress: number, exposed = true) {
    frame.illuminate(silver, 0, progress, exposed);
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (!cell.used) continue;
      const d = cycle(cell.lane - progress), band = phaseIndex(cell.zone - progress);
      const main = whiteBand(d), fill = textureFill(d);
      const room = exposed ? ambientLight(d) : 0;
      const white = exposed ? diffractionWhite(d, main, 5) : 0;
      // 斜槽的位置不动，跨过主光时平滑调换红、蓝色峰，周期边界回到同一色序。
      const flip = smooth(-.024, .024, d) * (1 - smooth(.38, .5, Math.abs(d)));
      const light = .025 + .44 * spot(d, .128) + .84 * main + 1.39 * fill;
      const fleck = light * (.057 + .14 * beam[band] + 1.34 * spark[phaseIndex(d + cell.offset)]);
      for (let c = 0; c < 3; c++) {
        const q = 3 * band + c, peak = negative[q] + flip * (positive[q] - negative[q]);
        const hue = cell.hue + progress - c / 3;
        lineColor[c] = (.018 + .43 * light * beam[band] + .32 * room) * spectrum(hue)
          + light * (.70 * peak + .12 * beam[band]);
        fleckColor[c] = fleck * (.11 + .97 * spectrum(hue + .52 * cell.offset));
      }
      for (let j = 0; j < stride; j++) {
        const k = 4 * (i * stride + j), rim = 4 * rimStart + k, width = profiles[j];
        const density = Math.min(1, width * width + (j >= 5 ? .52 : 0));
        for (let c = 0; c < 3; c++) {
          const energy = width * lineColor[c] + (j >= 5 ? fleckColor[c] : 0);
          table[k + c] = patternScale * energy;
          if (cell.rim) {
            const metal = silver[cell.metal + c], ray = energy * (232 - stockAttenuation * metal);
            table[rim + c] = Math.sqrt(metal * metal + ray * ray) + 130 * room * density;
          }
        }
        table[k + 3] = 255 * (white * (gapWhite + (1 - gapWhite) * density) + .64 * room * density);
        if (cell.rim) table[rim + 3] = 255;
      }
    }
  }

  return { ...lut, index, illuminate, diffraction: 'pattern' };
}
