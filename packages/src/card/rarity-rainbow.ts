import {
  ambientLight, cycle, front, gain, lightLane, makeSpectrum, palette, softWhite, spectralPhase, spot,
  textureFill, whiteBand, whitePeak, type Film,
} from './rarity-math.ts';
import type { polishedFrame } from './rarity-metal.ts';

const spectrum = makeSpectrum(2.06, .015);
const wavelength = [645, 532, 450];
const response = [.87, .89, .90];
const spread = [.024, .020, .018];
const size = 4;

// SR、UR 和 GR 的连续彩虹膜。金属框使用独立表项，不受彩虹膜的角度和透光率影响。
export function rainbowFilm(width: number, height: number, frame: ReturnType<typeof polishedFrame> | null): Film {
  const columns = Math.ceil(width / size), count = columns * Math.ceil(height / size);
  const lut = palette(columns, count + (frame?.count ?? 0));
  const { table } = lut;
  const lane = new Float64Array(count), tilt = new Float64Array(count), pitch = new Float64Array(count);

  // 槽距始终为正。只在切面第一次被插画或图标使用时计算倾角与槽距。
  function index(x: number, y: number, rim: boolean) {
    if (rim && frame) return count + frame.index(x, y);
    const col = Math.floor(x / size), row = Math.floor(y / size), i = row * columns + col;
    if (!pitch[i]) {
      const u = (col + .5) * size / width, v = (row + .5) * size / height;
      const bend = .0033 * Math.sin(8 * u + 4 * v) + .0019 * Math.cos(10 * v - 3 * u);
      lane[i] = lightLane(u, v) - front;
      tilt[i] = .035 * (v - .50) - .011 * (u - .50) + bend;
      pitch[i] = .000259 * (1 + .055 * (u - .5) - .04 * (v - .50) + .014 * Math.cos(11 * u + 3 * v));
    }
    return i;
  }

  function illuminate(progress: number, exposed = true) {
    frame?.illuminate(table, count, progress, exposed);
    for (let i = 0; i < count; i++) {
      if (!pitch[i]) continue;
      const d = cycle(lane[i] - progress), angle = cycle(d - tilt[i]);
      const main = whiteBand(d), fill = textureFill(d), room = exposed ? .62 * ambientLight(d) : 0;
      const white = exposed ? whitePeak * main ** 3 * Math.sqrt(main) + .32 * gain * softWhite(d) : 0;
      const hue = .094 + spectralPhase(d, 3);
      const background = .23 * main + .79 * fill + 1.3 * room;
      // 白光仍在共同光轴上。两侧分光峰的色序相反，强度随入射方向变化。
      const incidence = Math.abs(angle) + .069;
      const intensity = (.44 + .52 * main + .71 * fill) * (angle < 0 ? 1 : .66);
      const k = 4 * i;
      for (let c = 0; c < 3; c++) {
        const band = spot(incidence - wavelength[c] * pitch[i], spread[c]);
        const tint = spectrum(hue - c / 3);
        table[k + c] = 255 * ((1 - .34 * band) * background * tint + intensity * response[c] * band);
      }
      table[k + 3] = 255 * (white + .15 * room);
    }
  }

  return { ...lut, index, illuminate, diffraction: 'rainbow' };
}
