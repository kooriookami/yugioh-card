import { smooth } from './rarity-math.ts';

export interface Mark {
  offset?: number;
  kind: 'scale' | 'arrow' | 'icon';
  x: number;
  y: number;
  width: number;
  height: number;
}

// 菱形与半透明刻度纸在同一张 SVG 内。用同一列上、下各一行还原纸面渐变及框影，
// 按 A合成 = A宝石 + (1 - A宝石) × A纸面 反求宝石覆盖率，保留偏心尖角和亮部。
function scaleAlpha(box: Mark, ink: Uint8ClampedArray, width: number, x: number, y: number, alpha: number) {
  const top = ink[((box.y - 1) * width + x + (box.offset ?? 0)) * 4 + 3];
  const bottom = ink[((box.y + box.height) * width + x + (box.offset ?? 0)) * 4 + 3];
  const paper = top + (bottom - top) * (y - box.y + 1) / (box.height + 1);
  // 纸面渐变与半透明框影各有一次 8 位取整，留出两级误差。
  return alpha > paper + 2 ? 255 * (alpha - paper) / (255 - paper) : 0;
}

// 箭头只取点亮的红色内芯，魔陷图标保留抗锯齿，灵摆宝石保留完整切面。
export function forEachMark(boxes: Mark[], ink: Uint8ClampedArray, width: number,
  visit: (x: number, y: number, alpha: number, k: number, kind: Mark['kind']) => void) {
  for (const box of boxes) {
    for (let y = box.y; y < box.y + box.height; y++) {
      for (let x = box.x; x < box.x + box.width; x++) {
        const k = (y * width + x + (box.offset ?? 0)) * 4;
        const alpha = ink[k + 3];
        // 红色内芯完整落在不透明的银边内。投影的低 alpha 像素反预乘后会有偏色，不能覆盖底膜。
        if (!alpha || (box.kind === 'arrow' && alpha !== 255)) continue;
        if (box.kind === 'scale') {
          const gem = scaleAlpha(box, ink, width, x, y, alpha);
          if (gem) visit(x, y, gem, k, box.kind);
          continue;
        }
        const mask = box.kind === 'arrow'
          ? smooth(12, 69, ink[k] - ink[k + 2])
          : smooth(8, 43, ink[k] + ink[k + 1] + ink[k + 2]);
        if (mask >= .04) visit(x, y, alpha * mask, k, box.kind);
      }
    }
  }
}
