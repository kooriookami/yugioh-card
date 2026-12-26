import type { IImage } from '@leafer-ui/interface';
import { type Canvas, ImageManager } from 'leafer-unified';
import { artworkBoxes, ocgTextBottom } from './frame-layout.ts';

// 灵摆效果栏上框线的上沿，也是上方卡图可见区域的下界。
export const pendulumArtBottom = 1264;

/**
 * 沿 1394 × 2031 底图的金属内沿裁出原始颜色和明暗。保留框外的投影、黑色勾边与四角内凹。
 * 普通卡的效果栏在底框上，灵摆卡的图框、刻度和两个效果栏共用一张遮罩。
 */
export function sampleFrame(canvas: Canvas, artworkMask: IImage, frame: IImage, pendulum: boolean, includeEffect: boolean) {
  const ctx = canvas.context;
  ctx.clearRect(0, 0, canvas.width!, canvas.height!);

  function stamp(node: IImage, rule: CanvasFillRule = 'nonzero') {
    const source = ImageManager.get({ url: node.url! });
    ctx.save();
    try {
      ctx.clip(rule);
      ctx.drawImage(source.view, node.x!, node.y!);
    } finally {
      ctx.restore();
      ImageManager.recycle(source);
    }
  }

  // 角钉的外轮廓为 30 × 30，左右中心距卡边 94。黑色细边和柔光投影留在膜外。
  function studs(top: number) {
    ctx.roundRect(80, top + 1, 28, 28, 3);
    ctx.roundRect(1286, top + 1, 28, 28, 3);
  }

  if (!pendulum) {
    ctx.beginPath();
    const { x, y, width, height } = artworkBoxes.modern;
    ctx.rect(x - 21, y - 21, width + 42, height + 42);
    ctx.rect(x, y, width, height);
    stamp(artworkMask, 'evenodd');
  }

  if (pendulum || includeEffect) {
    ctx.beginPath();
    const top = pendulum ? 352 : 1513;
    const foot = pendulum ? ocgTextBottom.pendulum : ocgTextBottom.full;
    ctx.rect(82, top, 12, foot + 12 - top);
    ctx.rect(1300, top, 12, foot + 12 - top);
    ctx.rect(88, pendulum ? ocgTextBottom.upper : 1507, 1218, 12);
    ctx.rect(88, foot, 1218, 12);
    studs(pendulum ? 1496 : 1504);
    studs(pendulum ? 1896 : 1899);
    if (pendulum) {
      ctx.rect(82, 352, 1230, 12);
      ctx.rect(88, 1265, 1218, 12);
      ctx.rect(194, 1277, 12, 228);
      ctx.rect(1188, 1277, 12, 228);
      studs(1256);
    }
    stamp(pendulum ? artworkMask : frame);
  }
  return ctx.getImageData(0, 0, canvas.width!, canvas.height!).data;
}
