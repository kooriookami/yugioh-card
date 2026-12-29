import {
  ambientLight, cycle, diffractionEnergy, diffractionLoss, diffractionOrder, diffractionPitch, diffractionWhite,
  front, lightLane, palette, spectralPhase, textureFill, whiteBand, type Film,
} from './rarity-math.ts';
import type { polishedFrame } from './rarity-metal.ts';
import { filmSampling, filmSpectra } from './rarity-presets.ts';

const response = [.87, .89, .90];
const spread = [.024, .020, .018] as const;

// 平面与超速浮雕共用白光、环境光和分光间距。色相取平面光位或浮雕坡度修正后的光位。
export const rainbowOptics = {
  whitePower: 3.5, ambient: .62, ambientWhite: .15,
  hue: (phase: number) => .094 + spectralPhase(phase, 3),
  band: (angle: number, pitch: number, channel: number) =>
    diffractionOrder(Math.abs(angle) + .069, pitch, channel, spread[channel]),
} as const;
export const { size: rainbowSize, baseSize: rainbowBaseSize } = filmSampling.rainbow;

// 按整卡行宽恢复像素坐标，末尾不足一格时也保持每行从第 0 列开始。
export function rainbowIndex(pixel: number, width: number, columns: number, size: number) {
  const y = Math.floor(pixel / width), x = pixel - y * width;
  return Math.floor(y / size) * columns + Math.floor(x / size);
}

// 底膜沿用连续彩虹膜的分光。只存逐像素的透光率，规则网格的表项由整卡坐标直接算出。
export function makeRainbowBase(width: number, height: number, strength: number) {
  const film = rainbowFilm(width, height, null, rainbowBaseSize);
  const coverage = new Uint8ClampedArray(width * height);
  return {
    film, coverage, strength,
    cover(x: number, y: number, weight: number) {
      const alpha = Math.round(weight);
      coverage[y * width + x] = alpha;
      if (alpha) film.index(x + .5, y + .5, false, 0);
    },
    offset(pixel: number) {
      return 4 * rainbowIndex(pixel, width, film.columns, rainbowBaseSize);
    },
  };
}

// 主膜以 4 × 4 取样，十字纹下的底膜以 8 × 8 取样。金属框使用独立表项。
export function rainbowFilm(width: number, height: number, frame: ReturnType<typeof polishedFrame> | null, size: number = rainbowSize): Film {
  const spectrum = filmSpectra.rainbow();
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
      pitch[i] = diffractionPitch.rainbow * (1 + .055 * (u - .5) - .04 * (v - .50) + .014 * Math.cos(11 * u + 3 * v));
    }
    return i;
  }

  function illuminate(progress: number, exposed = true) {
    frame?.illuminate(table, count, progress, exposed);
    for (let i = 0; i < count; i++) {
      if (!pitch[i]) continue;
      const d = cycle(lane[i] - progress), angle = cycle(d - tilt[i]);
      const main = whiteBand(d), fill = textureFill(d), room = exposed ? rainbowOptics.ambient * ambientLight(d) : 0;
      const white = exposed ? diffractionWhite(d, main, rainbowOptics.whitePower) : 0;
      const hue = rainbowOptics.hue(d);
      const background = .23 * main + .79 * fill + 1.3 * room;
      // 白光仍在共同光轴上。两侧分光峰的色序相反，强度随入射方向变化。
      const intensity = (.44 + .52 * main + .71 * fill) * (angle < 0 ? 1 : .66);
      const k = 4 * i;
      for (let c = 0; c < 3; c++) {
        const band = rainbowOptics.band(angle, pitch[i], c);
        const tint = spectrum(hue - c / 3);
        table[k + c] = 255 * diffractionEnergy(background * tint, intensity * response[c], band, diffractionLoss.rainbow);
      }
      table[k + 3] = 255 * (white + rainbowOptics.ambientWhite * room);
    }
  }

  return { ...lut, index, illuminate, diffraction: 'rainbow' };
}
