import type { IImage } from '@leafer-ui/interface';
import { type Canvas, ImageManager } from 'leafer-unified';

// 灵摆效果栏上框线的上沿，也是上方卡图可见区域的下界。
export const pendulumArtBottom = 1265;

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

  // 两条横边的高度不同。四颗圆角饰钉都向栏内凸出，不能用等宽描边代替。
  function studs(top: number, height: number) {
    ctx.roundRect(79, top, 29, height, 4);
    ctx.roundRect(1285, top, 29, height, 4);
  }

  if (!pendulum) {
    ctx.beginPath();
    ctx.rect(149, 354, 1096, 1096);
    ctx.rect(170, 375, 1054, 1054);
    stamp(artworkMask, 'evenodd');
  }

  if (pendulum || includeEffect) {
    ctx.beginPath();
    const top = pendulum ? 352 : 1511;
    ctx.rect(82, top, 12, 1918 - top);
    ctx.rect(1299, top, pendulum ? 12 : 13, 1918 - top);
    ctx.rect(88, 1506, 1217, 11);
    ctx.rect(88, 1912, 1217, pendulum ? 12 : 13);
    studs(pendulum ? 1497 : 1503, 28);
    studs(1898, 28);
    if (pendulum) {
      ctx.rect(82, 352, 1229, 12);
      ctx.rect(88, pendulumArtBottom, 1217, 12);
      ctx.rect(194, 1277, 13, 229);
      ctx.rect(1186, 1277, 13, 229);
      studs(1256, 29);
    }
    stamp(pendulum ? artworkMask : frame);
  }
  return ctx.getImageData(0, 0, canvas.width!, canvas.height!).data;
}
