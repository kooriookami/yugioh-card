import type { LightCanvas } from './light.ts';
import { noise } from './foil-math.ts';
import { writeLit } from './rarity-diffraction.ts';
import {
  ambientLight, clamp, cycle, diffractionOrder, diffractionPeak, diffractionPitch, diffractionShoulder, front, inkProtection,
  lightLane, litChannel, makeSpectrum, phaseIndex, spectralPhase, spot, steps, textureLight, whiteBand,
} from './rarity-math.ts';
import { filmSampling } from './rarity-presets.ts';

const mask = steps - 1;
let spectrum: Float32Array | undefined;

// 方块的压边和千年膜的细颗粒共用同一条分光曲线。
export function edgeSpectrum() {
  if (spectrum) return spectrum;
  const tint = makeSpectrum(2.12, .024);
  spectrum = new Float32Array(4 * steps);
  for (let i = 0; i < steps; i++) {
    const d = cycle(i / steps), hue = .32 + spectralPhase(d, 3.4);
    for (let c = 0; c < 3; c++) {
      const band = diffractionOrder(Math.abs(d) + .058, diffractionPitch.edge, c, .016 - .0019 * c);
      spectrum[i * 4 + c] = (.68 - .30 * band) * tint(hue - c / 3) + band * (d < 0 ? 1.06 : .91);
    }
  }
  return spectrum;
}

function reflectionCurves() {
  const room = new Float32Array(steps), direct = new Float32Array(steps);
  const gloss = new Float32Array(steps), sweep = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const d = cycle(i / steps), light = textureLight(d);
    room[i] = ambientLight(d);
    direct[i] = diffractionPeak(whiteBand(d), 4);
    gloss[i] = .32 * direct[i] + diffractionShoulder(d);
    sweep[i] = .52 * Math.sqrt(light) + .48 * light;
  }
  return { room, direct, gloss, sweep, edge: edgeSpectrum() };
}
let curves: ReturnType<typeof reflectionCurves> | undefined;

