import { Canvas } from 'leafer-unified';
import { isBrowser } from '../utils/index.ts';
import { beamWidth, clamp, front, lightLane, smooth, spot, steps, whiteBand, whitePeak } from './rarity-math.ts';

// 主光中心只保留 7% 连续白光，另 13% 由颗粒的倾角和密度决定。
const base = new Float32Array(steps);
const specular = new Float32Array(steps);
for (let i = 0; i < steps; i++) {
  const d = Math.min(i, steps - i) / steps;
  const main = whiteBand(d);
  const shoulder = (1 - main) * (1 - smooth(.33, .5, d));
  const halo = .03 * spot(d, 1.8 * beamWidth);
  const diffuse = .015 * spot(d, 3.6 * beamWidth);
  const narrow = spot(d, .035) * (1 - smooth(.115, .14, d));
  base[i] = 255 * (.07 * main + shoulder * (halo + diffuse));
  specular[i] = 255 * (whitePeak - .07) * (.6 * main + .4 * narrow);
}

// 颗粒固定在卡面上。相邻采样的高度差决定局部偏转，扫光时只平移查表位置。
function makeGrain(width: number, height: number) {
  const count = width * height;
  const lane = new Uint16Array(count);
  const tilted = new Uint16Array(count);
  const density = new Float32Array(count);
  let seed = 0xf37b5a7;
  const noise = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 2147483648 - 1;
  };
  const z = new Float32Array(count + 2 * width + 2);
  for (let i = 0; i < z.length; i++) z[i] = noise();
  for (let i = 0; i < count; i++) {
    const j = i + width + 1;
    const slope = .49 * (z[j + 1] - z[j - 1]) + .21 * (z[j + width] - z[j - width]);
    const texture = .25 * (z[j + 1] + z[j - 1] + z[j + width] + z[j - width]);
    const phase = lightLane((i % width + .5) / width, (Math.floor(i / width) + .5) / height) - front;
    lane[i] = Math.round(steps * phase) & (steps - 1);
    tilted[i] = (lane[i] + Math.round(125 * (.82 * noise() + .53 * slope))) & (steps - 1);
    density[i] = clamp(.54 + .337 * z[j] + .244 * texture + .119 * noise());
  }

  const canvas = new Canvas({ width, height, pixelRatio: 1, hittable: false });
  const ctx = canvas.context;
  const image = ctx.createImageData(width, height);
  const data = image.data;
  data.fill(255);
  let lastTick = -1;
  return {
    canvas,
    render(tick: number) {
      if (tick !== lastTick) {
        for (let i = 0, k = 3; i < count; i++, k += 4) {
          data[k] = base[(lane[i] - tick) & (steps - 1)] + density[i] * specular[(tilted[i] - tick) & (steps - 1)];
        }
        // Skia 会保留每次写图的绘制命令，共享画布只需要当前光位。
        if (!isBrowser && 'reset' in ctx && typeof ctx.reset === 'function') ctx.reset();
        ctx.putImageData(image, 0, 0);
        lastTick = tick;
      }
      return ctx.canvas;
    },
  };
}

// 每个颗粒约占 2×2 设计像素。不同卡片共用一张未裁切的纸面，只保留最近尺寸和光位。
let shared: ReturnType<typeof makeGrain> | undefined;
export function paperGrain(w: number, h: number, progress: number) {
  const width = Math.ceil(w / 2), height = Math.ceil(h / 2);
  if (shared?.canvas.width !== width || shared.canvas.height !== height) {
    shared?.canvas.destroy();
    shared = makeGrain(width, height);
  }
  return shared.render(Math.round(progress * steps) & (steps - 1));
}
