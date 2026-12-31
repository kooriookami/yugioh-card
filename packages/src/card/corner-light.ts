import type { IImage, ILeafer } from '@leafer-ui/interface';
import { Canvas } from '#leafer';
import type { LightCanvas } from './light.ts';
import { isBrowser } from '../utils/index.ts';
import { front, lightLane, litChannel, phaseIndex, steps } from './rarity-math.ts';
import { makeSweepTable } from './smooth-light.ts';

// 底材、眼纹、字母、星纹与素面各自反射，图案边界和透明度直接取自角标 SVG。
const surfaces = [
  { base: .94, white: .23, body: [.09, .12, .15], peak: [.18, .23, .28], shift: [.045, .005, -.047] },
  { base: .84, white: .33, body: [.15, .55, .66], peak: [.56, .87, .91], shift: [.16, .069, -.105] },
  { base: .85, white: .31, body: [.67, .43, .18], peak: [.79, .80, .66], shift: [.11, -.096, -.155] },
  { base: .86, white: .30, body: [.62, .25, .46], peak: [.85, .73, .77], shift: [.092, -.11, -.14] },
  { base: .88, white: .45, body: [.49, .34, .23], peak: [.67, .68, .62], shift: [.10, -.06, -.139] },
] as const;
const scale = 4;
let curves: Float32Array[] | undefined;

// 相同的已解码原图只保留一份只读取样，换图后随原图释放。
const samples = new WeakMap<object, ReturnType<typeof sampleCorner>>();

function sampleCorner(original: Uint8ClampedArray, kind: string, cols: number, rows: number) {
  const count = cols * rows;
  const materials = new Uint8Array(count);
  const stock = new Float32Array(count * 4);
  const substrate = kind === 'laser3' ? 76 : kind === 'laser2' ? 36 : 23;
  for (let i = 0, k = 0; i < count; i++, k += 4) {
    const r = original[k], g = original[k + 1], b = original[k + 2], level = Math.max(r, g, b);
    const t = kind === 'laser4' ? 4 : level < substrate + 17 ? 0 : b > r ? 1 : g < b - 10 ? 3 : 2;
    materials[i] = t;
    for (let c = 0; c < 3; c++) stock[k + c] = original[k + c] * surfaces[t].base;
    // 第四通道缓存纹样反射率，抗锯齿边缘逐渐过渡。原图 Alpha 在输出中保持不变。
    stock[k + 3] = t === 0 || t === 4 ? 1 : Math.min(1, (level - substrate) / (126 - substrate));
  }
  return { original, kind, cols, rows, materials, stock };
}

export function createCornerLight(leafer: ILeafer, w: number, h: number, node: IImage, kind: string, image = node.image!.view) {
  // 首次就绪时图片节点可能还未更新自身尺寸。角标按素材原尺寸落版。
  const x = node.x!, y = node.y!, width: number = image.width, height: number = image.height;
  const canvas: LightCanvas = new Canvas({ x, y, width, height, pixelRatio: scale, zIndex: 121, hittable: false });
  const ctx = canvas.context;
  const cols = width * scale, rows = height * scale;
  let sample = samples.get(image);
  if (!sample || sample.kind !== kind || sample.cols !== cols || sample.rows !== rows) {
    try {
      ctx.drawImage(image, 0, 0, cols, rows);
      sample = sampleCorner(ctx.getImageData(0, 0, cols, rows).data, kind, cols, rows);
      samples.set(image, sample);
    } catch (error) {
      canvas.destroy();
      if (error instanceof Error && error.name === 'SecurityError') return;
      throw error;
    }
  }

  const tables = curves ??= surfaces.map(surface => makeSweepTable(surface, .011));
  const { original, materials, stock } = sample;
  const pixels = ctx.createImageData(cols, rows);
  const data = pixels.data;
  data.set(original);
  const count = cols * rows;
  const lanes = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const u = (x + (i % cols + .5) / scale) / w;
    const v = (y + (Math.floor(i / cols) + .5) / scale) / h;
    lanes[i] = phaseIndex(lightLane(u, v) - front);
  }

  leafer.add(canvas);
  let lastTick = -1, lastStrength = -1;
  return {
    canvas, image,
    paint(progress: number, strength: number) {
      const tick = phaseIndex(progress);
      if (tick === lastTick && strength === lastStrength) return;
      for (let i = 0, k = 0; i < count; i++, k += 4) {
        const table = tables[materials[i]], j = ((lanes[i] - tick) & (steps - 1)) * 4;
        for (let c = 0; c < 3; c++) {
          const colour = litChannel(stock[k + c], table[j], table[j + 1 + c] * stock[k + 3]);
          data[k + c] = original[k + c] + (colour - original[k + c]) * strength;
        }
      }
      if (!isBrowser && 'reset' in ctx && typeof ctx.reset === 'function') ctx.reset();
      ctx.putImageData(pixels, 0, 0);
      canvas.paint();
      lastTick = tick;
      lastStrength = strength;
    },
  };
}
