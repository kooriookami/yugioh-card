import type { ILeafer } from '@leafer-ui/interface';
import { Canvas } from 'leafer-unified';
import { front, lightAxis, lightLane, spot } from './rarity-math.ts';

const paperPeak = .12;

// 使用定版时的覆盖率。即使某个切面当前没有反光，也不能透出纸面高光。
function clipPaper(canvas: Canvas, w: number, h: number, rounded: boolean, coverage?: Uint8ClampedArray) {
  const ctx = canvas.context;
  if (rounded) {
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 24);
    ctx.clip();
  }
  if (!coverage) return;
  // 将每行连续的空白段一次性裁入画布，播放时不再读像素或绘制蒙版。
  ctx.beginPath();
  for (let y = 0, i = 0; y < h; y++) {
    const end = i + w;
    while (i < end) {
      while (i < end && coverage[i]) i++;
      const start = i;
      while (i < end && !coverage[i]) i++;
      if (i > start) ctx.rect(start % w, y, i - start, 1);
    }
  }
  ctx.clip();
  ctx.beginPath();
}

export function createPaperLight(leafer: ILeafer, w: number, h: number, rounded: boolean, coverage?: Uint8ClampedArray) {
  const canvas = new Canvas({ width: w, height: h, pixelRatio: 1, hittable: false, zIndex: 35 });
  clipPaper(canvas, w, h, rounded, coverage);
  const ctx = canvas.context;
  const axis = lightAxis(w, h);
  const dx = axis.x / axis.rate, dy = axis.y / axis.rate;
  // 预绘两个周期，平移一个周期时首尾相接。纸面使用独立的白光峰值。
  const light = ctx.createLinearGradient(0, 0, 2 * dx, 2 * dy);
  for (let i = 0; i <= 256; i++) {
    const d = i / 128 + lightLane(0, 0) - front;
    const shine = .58 * spot(d, .151) + .32 * spot(d, .091) + .10 * spot(d, .044);
    light.addColorStop(i / 256, `rgba(255,255,255,${shine})`);
  }
  ctx.globalCompositeOperation = 'copy';
  ctx.fillStyle = light;
  leafer.add(canvas);
  return {
    canvas, coverage, rounded,
    paint(progress: number, strength: number) {
      const x = (progress - 1) * dx, y = (progress - 1) * dy;
      ctx.setTransform(1, 0, 0, 1, x, y);
      ctx.globalAlpha = paperPeak * strength;
      ctx.fillRect(-x, -y, w, h);
      canvas.paint();
    },
  };
}
