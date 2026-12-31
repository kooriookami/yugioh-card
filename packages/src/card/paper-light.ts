import type { ILeafer } from '@leafer-ui/interface';
import { Canvas } from '#leafer';
import type { LightCanvas } from './light.ts';
import { front, lightAxis, lightLane, paperWhite } from './rarity-math.ts';
import type { createStampLight } from './stamp-light.ts';

type StampLight = ReturnType<typeof createStampLight>;

// 将每行连续的空白段一次性裁入纸面。局部素材还要保留包围盒之外的区域。
function clipGaps(canvas: LightCanvas, coverage: Uint8ClampedArray, region = canvas) {
  const ctx = canvas.context;
  const x = region.x!, y = region.y!, w = region.width!, h = region.height!;
  ctx.beginPath();
  if (region !== canvas) {
    ctx.rect(0, 0, canvas.width!, canvas.height!);
    ctx.rect(x, y, w, h);
  }
  for (let row = 0; row < h; row++) {
    const offset = row * w;
    let col = 0;
    while (col < w) {
      while (col < w && coverage[offset + col]) col++;
      const start = col;
      while (col < w && !coverage[offset + col]) col++;
      if (col > start) ctx.rect(x + start, y + row, col - start, 1);
    }
  }
  ctx.clip('evenodd');
  ctx.beginPath();
}

export function createPaperLight(leafer: ILeafer, w: number, h: number, rounded: boolean, coverage?: Uint8ClampedArray, stamp?: StampLight) {
  const canvas: LightCanvas = new Canvas({ width: w, height: h, pixelRatio: 1, hittable: false, zIndex: 35 });
  const ctx = canvas.context;
  if (stamp) clipGaps(canvas, stamp.coverage, stamp.canvas);
  if (rounded) {
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 24);
    ctx.clip();
  }
  if (coverage) clipGaps(canvas, coverage);

  // 渐变连续铺两个周期，平移一个周期时卡面始终在渐变范围内。裁切路径固定在卡面上。
  const axis = lightAxis(w, h);
  const dx = axis.x / axis.rate, dy = axis.y / axis.rate;
  const gradient = ctx.createLinearGradient(0, 0, 2 * dx, 2 * dy);
  const origin = lightLane(0, 0) - front, samples = 256;
  for (let i = 0; i <= 2 * samples; i++) {
    const alpha = paperWhite(origin + i / samples);
    gradient.addColorStop(i / (2 * samples), `rgba(255,255,255,${alpha})`);
  }
  ctx.fillStyle = gradient;
  ctx.globalCompositeOperation = 'copy';
  leafer.add(canvas);
  let lastProgress: number | undefined, lastStrength: number | undefined;
  return {
    canvas, coverage, rounded, stamp,
    paint(progress: number, strength: number) {
      if (progress === lastProgress && strength === lastStrength) return;
      const shift = progress - Math.floor(progress) - 1;
      const x = shift * dx, y = shift * dy;
      ctx.setTransform(1, 0, 0, 1, x, y);
      ctx.globalAlpha = strength;
      ctx.fillRect(-x, -y, w, h);
      canvas.paint();
      lastProgress = progress;
      lastStrength = strength;
    },
  };
}
