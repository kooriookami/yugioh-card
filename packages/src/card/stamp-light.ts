import type { IImage, ILeafer } from '@leafer-ui/interface';
import { Canvas } from '#leafer';
import type { LightCanvas } from './light.ts';
import { isBrowser } from '../utils/index.ts';
import { writeDiffraction } from './rarity-diffraction.ts';
import { front, gain, lightLane, phaseIndex, steps } from './rarity-math.ts';
import { makeSweepTable } from './smooth-light.ts';

let silver: Float32Array | undefined;

export function createStampLight(leafer: ILeafer, w: number, h: number, stamp: IImage, paper: IImage,
  image = stamp.image!.view, stock = paper.image!.view) {
  const x = stamp.x!, y = stamp.y!, width = stamp.width!, height = stamp.height!;
  const canvas: LightCanvas = new Canvas({ x, y, width, height, pixelRatio: 1, hittable: false, zIndex: 27 });
  const ctx = canvas.context;
  // 仅取效果栏中钢印所在的小块底纸，避开上层的正文和攻守数值。灵摆卡的底纸在卡图罩层上。
  let ink, base;
  try {
    ctx.drawImage(image, 0, 0, width, height);
    ink = ctx.getImageData(0, 0, width, height).data;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(stock, paper.x! - x, paper.y! - y);
    base = ctx.getImageData(0, 0, width, height).data;
  } catch (error) {
    canvas.destroy();
    throw error;
  }
  const coverage = new Uint8ClampedArray(width * height);
  const lanes = new Uint16Array(width * height);
  for (let i = 0, k = 0; i < coverage.length; i++, k += 4) {
    const a = ink[k + 3];
    if (!a) continue;
    coverage[i] = a;
    for (let c = 0; c < 3; c++) base[k + c] *= 1 + a / 255 * (ink[k + c] / 255 - 1);
    const u = (x + i % width + .5) / w, v = (y + Math.floor(i / width) + .5) / h;
    lanes[i] = phaseIndex(lightLane(u, v) - front);
  }
  const table = silver ??= makeSweepTable({
    white: 1.5, body: [.55, .59, .63], peak: [.68, .72, .76], shift: [.122, -.012, -.143],
  });
  const buffer = ctx.createImageData(width, height);
  const rgba = buffer.data;
  leafer.add(canvas);
  let lastTick: number | undefined, lastStrength: number | undefined;
  return {
    canvas, image, stock, coverage,
    paint(progress: number, strength: number) {
      const tick = phaseIndex(progress);
      if (tick === lastTick && strength === lastStrength) return;
      // 正片叠底仍由原钢印完成。反算透明反射层，让底色只参与一次合成。
      for (let i = 0, k = 0; i < coverage.length; i++, k += 4) {
        if (!coverage[i]) continue;
        const a = gain * coverage[i] / 255;
        const j = 4 * ((lanes[i] - tick) & (steps - 1));
        writeDiffraction(rgba, k, base, a * table[j], a * table[j + 1], a * table[j + 2], a * table[j + 3]);
        rgba[k + 3] *= strength;
      }
      if (!isBrowser && 'reset' in ctx && typeof ctx.reset === 'function') ctx.reset();
      ctx.putImageData(buffer, 0, 0);
      canvas.paint();
      lastTick = tick;
      lastStrength = strength;
    },
  };
}
