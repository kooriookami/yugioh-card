import { noise, sine } from './foil-math.ts';
import {
  addAmbient, addFilmWhite, ambientLight, clamp, filmLight, filmWhite, front, gain, lightLane, makeSpectrum,
  palette, spot, textureFill, type Film,
} from './rarity-math.ts';
import type { polishedFrame } from './rarity-metal.ts';

const pitch = 19.55, segment = 11;
const steps = 4096;
const tick = (phase: number) => Math.round(phase * steps) & (steps - 1);

// 一组宽窄不等的衍射亮带扫过固定的斜槽。槽间的散点按各自的入射角闪亮。
function diffraction() {
  const bands = [
    [.014, .015, .96], [.079, .011, .74], [.162, .021, 1.09], [.272, .013, .83], [.405, .017, .97],
    [.505, .011, .61], [.628, .026, 1.12], [.767, .013, .76], [.842, .016, .92], [.932, .008, .50],
  ];
  const beam = new Float32Array(steps), bloom = new Float32Array(steps), spark = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    for (const [center, width, power] of bands) {
      beam[i] += power * (.86 * spot(t - center, width) + .21 * spot(t - center, width * .37));
      bloom[i] += power * spot(t - center, width * 1.68);
    }
    spark[i] = spot(t, .015) + .67 * spot(t - .29, .024) + .56 * spot(t + .293, .013);
  }
  return { beam, bloom, spark, spectrum: makeSpectrum(1.48, .08) };
}

let curves: ReturnType<typeof diffraction> | undefined;

// 以 x+y 定位从左下向右上的刻线，沿线分段取光。最后两档分别是槽间与槽上的亮屑。
const profiles = [0, .26, .61, .91, 1.24, 0, .92];
export function diagonal(w: number, h: number, frame: ReturnType<typeof polishedFrame>): Film {
  const { beam, bloom, spark, spectrum } = curves ??= diffraction();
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

  function illuminate(progress: number, exposed = true) {
    frame.illuminate(silver, 0, progress, exposed);
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (!cell.used) continue;
      const phase = cell.lane - progress, band = tick(cell.zone - progress);
      const white = exposed ? filmWhite(phase) : 0;
      const main = spot(phase, .128), hot = spot(phase, .072);
      const ambient = exposed ? ambientLight(phase) : 0;
      // 衍射按槽向展开，光柱决定这一段斜纹和颗粒能反射多少光。
      const light = .06 + .57 * main + .77 * filmLight(phase);
      const shine = .014 + .07 * hot + .12 * bloom[band] * light;
      const pattern = light + 1.34 * textureFill(phase);
      const stripe = .018 + 1.1 * beam[band] * pattern;
      const fleck = pattern * (.11 + .19 * beam[band] + 1.21 * spark[tick(phase + cell.offset)]);
      const hue = cell.hue + progress;
      for (let j = 0; j < stride; j++) {
        const glint = j >= 5 ? fleck : 0;
        const power = stripe * profiles[j] + glint;
        const opacity = clamp(gain * (shine + .96 * power));
        const pearl = clamp(.24 + .35 * power + .15 * hot);
        const tint = hue + (glint ? .52 * cell.offset : 0);
        const k = 4 * (i * stride + j);
        for (let c = 0; c < 3; c++) {
          const colour = 255 * (pearl + (1 - pearl) * spectrum(tint - c / 3));
          table[k + c] = colour;
          if (cell.rim) {
            const metal = silver[cell.metal + c];
            table[4 * rimStart + k + c] = metal + opacity * (colour - metal);
          }
        }
        table[k + 3] = 255 * opacity;
        addFilmWhite(table, k, white);
        // 环境光只显出斜槽，槽间独立闪点仍由入射方向决定。
        const room = ambient * Math.min(1, profiles[j]);
        addAmbient(table, k, room);
        if (cell.rim) {
          table[4 * rimStart + k + 3] = 255;
          addAmbient(table, 4 * rimStart + k, room);
        }
      }
    }
  }

  return { ...lut, index, illuminate };
}