// 方块边长随光位连续变化。只预存每个像素的光位，逐帧在缓冲区内合成细框和亮角。
export function prepareSquares(canvas: LightCanvas, w: number, h: number, coverage: Uint8ClampedArray, stock: Uint8ClampedArray) {
  const { room, direct, gloss, sweep, edge } = curves ??= reflectionCurves();
  const image = canvas.context.createImageData(w, h);
  const rgba = image.data, lanes = new Uint16Array(w * h);
  const square = filmSampling.square;
  const pitch = w / square.columns, spanRate = lightLane(1 / w, 1 / h) - lightLane(0, 0);
  const cells: { x: number; y: number; lane: number; tilt: number; shift: number; strength: number }[] = [];
  for (let y = 0, p = 0; y < h; y++) {
    for (let x = 0; x < w; x++, p++) {
      lanes[p] = phaseIndex(lightLane((x + .5) / w, (y + .5) / h) - front);
    }
  }
  for (let row = 0; row <= Math.ceil(h / pitch); row++) {
    for (let col = 0; col <= square.columns; col++) {
      const x = (col + .49) * pitch, y = (row + .39) * pitch;
      const lane = lightLane(x / w, y / h), tilt = .5 + .5 * x / w - .5 * y / h;
      const tint = .28 + .191 * col + .167 * row - 3 * lane;
      const shift = .042 * Math.sin(2 * Math.PI * tint) + .025 * (tilt - .5);
      cells.push({ x, y, lane, tilt, shift: Math.round(steps * shift), strength: .8 + .2 * noise(col, row, 54) });
    }
  }

  // 亮角会压在细框上，先还原同一帧此处已受光的颜色，再按原底色反算透明膜。
  function reflect(p: number, j: number, white: number, energy: number, tint = 0) {
    const k = p * 4, alpha = rgba[k + 3] / 255;
    const r = stock[k] + alpha * (rgba[k] - stock[k]);
    const g = stock[k + 1] + alpha * (rgba[k + 1] - stock[k + 1]);
    const b = stock[k + 2] + alpha * (rgba[k + 2] - stock[k + 2]);
    const red = energy * (edge[j] + tint), green = energy * (edge[j + 1] + tint), blue = energy * (edge[j + 2] + tint);
    writeLit(rgba, k, stock, litChannel(r, white, red), litChannel(g, white, green), litChannel(b, white, blue),
      alpha + (1 - alpha) * (white + Math.max(red, green, blue)), coverage[p] / 255);
  }

  function transmission(p: number) {
    return coverage[p] / 255 * inkProtection(stock, p * 4);
  }

  // 轮廓线宽 10.6、4.55 和 1.4 个设计单位。额外半像素用于边缘抗锯齿。
  const scale = w / 1394;
  const outer = square.outerHalfWidth * scale + .5;
  const middle = square.middleHalfWidth * scale + .5;
  const inner = square.innerHalfWidth * scale + .5;
  function paint(phase: number) {
    const tick = phaseIndex(phase);
    for (let p = 0, k = 0; p < lanes.length; p++, k += 4) {
      rgba[k] = rgba[k + 1] = rgba[k + 2] = 255;
      rgba[k + 3] = gloss[(lanes[p] - tick) & mask] * coverage[p];
    }
    for (const box of cells) {
      const d = cycle(box.lane - front - phase);
      const radius = pitch * (.34 + .43 * spot(d, .095) + .21 * whiteBand(d)) / 2;
      const left = Math.max(0, Math.floor(box.x - radius - outer)), right = Math.min(w, Math.ceil(box.x + radius + outer));
      const top = Math.max(0, Math.floor(box.y - radius - outer)), bottom = Math.min(h, Math.ceil(box.y + radius + outer));
      // 四边的分光角各不相同，每个像素的白光和明暗只取决于共同光位。
      for (let y = top; y < bottom; y++) {
        const dy = y + .5 - box.y, ay = Math.abs(dy);
        for (let x = left; x < right; x++) {
          const dx = x + .5 - box.x, ax = Math.abs(dx);
          const dist = Math.abs(Math.max(ax, ay) - radius);
          if (dist >= outer) continue;
          const p = y * w + x, lane = (lanes[p] - tick) & mask;
          const offset = ax > ay ? (dx < 0 ? -123 : -64) : (dy < 0 ? 72 : 124);
          const j = ((lane + box.shift + offset) & mask) * 4;
          const mid = clamp(middle - dist), rim = .095 * clamp(outer - dist);
          const hair = Math.min(2 * square.innerHalfWidth * scale, clamp(inner - dist));
          const base = transmission(p) * box.strength;
          const intensity = base * ((mid + rim) * (sweep[lane] + .68 * room[lane]) + .20 * hair * sweep[lane]);
          const white = base * (.75 * mid * room[lane] + hair * (.68 * direct[lane] + .055 * sweep[lane]));
          reflect(p, j, white, intensity);
        }
      }
      for (const sign of [-1, 1]) {
        const q = phaseIndex(d + sign * radius * spanRate);
        const glow = textureLight(q / steps);
        if (glow < .011) continue;
        const sx = box.x + sign * radius, sy = box.y + sign * radius;
        const dx = pitch * (.083 + .238 * glow), dy = dx * (.83 + .075 * box.tilt);
        const x0 = Math.max(0, Math.floor(sx - (sign > 0 ? dx : 0)));
        const x1 = Math.min(w, Math.ceil(sx + (sign < 0 ? dx : 0)));
        const y0 = Math.max(0, Math.floor(sy - (sign > 0 ? dy : 0)));
        const y1 = Math.min(h, Math.ceil(sy + (sign < 0 ? dy : 0)));
        // 用四条边的有向距离裁出亮角，白色顶点渐变到彩色细尖。
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const u = sign * (sx - x - .5) / dx, v = sign * (sy - y - .5) / dy;
            const inside = Math.min(.76 * v - .41 * u, .24 * (v - 1) - .59 * (u - 1),
              .79 * u - .54 * v, .21 * (u - 1) - .46 * (v - 1));
            const aa = clamp(.5 + inside * dx * 1.30);
            if (!aa) continue;
            const p = y * w + x;
            const t = clamp((u * dx * dx + v * dy * dy) / (dx * dx + dy * dy));
            const fade = (1 - t ** 4) * aa * glow * transmission(p);
            const j = ((q + box.shift + Math.round(sign * (t - .42) * 255)) & mask) * 4;
            reflect(p, j, .88 * fade * (1 - t) ** 3, fade, .13);
          }
        }
      }
    }
    canvas.context.putImageData(image, 0, 0);
    canvas.paint();
  }
  return { paint, destroy() {} };
}
