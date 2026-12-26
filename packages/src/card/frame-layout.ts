import type { IGroup, ILeafer, IRect } from '@leafer-ui/interface';
import { Group, Image } from 'leafer-unified';
import type { YugiohStyle } from './style-types.ts';
import { leaferVisibility } from '../utils/index.ts';

// 600 ppi 设计坐标。插画略压在开口内沿下，阴影留白已计入罩层的位置。
export const artworkBoxes = {
  modern: { x: 170, y: 375, width: 1054, height: 1054 },
  pendulum: { x: 94, y: 364, width: 1206, height: 1206 },
  series2: { x: 202, y: 468, width: 990, height: 1100 },
  rush: { x: 70, y: 200, width: 1254, height: 1260 },
  fieldCenter: { x: 90, y: 86, width: 1308, height: 1907 },
} as const;

export function setArtwork(node: IRect, layout: keyof typeof artworkBoxes, url: string) {
  node.set({
    ...artworkBoxes[layout],
    fill: url ? { type: 'image', url, mode: 'cover', align: 'top' } : undefined,
    visible: leaferVisibility(url),
    zIndex: 10,
  });
}

// 文字纸下沿和攻守分隔线与 SVG、罕贵度遮罩共用整卡坐标。
export const ocgTextBottom = { upper: 1505, stats: 1845, pendulum: 1912, full: 1914 } as const;

export function ocgTextBox(area: keyof typeof ocgTextBottom,
  style: Pick<YugiohStyle['cardText'], 'top' | 'sideBearingMode' | 'fontFamily'>, top = style.top) {
  const upper = area === 'upper';
  // 余量跟随实际字体预设。英文默认字体需要下伸留白，日文正文可借用末行的 3 px 行距。
  const allowance = style.fontFamily === 'ygo-en' ? -8 : !upper && style.sideBearingMode === 'optical' ? 3 : 0;
  return { x: upper ? 222 : 111, y: top, width: upper ? 950 : 1172, height: ocgTextBottom[area] - top + allowance };
}

// 先按整行中心排布，再取左右对应的整数坐标，避免按取整后的步长累计误差。
const starRows = {
  modern: {
    half: 44, centerY: 291,
    regular: [190, 282, 374, 466, 559, 651, 743, 835, 928, 1020, 1112, 1204],
    full: [143, 236, 328, 420, 512, 605, 697, 789, 882, 974, 1066, 1158, 1251],
  },
  series2: {
    half: 46, centerY: 362,
    regular: [217, 313, 409, 505, 601, 697, 793, 889, 985, 1081, 1177],
    full: [169, 265, 361, 457, 553, 649, 745, 841, 937, 1033, 1129, 1225],
  },
} as const;

export function setStars(leafer: ILeafer, node: IGroup | null, baseImage: string, kind: 'level' | 'rank' | 'series2', count: number, visible: boolean) {
  const { regular, full, half, centerY } = starRows[kind === 'series2' ? 'series2' : 'modern'];
  const row = count >= full.length ? full : regular;
  const rank = kind === 'rank';
  const url = baseImage + (rank ? '/rank.svg' : '/level.svg');
  if (!node) {
    node = new Group({ zIndex: 10 });
    for (let i = 0; i < full.length; i++) node.add(new Image());
    leafer.add(node);
  }
  node.visible = visible;
  node.children.forEach((star, index) => {
    const active = visible && index < count;
    const center = row[rank ? index : row.length - 1 - index];
    star.set({
      url: active ? url : '',
      x: center === undefined ? 0 : center - half,
      y: centerY - half,
      visible: active,
    });
  });
  return node;
}

// 正向箭头的底边占满插画开口外的最后 1 px，和内框共线。四角斜箭头跨过开口。
export const linkDirections = [
  ['up', 556, 278], ['right-up', 1130, 301], ['right', 1223, 761], ['right-down', 1130, 1335],
  ['down', 556, 1428], ['left-down', 96, 1335], ['left', 73, 761], ['left-up', 96, 301],
] as const;

export const pendulumCenters = [144, 1250] as const;
