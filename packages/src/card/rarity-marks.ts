import type { IImage, IUI } from '@leafer-ui/interface';
import type { YugiohCard } from '../yugioh-card/index.ts';
import { smooth } from './rarity-math.ts';

interface Mark {
  kind: 'scale' | 'arrow' | 'icon';
  x: number;
  y: number;
  width: number;
  height: number;
}

export function visibleMarks(card: YugiohCard) {
  const boxes: Mark[] = [];
  function add(node: IUI, kind: Mark['kind']) {
    const { x, y, width, height } = node.getBounds('box', 'local');
    if (!width || !height) return;
    // 魔陷图标跟随右括号排版，坐标可能不在整像素上。
    boxes.push({ kind, x: Math.floor(x), y: Math.floor(y),
      width: Math.ceil(x + width) - Math.floor(x), height: Math.ceil(y + height) - Math.floor(y) });
  }
  if (card.linkArrowsNode?.visible) {
    for (const arrow of card.linkArrowsNode.children) {
      if ((arrow as IImage).url?.endsWith('-on.png')) add(arrow, 'arrow');
    }
  } else if (card.spellTrapLabelNode?.visible && card.data.spellTrapIcon) {
    add(card.spellTrapLabelNode.children[1], 'icon');
  } else if (card.data.cardLayout === 'pendulum') {
    // 红蓝菱形嵌在灵摆图框中，使用其设计坐标，保留黑色刻度文字。
    for (const x of [97, 1204]) boxes.push({ kind: 'scale', x, y: 1318, width: 94, height: 73 });
  }
  return boxes;
}

function response(kind: Mark['kind'], x: number, y: number, r: number, g: number, b: number) {
  if (kind === 'arrow') return smooth(12, 69, r - Math.min(g, b));
  if (kind === 'icon') return smooth(8, 43, r + g + b);
  const left = x < 600;
  const u = (x + .5 - (left ? 143.6 : 1250.6)) / 44.65, v = (y + .5 - 1354.7) / 34.9;
  const metric = Math.max(Math.abs(v + u * .77), Math.abs(v - u * .77) * .96);
  const shape = Math.abs(u) + Math.abs(v) * ((left ? u : -u) < .30 ? .8 : 1.20);
  return smooth(12, 54, Math.max(r, b) - Math.min(r, g, b)) * (1 - smooth(1.08, 1.15, shape))
    + .29 * (1 - smooth(.76, .92, metric));
}

// 只提取标记的有色轮廓。透明处、黑边和刻度数字沿用下方的卡面。
export function forEachMark(boxes: Mark[], ink: Uint8ClampedArray, width: number,
  visit: (x: number, y: number, alpha: number) => void) {
  for (const box of boxes) {
    for (let y = box.y; y < box.y + box.height; y++) {
      for (let x = box.x; x < box.x + box.width; x++) {
        const k = (y * width + x) * 4;
        if (!ink[k + 3]) continue;
        const mask = response(box.kind, x, y, ink[k], ink[k + 1], ink[k + 2]);
        if (mask >= .04) visit(x, y, ink[k + 3] * Math.min(1, mask));
      }
    }
  }
}
