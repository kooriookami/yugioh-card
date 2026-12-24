import type { IImage, IUI } from '@leafer-ui/interface';
import type { YugiohCard } from '../yugioh-card/index.ts';
import { cosine, noise } from './foil-math.ts';
import type { SymbolSurface } from './rarity-icons.ts';
import { cycle, front, gain, iconProfile as bell, lightLane, smooth, type Film } from './rarity-math.ts';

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
  if (kind === 'arrow') return smooth(12, 69, r - Math.min(g, b)) * (.81 + .19 * smooth(144, 235, r));
  if (kind === 'icon') return smooth(8, 43, r + g + b) * (.60 + .4 * smooth(30, 208, g));
  const left = x < 600;
  const u = (x + .5 - (left ? 143.6 : 1250.6)) / 44.65, v = (y + .5 - 1354.7) / 34.9;
  const metric = Math.max(Math.abs(v + u * .77), Math.abs(v - u * .77) * .96);
  const shape = Math.abs(u) + Math.abs(v) * ((left ? u : -u) < .30 ? .8 : 1.20);
  return smooth(12, 54, Math.max(r, b) - Math.min(r, g, b)) * (1 - smooth(1.08, 1.15, shape))
    + .29 * (1 - smooth(.76, .92, metric));
}

export function area(box: Pick<Mark, 'width' | 'height'>) {
  return box.width * box.height;
}

// 星星与属性之后的表项用于异形标记。只记录有颜色的像素，不让周围的黑边或透明区闪光。
export function prepareMarkLight(boxes: Mark[], ink: Uint8ClampedArray, surface: SymbolSurface, cross?: Film) {
  const { width: w, height: h, map, coverage, tone, table, extraOffset: start } = surface;
  const size = boxes.reduce((sum, box) => sum + area(box), 0);
  const phase = new Float32Array(size), hue = new Float32Array(size);
  const pigment = new Uint8ClampedArray(3 * size);
  const source = cross ? new Uint32Array(size) : null;
  let count = 0;
  for (const { x: x0, y: y0, width, height, kind } of boxes) {
    const center = lightLane((x0 + width / 2) / w, (y0 + height / 2) / h) - front;
    for (let y = y0; y < y0 + height; y++) {
      for (let x = x0; x < x0 + width; x++) {
        const p = y * w + x, k = 4 * p;
        if (!ink[k + 3]) continue;
        const r = ink[k], g = ink[k + 1], b = ink[k + 2];
        const target = response(kind, x, y, r, g, b);
        if (target < .04) continue;
        const i = count++;
        map[p] = start + i;
        // 灵摆菱形可能与半透明卡图重叠。独立高光只使用一个表项，无需采样全息底版。
        if (tone) tone[p] = 0;
        coverage[p] = ink[k + 3] * target;
        table[4 * (start + i) + 3] = 255;
        pigment[i * 3] = r;
        pigment[i * 3 + 1] = g;
        pigment[i * 3 + 2] = b;
        const u = (x + .5 - x0) / width - .5, v = (y + .5 - y0) / height - .5;
        const at = lightLane((x + .5) / w, (y + .5) / h) - front;
        phase[i] = center + 1.70 * (at - center) + .012 * Math.abs(u + v);
        if (cross && source) {
          // 刻度处已扣除纸面，重新按卡面坐标取膜，避免沿用空白或下方的金属框。
          source[i] = cross.index(x + .5, y + .5, false, 0) * 4;
          continue;
        }
        const gx = (x + 4) / 6.2, gy = (y + 1.5) / 7.5, tx = Math.floor(gx), ty = Math.floor(gy);
        const f = noise(tx, 0, 531), m = noise(tx, ty, 341);
        hue[i] = .15 + .56 * f + .14 * m;
      }
    }
  }
  return (progress: number) => {
    for (let i = 0; i < count; i++) {
      const d = cycle(phase[i] - progress), body = .24 * bell(d / .108);
      const high = .37 * bell(d / .028) + .16 * bell((d + .035) / .007) + .14 * bell((d - .19) / .026);
      for (let c = 0; c < 3; c++) {
        let color = pigment[3 * i + c];
        if (source) {
          const k = source[i];
          color += (table[k + c] - color) * table[k + 3] / 255;
          table[4 * (start + i) + c] = color + (255 - color) * gain * high;
          continue;
        }
        const spectral = .5 + .5 * cosine(2 * Math.PI * (hue[i] - .66 * d - c / 3));
        const lift = gain * Math.min(.94, high + body * (.25 + .67 * spectral));
        table[4 * (start + i) + c] = color + (255 - color) * lift;
      }
    }
  };
}
