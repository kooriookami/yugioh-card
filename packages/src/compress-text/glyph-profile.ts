import type { FontGlyph } from '../utils/font-info.ts';
import { jpUnitsPerEm } from './jp-units.ts';

// 以 1000 UPM 为基准。相向笔画在高度上每错开 1u，可多收紧 verticalWeight 个单位的轮廓距离。
const verticalWeight = 0.75;
const pitch = 4;
const rows = jpUnitsPerEm / pitch;
const bottom = -140;

// 从下往上、从上往下各扫描一次。默认上下错开相同高度时的代价相等。
function spread(edge: Float32Array | Float64Array, up: number, down = up) {
  for (let i = 1; i < rows; i++) edge[i] = Math.min(edge[i], edge[i - 1] + up);
  for (let i = rows - 2; i >= 0; i--) edge[i] = Math.min(edge[i], edge[i + 1] + down);
}

// 将路径按 4u 高度分组。每组取两条水平线，在同一基线下记录最外侧笔画。
// 与扫描实验所用的 FreeType 512px 灰度轮廓相比，向量采样存在少量取整差异。
function profile(glyph: FontGlyph, scale: number) {
  const commands = glyph.path?.commands;
  if (!commands?.length) return null;
  const left = new Float32Array(rows).fill(Infinity);
  const right = new Float32Array(rows).fill(Infinity);
  const width = glyph.advanceWidth * scale;
  let x = 0, y = 0, startX = 0, startY = 0;
  function line(bx: number, by: number) {
    const lo = Math.max(0, Math.ceil((Math.min(y, by) - bottom - 1) / 2));
    const hi = Math.min(rows * 2, Math.ceil((Math.max(y, by) - bottom - 1) / 2));
    for (let j = lo; j < hi; j++) {
      const h = bottom + j * 2 + 1;
      const pos = x + (bx - x) * (h - y) / (by - y);
      const i = j >> 1;
      left[i] = Math.min(left[i], pos);
      right[i] = Math.min(right[i], width - pos);
    }
    x = bx;
    y = by;
  }
  function cubic(ax: number, ay: number, bx: number, by: number, cx: number, cy: number) {
    const sx = x;
    const sy = y;
    const d = Math.max(Math.abs(sx - 2 * ax + bx), Math.abs(sy - 2 * ay + by),
      Math.abs(ax - 2 * bx + cx), Math.abs(ay - 2 * by + cy));
    const n = Math.min(256, Math.max(1, Math.ceil(Math.sqrt(3 * d))));
    for (let j = 1; j <= n; j++) {
      const t = j / n;
      const u = 1 - t;
      line(u ** 3 * sx + 3 * u * t * (u * ax + t * bx) + t ** 3 * cx,
        u ** 3 * sy + 3 * u * t * (u * ay + t * by) + t ** 3 * cy);
    }
  }
  for (const { command, args } of commands) {
    if (!args.every(Number.isFinite)) return null;
    const [a, b, c, d, e, f] = args.map(v => v * scale);
    switch (command) {
      case 'moveTo':
        startX = x = a;
        startY = y = b;
        break;
      case 'lineTo':
        line(a, b);
        break;
      case 'bezierCurveTo':
        cubic(a, b, c, d, e, f);
        break;
      case 'quadraticCurveTo':
        cubic((x + 2 * a) / 3, (y + 2 * b) / 3, (c + 2 * a) / 3, (d + 2 * b) / 3, c, d);
        break;
      case 'closePath':
        line(startX, startY);
        break;
      default:
        return null;
    }
  }
  const lo = right.findIndex(Number.isFinite);
  if (lo < 0) return null;
  const hi = right.findLastIndex(Number.isFinite);
  const rawLeft = left.slice();
  spread(left, pitch * verticalWeight);
  return { left, right, rawLeft, lo, hi };
}

// 字形对象随实际加载的字体释放。只有参与字偶距计算的字形需要读取路径。
const profiles = new WeakMap<FontGlyph, ReturnType<typeof profile>>();
const getProfile = (glyph: FontGlyph, units: number) => {
  if (!profiles.has(glyph)) {
    try {
      profiles.set(glyph, profile(glyph, jpUnitsPerEm / units));
    } catch {
      profiles.set(glyph, null);
    }
  }
  return profiles.get(glyph);
};

/** D = min(R(y) + L(z) + verticalWeight × |y−z|)，两字按原生 advance 排列。 */
export const getContourDistance = (a: FontGlyph, b: FontGlyph, units: number) => {
  const first = getProfile(a, units);
  const second = getProfile(b, units);
  if (!first || !second) return null;
  let distance = Infinity;
  for (let i = 0; i < rows; i++) distance = Math.min(distance, first.right[i] + second.left[i]);
  return Number.isFinite(distance) ? distance : null;
};

/** 长音符横画很窄。分别量邻字上下错位的最近距离和横画大部分高度所见的留白。 */
export function getLongMarkDistances(a: FontGlyph, b: FontGlyph, units: number, markFirst: boolean) {
  const bar = getProfile(markFirst ? a : b, units);
  const other = getProfile(markFirst ? b : a, units);
  if (!bar || !other) return;
  const edge = markFirst ? bar.right : bar.rawLeft;
  const side = markFirst ? other.left : other.right.slice();
  if (!markFirst) spread(side, pitch * verticalWeight);
  // 感知距离以横画高度为准，邻字的笔画在横画下方和上方时分别按 0.85 和 1.2 计。
  const weighted = new Float64Array(markFirst ? other.rawLeft : other.right);
  spread(weighted, pitch * 0.85, pitch * 1.2);
  let nearest = Infinity;
  const distances = [];
  for (let i = bar.lo; i <= bar.hi; i++) {
    if (!Number.isFinite(edge[i])) continue;
    nearest = Math.min(nearest, edge[i] + weighted[i]);
    distances.push(edge[i] + side[i]);
  }
  distances.sort((a, b) => a - b);
  return { nearest, typical: distances[Math.ceil(distances.length * 2 / 3) - 1] };
}

/** 卡名按相邻轮廓共同覆盖的高度估计疏密，减轻孤立的浊点等笔画对整对字的影响。 */
export function getTitleDistance(a: FontGlyph, b: FontGlyph, units: number) {
  const first = getProfile(a, units);
  const second = getProfile(b, units);
  if (!first || !second) return null;
  // 交集上下各放宽 32u，至少保留基线上方 104–544u，以免长音符只剩一条窄带。
  const lo = Math.min((104 - bottom) / pitch, Math.max(first.lo, second.lo) - 32 / pitch);
  const hi = Math.max((544 - bottom) / pitch, Math.min(first.hi, second.hi) + 1 + 32 / pitch);
  const right = first.right.slice();
  const left = second.rawLeft.slice();
  for (const edge of [right, left]) {
    edge.fill(Infinity, 0, Math.max(0, lo));
    edge.fill(Infinity, hi);
    spread(edge, pitch * 0.5);
  }
  // 以 120u 为尺度对较近的笔画加权。完整轮廓的最近距离另作防碰撞约束。
  let weight = 0;
  for (let i = 0; i < rows; i++) weight += Math.exp(-(right[i] + left[i]) / 120);
  return weight > 0 ? -120 * Math.log(weight / rows) : null;
}
