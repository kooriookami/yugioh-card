import type { IImage, ILeafer } from '@leafer-ui/interface';
import { Canvas } from 'leafer-unified';
import { cycle, front, gain, lightAxis, lightLane, smooth, spot, whiteBand } from './rarity-math.ts';

const paperPeak = .28;
type StampLight = ReturnType<typeof createStampLight>;

// 将每行连续的空白段一次性裁入纸面。局部素材还要保留包围盒之外的区域。
function clipGaps(canvas: Canvas, coverage: Uint8ClampedArray, region = canvas, stride = 1) {
  const ctx = canvas.context;
  const x = region.x!, y = region.y!, w = region.width!, h = region.height!;
  ctx.beginPath();
  if (region !== canvas) {
    ctx.rect(0, 0, canvas.width!, canvas.height!);
    ctx.rect(x, y, w, h);
  }
  for (let row = 0; row < h; row++) {
    const offset = row * w * stride + stride - 1;
    let col = 0;
    while (col < w) {
      while (col < w && coverage[offset + col * stride]) col++;
      const start = col;
      while (col < w && !coverage[offset + col * stride]) col++;
      if (col > start) ctx.rect(x + start, y + row, col - start, 1);
    }
  }
  ctx.clip('evenodd');
  ctx.beginPath();
}

// 预绘两个周期，平移一个周期时首尾相接。局部画布按整卡坐标取光。
function whiteSweep(canvas: Canvas, w: number, h: number, profile: (d: number) => number, steps = 128) {
  const ctx = canvas.context;
  const axis = lightAxis(w, h);
  const dx = axis.x / axis.rate, dy = axis.y / axis.rate;
  const light = ctx.createLinearGradient(0, 0, 2 * dx, 2 * dy);
  for (let i = 0; i <= 2 * steps; i++) {
    const d = i / steps + lightLane(0, 0) - front;
    light.addColorStop(i / (2 * steps), `rgba(255,255,255,${profile(d)})`);
  }
  ctx.fillStyle = light;
  return (progress: number, strength: number) => {
    const x = (progress - 1) * dx - canvas.x!, y = (progress - 1) * dy - canvas.y!;
    ctx.setTransform(1, 0, 0, 1, x, y);
    ctx.globalAlpha = strength;
    ctx.fillRect(-x, -y, canvas.width!, canvas.height!);
    canvas.paint();
  };
}

export function createStampLight(leafer: ILeafer, w: number, h: number, stamp: IImage, image = stamp.image!.view) {
  const x = stamp.x!, y = stamp.y!, width = stamp.width!, height = stamp.height!;
  const canvas = new Canvas({ x, y, width, height, pixelRatio: 1, hittable: false, zIndex: 27 });
  const ctx = canvas.context;
  const sweep = whiteSweep(canvas, w, h, d => {
    const tail = 1 - smooth(.09, .14, Math.abs(cycle(d)));
    return tail * (.10 * spot(d, .096) + .38 * spot(d, .048) + .52 * spot(d, .022));
  }, 256);
  leafer.add(canvas);
  let lastProgress: number | undefined, lastStrength: number | undefined;
  return {
    canvas, image,
    paint(progress: number, strength: number) {
      if (progress === lastProgress && strength === lastStrength) return;
      // 直接用原图的透明度裁切白光，原图独立保留在下层。
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(image, 0, 0, width, height);
      ctx.globalCompositeOperation = 'source-in';
      sweep(progress, gain * strength);
      lastProgress = progress;
      lastStrength = strength;
    },
  };
}

export function createPaperLight(leafer: ILeafer, w: number, h: number, rounded: boolean, coverage?: Uint8ClampedArray, stamp?: StampLight) {
  const canvas = new Canvas({ width: w, height: h, pixelRatio: 1, hittable: false, zIndex: 35 });
  const ctx = canvas.context;
  if (stamp) {
    // 只读钢印小图的 Alpha，复用纸面画布，不修改罕贵度自己的覆盖率。
    const width = stamp.canvas.width!, height = stamp.canvas.height!;
    ctx.drawImage(stamp.image, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    ctx.clearRect(0, 0, width, height);
    clipGaps(canvas, pixels, stamp.canvas, 4);
  }
  if (rounded) {
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 24);
    ctx.clip();
  }
  if (coverage) clipGaps(canvas, coverage);
  const sweep = whiteSweep(canvas, w, h, d => .25 * spot(d, .151) + .14 * spot(d, .091) + .61 * whiteBand(d));
  ctx.globalCompositeOperation = 'copy';
  leafer.add(canvas);
  let lastProgress: number | undefined, lastStrength: number | undefined;
  return {
    canvas, coverage, rounded, stamp,
    paint(progress: number, strength: number) {
      if (progress === lastProgress && strength === lastStrength) return;
      sweep(progress, paperPeak * strength);
      lastProgress = progress;
      lastStrength = strength;
    },
  };
}
