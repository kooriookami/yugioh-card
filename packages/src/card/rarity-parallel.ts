import { cosine, noise } from './foil-math.ts';
import {
  addAmbient, ambientLight, crossScale, cycle, diffractionLoss, diffractionOrder, diffractionPitch, diffractionWhite,
  front, gain, lightLane, lightScale, palette, phaseIndex, smooth, spectralPhase, spot, textureFill, textureLight, whiteBand, type Film,
} from './rarity-math.ts';
import { engrave, type Material } from './rarity-metal.ts';
import { filmSampling, filmSpectra } from './rarity-presets.ts';

const { pitchX, pitchY, offsetX, offsetY, steps } = filmSampling.cross;

// 在槽外、槽肩、纵向细线和中心碎点取样。横带保留纵纹，竖带将细线断成珠点。
const profiles = [
  [0, 0, 0, 0], [.15, .09, 0, 0], [.46, .21, 0, 0], [.91, .39, 0, 0],
  [.24, .24, .29, 0], [.48, .48, .63, .25], [.76, .76, .91, .68],
  [1, 1, .70, .28], [1, 1, 1, 1],
];
export const crossStride = profiles.length;
const glintProfile = profiles.map(([line, , facet, speck]) => .98 * facet + .59 * speck + .05 * line);

// 十字纹和碎点接受漫反射。膜面连续的底色只跟随主光，避免把纹理间隙一起点亮。
let curves: Float32Array | undefined;
function reflectionCurves() {
  const light = new Float32Array(steps * 6);
  for (let i = 0; i < steps; i++) {
    const d = i / steps, j = i * 6;
    const body = spot(d, .16 * lightScale);
    const main = body + textureFill(d), beam = textureLight(d);
    light[j] = .012 + .13 * main + .933 * beam;
    light[j + 1] = .012 + .12 * main + .876 * beam;
    light[j + 2] = .006 + .046 * main + .179 * beam;
    light[j + 3] = .025 + .16 * main + .565 * beam;
    light[j + 4] = spot(d, .031) + .38 * spot(d - .25, .021) + .24 * spot(d + .183, .026);
    light[j + 5] = gain * (.085 * body + .117 * whiteBand(d));
  }
  return light;
}
const sample = (phase: number) => phaseIndex(phase, steps) * 6;

