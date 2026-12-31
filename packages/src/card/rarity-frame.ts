import type { IImage, ILeaferImage } from '@leafer-ui/interface';
import { ImageManager } from '#leafer';
import type { LightCanvas } from './light.ts';
import { artworkBoxes, ocgTextBottom } from './frame-layout.ts';

// 灵摆效果栏上框线的上沿，也是上方卡图可见区域的下界。
export const pendulumArtBottom = 1264;

interface Strip { x: number; y: number; width: number; height: number }

// 保持原坐标裁切，避免旋转、缩放 SVG 改变压边的明暗与角钉的抗锯齿。只读回窄条内的原生像素。
function readStrips(canvas: LightCanvas, strips: Strip[]) {
  return strips.map(({ x, y, width, height }) => ({
    x, y, width,
    data: canvas.context.getImageData(x, y, width, height).data,
  }));
}

// 普通卡的效果栏在底框上，灵摆卡则与插画框共用一张素材。缓存只随这两张原图的生命周期保留。
const frames = new WeakMap<object, WeakMap<object, ReturnType<typeof readStrips>>>();

export function sampleFrame(canvas: LightCanvas, artworkMask: IImage, frame: IImage, pendulum: boolean, includeEffect: boolean,
  target: Uint8ClampedArray) {
  const ctx = canvas.context;
  const strips: Strip[] = [];
  const mask = ImageManager.get({ url: artworkMask.url! });
  let paper: ILeaferImage | null = null;

  function stamp(node: IImage, source: ILeaferImage) {
    ctx.save();
    try {
      ctx.clip();
      ctx.drawImage(source.view, node.x!, node.y!);
    } finally {
      ctx.restore();
    }
  }

  function strip(x: number, y: number, width: number, height: number) {
    ctx.rect(x, y, width, height);
    strips.push({ x, y, width, height });
  }

  // 左右角钉中心距卡边 94，和横框一并读回，黑色细边与柔光投影留在膜外。
  function rail(y: number, studs: number) {
    ctx.rect(88, y, 1218, 12);
    ctx.roundRect(80, studs + 1, 28, 28, 3);
    ctx.roundRect(1286, studs + 1, 28, 28, 3);
    strips.push({ x: 80, y: studs + 1, width: 1234, height: 28 });
  }

  function prepare() {
    ctx.clearRect(0, 0, canvas.width!, canvas.height!);
    if (!pendulum) {
      ctx.beginPath();
      const { x, y, width, height } = artworkBoxes.modern;
      strip(x - 21, y - 21, width + 42, 21);
      strip(x - 21, y + height, width + 42, 21);
      strip(x - 21, y, 21, height);
      strip(x + width, y, 21, height);
      stamp(artworkMask, mask);
    }

    if (pendulum || paper) {
      ctx.beginPath();
      const top = pendulum ? 352 : 1513;
      const foot = pendulum ? ocgTextBottom.pendulum : ocgTextBottom.full;
      strip(82, top, 12, foot + 12 - top);
      strip(1300, top, 12, foot + 12 - top);
      rail(pendulum ? ocgTextBottom.upper : 1507, pendulum ? 1496 : 1504);
      rail(foot, pendulum ? 1896 : 1899);
      if (pendulum) {
        strip(82, 352, 1230, 12);
        rail(1265, 1256);
        strip(194, 1277, 12, 228);
        strip(1188, 1277, 12, 228);
      }
      stamp(pendulum ? artworkMask : frame, paper ?? mask);
    }

    return readStrips(canvas, strips);
  }

  try {
    if (!pendulum && includeEffect) paper = ImageManager.get({ url: frame.url! });
    let cache = frames.get(mask.view);
    if (!cache) {
      cache = new WeakMap();
      frames.set(mask.view, cache);
    }
    const key = paper?.view ?? mask.view;
    let sample = cache.get(key);
    if (!sample) {
      sample = prepare();
      cache.set(key, sample);
    }

    // 调用方复用尚未写入的光位图，不分配整卡大小的中间层。
    const stride = canvas.width! * 4;
    for (const { x, y, width, data } of sample) {
      const row = width * 4;
      for (let i = 0, start = y * stride + x * 4; i < data.length; i += row, start += stride) {
        target.set(data.subarray(i, i + row), start);
      }
    }
  } finally {
    if (paper) ImageManager.recycle(paper);
    ImageManager.recycle(mask);
  }
}
