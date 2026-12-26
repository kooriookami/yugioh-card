import type { IImage, IUI } from '@leafer-ui/interface';
import type { YugiohCard } from '../yugioh-card/index.ts';
import { pendulumCenters } from './frame-layout.ts';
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
    boxes.push({ kind, x: Math.floor(x), y: Math.floor(y),
      width: Math.ceil(x + width) - Math.floor(x), height: Math.ceil(y + height) - Math.floor(y) });
  }
  if (card.linkArrowsNode?.visible) {
    for (const arrow of card.linkArrowsNode.children) {
      if ((arrow as IImage).url?.endsWith('-on.svg')) add(arrow, 'arrow');
    }
  } else if (card.spellTrapLabelNode?.visible && card.data.spellTrapIcon) {
    add(card.spellTrapLabelNode.children[1], 'icon');
  } else if (card.data.cardLayout === 'pendulum') {
    // 红蓝菱形嵌在灵摆图框中，使用其设计坐标，保留黑色刻度文字。
    for (const x of pendulumCenters) boxes.push({ kind: 'scale', x: x - 45, y: 1320, width: 90, height: 70 });
  }
  return boxes;
}

// 菱形与半透明刻度纸在同一张 SVG 内。用同一列上、下各一行还原纸面渐变及框影，
// 按 A合成 = A宝石 + (1 - A宝石) × A纸面 反求宝石覆盖率，保留偏心尖角和亮部。
function scaleAlpha(box: Mark, ink: Uint8ClampedArray, width: number, x: number, y: number, alpha: number) {
  const top = ink[((box.y - 1) * width + x) * 4 + 3];
  const bottom = ink[((box.y + box.height) * width + x) * 4 + 3];
  const paper = top + (bottom - top) * (y - box.y + 1) / (box.height + 1);
  // 纸面渐变与半透明框影各有一次 8 位取整，留出两级误差。
  return alpha > paper + 2 ? 255 * (alpha - paper) / (255 - paper) : 0;
}

// 箭头只取点亮的红色内芯，魔陷图标保留抗锯齿，灵摆宝石保留完整切面。
export function forEachMark(boxes: Mark[], ink: Uint8ClampedArray, width: number,
  visit: (x: number, y: number, alpha: number) => void) {
  for (const box of boxes) {
    for (let y = box.y; y < box.y + box.height; y++) {
      for (let x = box.x; x < box.x + box.width; x++) {
        const k = (y * width + x) * 4;
        const alpha = ink[k + 3];
        // 红色内芯完整落在不透明的银边内。投影的低 alpha 像素反预乘后会有偏色，不能覆盖底膜。
        if (!alpha || (box.kind === 'arrow' && alpha !== 255)) continue;
        if (box.kind === 'scale') {
          const gem = scaleAlpha(box, ink, width, x, y, alpha);
          if (gem) visit(x, y, gem);
          continue;
        }
        const mask = box.kind === 'arrow'
          ? smooth(12, 69, ink[k] - ink[k + 2])
          : smooth(8, 43, ink[k] + ink[k + 1] + ink[k + 2]);
        if (mask >= .04) visit(x, y, alpha * mask);
      }
    }
  }
}