// 同一设计坐标始终指向同一刻线。图标与框不会从各自的左上角重排纹理。
export function parallel(w: number, h: number, material: Material, pendulum: boolean): Film {
  const light = curves ??= reflectionCurves();
  const spectrum = filmSpectra.cross();
  const metalTint = material.frame && filmSpectra.metal();
  const cols = Math.ceil(w / pitchX) + 1, rows = Math.ceil(h / pitchY) + 1;
  const frameStart = cols * rows * crossStride;
  const lut = palette(cols * crossStride, frameStart * (material.frame ? 2 : 1));
  const { table } = lut;
  const lines = Array.from({ length: cols }, (_, col) => {
    const u = (col - offsetX) * pitchX / w, ax = cycle(2.85 * u + .247);
    const band = .96 * spot(ax, .032) + .42 * spot(ax - .059, .017) + .29 * spot(ax + .051, .018) + .20 * spot(ax, .096);
    return { u, ax, band, dx: .085 * (noise(col, 2, 9) - .5), dy: .055 * (noise(col, 8, 3) - .5),
      groove: noise(col, 1, 1), tint: noise(col, 3, 2) };
  });
  const cells = Array.from({ length: cols * rows }, (_, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const { u, ax, band, groove, tint } = lines[col];
    const v = (row - offsetY) * pitchY / h, ay = cycle(3.877 * v + .374);
    const across = spot(ay, .031) + .50 * spot(ay - .057, .015) + .285 * spot(ay + .047, .012) + .18 * spot(ay, .088);
    const a = noise(col, row, 17), b = noise(col, row, 41), c = noise(col, row, 57);
    const patch = noise(col, Math.floor((row + 3) / 7), 57);
    const bias = .065 * (noise(row, 3, 7) - .5);
    const outside = Math.min(u * w, (1 - u) * w, v * h, (1 - v) * h) < 56;
    const lower = !outside && v * h > (pendulum ? 1250 : 1490);
    const flake = smooth(.672, .976, c);
    return {
      lane: lightLane(u, v) - front, focus: .49 * (b - .5) + .17 * (groove - .5),
      hue: .52 - .56 * u - .03 * v + (band > across ? .41 * ax : -.49 * ay) + .07 * (tint - .5) + bias * .31,
      dotHue: .12 + .66 * a + .12 * patch, white: .27 + .49 * smooth(.82, 1, b),
      dx: .067 * (c - .5), dy: .081 * (a - .5),
      wx: across * (.80 + .26 * b), wy: band * (.84 + .24 * a),
      vertical: .65 + .36 * groove + .29 * a, facet: .32 + .68 * b,
      fill: .27 + .78 * patch, flake, glintWeight: Math.sqrt(flake),
      metal: lower && !pendulum && material.effect ? material.effect : material.frame,
      coat: outside ? .53 : lower ? .32 : .47,
      metalHue: .15 + 1.83 * u + 1.54 * v + .26 * cosine(2 * Math.PI * (1.1 * u + .36 * v)) + .068 * (groove - .5),
      cut: .26 * (groove - .5) + .16 * (a - .5),
      hair: (.69 + .31 * noise(col, 3, 17)) * (.25 + .56 * a + .14 * b),
      used: false, rim: false,
    };
  });

  function index(x: number, y: number, rim: boolean) {
    const px = x / pitchX + offsetX, col = Math.round(px), line = lines[col];
    const py = y / pitchY + offsetY + line.dy, row = Math.round(py);
    const i = row * cols + col, cell = cells[i];
    const dx = px - col + line.dx, dy = py - row + cell.dy;
    const distance = (dx + cell.dx) ** 2 + (.96 * dy) ** 2;
    const ax = Math.abs(dx);
    let j = ax < .10 ? 3 : ax < .17 ? 2 : ax < .32 ? 1 : 0;
    if (distance < .30 ** 2) {
      if (distance < .162 ** 2) j = 8;
      else if (ax < .10) j = 7;
      else j = distance < .196 ** 2 ? 6 : distance < .235 ** 2 ? 5 : 4;
    }
    cell.used = true;
    if (rim && cell.metal) {
      cell.rim = true;
      return frameStart + i * crossStride + j;
    }
    return i * crossStride + j;
  }

  const colour = new Float64Array(3), fleck = new Float64Array(3);

  const pearl = new Float64Array(3), order = new Float64Array(3);

  // 在金属底上叠加局部亮光，保留原色中更亮的分量。
  function highlight(k: number, alpha: number, intensity: number, peak: number) {
    const opacity = 1 - 1 / (1 + intensity + .5 * intensity * intensity);
    const under = alpha * (1 - opacity);
    const combined = under + opacity;
    const white = .16 + .84 * Math.min(1, peak) * .73;
    for (let c = 0; c < 3; c++) {
      const tint = Math.min(1, white + (1 - white) * 1.5 * (colour[c] + .05));
      const channel = table[k + c];
      table[k + c] = (channel * under + Math.max(channel, 255 * tint) * opacity) / combined;
    }
    table[k + 3] = 255 * combined;
  }

  function illuminate(progress: number, exposed = true) {
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (!cell.used) continue;
      const phase = cell.lane - progress, offset = sample(phase);
      const wx = cell.wx * light[offset], wy = cell.wy * light[offset + 1];
      // 两道光带同时经过时交点才亮起。碎点沿用各自的光位和切面，不引入新的闪烁时钟。
      const overlap = wx * wy;
      const junction = smooth(.003, .24, overlap);
      const peak = .31 * junction + .45 * smooth(.12, .66, overlap);
      const beam = textureLight(phase);
      const glint = light[sample(phase + cell.focus) + 4] * beam;
      const fill = cell.fill * (light[offset + 2] + .23 * glint);
      const dust = light[offset + 3] + 1.68 * glint;
      const warmth = light[offset + 5];
      const narrow = exposed ? diffractionWhite(phase, whiteBand(phase), 5) : 0;
      const ambient = exposed ? ambientLight(phase) : 0;
      const stripes = Math.min(1, .94 * cell.wx + .86 * cell.wy);
      const hue = spectralPhase(phase, 2);
      const glintHue = cell.hue + hue + .34 * (cell.dotHue - .5);
      const glintGain = cell.glintWeight * (.009 + .135 * beam + .60 * dust + .17 * (wx + wy) + .61 * glint);
      const shimmer = glintGain * gain * (.62 + .38 * cell.vertical);
      // 用局部倾角与槽距近似两侧的一阶分光。各色峰移开时，从原反射中扣除对应亮度。
      const tilt = .18 * (cell.hue - .25) + .020 * (cell.facet - .64) + .012 * (cell.dotHue - .52);
      const distance = Math.abs(cycle(phase - tilt));
      const pitch = diffractionPitch.cross * (1 + .16 * (cell.fill - .67) + .055 * (cell.vertical - .94));
      const width = .013 + .005 * cell.facet;
      for (let c = 0; c < 3; c++) order[c] = diffractionOrder(distance, pitch, c, width);
      const strength = .64 + .36 * beam;
      const borrow = 1 - diffractionLoss.cross * Math.max(order[0], order[1], order[2]);
      for (let c = 0; c < 3; c++) {
        colour[c] = spectrum(cell.hue + hue - c / 3);
        pearl[c] = Math.max(0, 1.10 * spectrum(glintHue - c / 3) - .075);
        if (cell.rim) fleck[c] = cell.white + .038 + .43 * spectrum(cell.dotHue + hue - c / 3) + .48 * colour[c];
      }
      for (let j = 0; j < crossStride; j++) {
        const profile = profiles[j];
        const line = profile[0] * cell.vertical, bead = profile[1] * cell.vertical, facet = profile[2] * cell.facet;
        const speck = profile[3] * cell.flake + .051 * facet;
        const cross = wx * (.104 + .86 * line + .14 * facet) + wy * (.09 + .47 * facet + .62 * bead);
        const reflection = gain * (1.01 * cross + .91 * fill * (.69 * bead + .34 * facet));
        const flash = gain * speck * (dust + .52 * cross);
        const k = 4 * (i * crossStride + j);
        const density = .46 * line + .41 * profile[1] + .36 * facet;
        if (cell.rim && cell.metal && metalTint) {
          // 金属压纹仍以常规 RGBA 着色，在复用这个表项记录透射膜的能量前完成刻线。
          const alpha = Math.min(1, .006 + .93 * reflection + 1.35 * flash + .85 * warmth);
          const dim = Math.min(.80, .66 * reflection + .25 * flash + .54 * warmth);
          const base = 145 * (alpha - dim) + 253 * (.08 * reflection + .33 * warmth);
          const chroma = 253 * (.96 * reflection + .67 * warmth);
          const spark = 253 * flash, scale = 1 / alpha;
          table[k] = (base + chroma * colour[0] + spark * fleck[0]) * scale;
          table[k + 1] = (base + chroma * colour[1] + spark * fleck[1]) * scale;
          table[k + 2] = (base + chroma * colour[2] + spark * fleck[2]) * scale;
          table[k + 3] = 255 * alpha;
          if (junction > 0 || (cell.flake > 0 && glintProfile[j] > 0)) {
            const point = cell.glintWeight * (.035 + .155 * beam + .68 * dust + .26 * cross + .32 * glint);
            const flare = junction * (.105 + .75 * line + .36 * facet + .46 * bead);
            const intensity = gain * (1.62 * point * glintProfile[j] + 1.12 * flare);
            highlight(k, alpha, intensity, .58 * point + peak + .17 * profile[3]);
          }
          const rim = frameStart * 4 + k;
          engrave(table, rim, k, cell.metal, metalTint, phase, cell.cut, cell.metalHue,
            profile[0] * cell.hair, profile[1] * profile[0], speck, cell.coat, exposed);
          addAmbient(table, rim, ambient * Math.min(1, density * (.52 + .64 * stripes) + .10 * stripes));
        }

        // 刻槽和珠点分别反射。间隙只留少量窄白光，环境光随纹理密度淡出。
        const grooves = wx * (.96 * line + .21 * facet) + wy * (.50 * facet + .76 * bead);
        const cut = gain * (1.48 * grooves + 1.22 * fill * (.6 * bead + .47 * facet) + .55 * junction * (line + .85 * bead));
        const point = 1.44 * flash + 1.34 * shimmer * (1.14 * facet + .80 * profile[3] + .065 * line + .16 * bead);
        const grain = Math.min(1, .55 * line * line + .38 * facet + .52 * profile[3]);
        const white = narrow * (.155 + .845 * grain * grain) + ambient * Math.min(1, density * (.52 + .64 * stripes));
        const pin = Math.min(.74, Math.max(0, cut + point - 1.71) * .25) * (profile[3] + .13);
        const firstOrder = strength * (1.18 * cut + 1.34 * point + 1.15 * cell.glintWeight * (facet + .48 * bead + .36 * profile[3]) + 1.1 * grooves);
        const bounce = Math.min(.15, shimmer * .13) * (profile[0] + .46 * facet);
        // RGB 每 100 级为一份反射能量，保留超过 1 的亮点。第四通道仅存白光。
        for (let c = 0; c < 3; c++) {
          const reflected = 1.21 * cut * Math.max(0, colour[c] * 1.10 - .073) + point * pearl[c];
          table[k + c] = crossScale * (reflected * borrow + firstOrder * order[c] + bounce * .33 + pin);
        }
        table[k + 3] = 255 * white;
      }
    }
  }

  return { ...lut, index, illuminate, diffraction: 'cross' };
}
