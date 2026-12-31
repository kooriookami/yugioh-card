import type { IImage, IUI } from '@leafer-ui/interface';
import { ImageManager } from '#leafer';
import type { LightCanvas } from './light.ts';
import type { RushDuelCard } from '../rush-duel-card/index.ts';
import type { YugiohCard } from '../yugioh-card/index.ts';
import { pendulumCenters } from './frame-layout.ts';
import type { Mark } from './rarity-marks.ts';

type Face = YugiohCard | RushDuelCard;
type Nodes = (IUI | null)[];
interface Box { x: number; y: number; width: number; height: number }

function drawNodes(canvas: LightCanvas, nodes: Nodes, dx = 0, dy = 0) {
  for (const node of nodes) {
    if (!node?.visible) continue;
    canvas.context.save();
    try {
      canvas.draw(node, { x: node.x! + dx, y: node.y! + dy }, { x: node.scaleX!, y: node.scaleY! });
    } finally {
      canvas.context.restore();
    }
  }
}

function decorations(card: Face) {
  return 'rankNode' in card
    ? [card.attributeNode, card.levelNode, card.rankNode, card.artworkMaskNode, card.linkArrowsNode, card.spellTrapIconNode]
    : [card.cardFrameNode, card.attributeNode, card.maximumAtkNode, card.battleStatsNode, card.levelNode, card.legendMarkNode];
}

// 压纹与分光需要纸面原色。普通墨字不参与取样。
export function stockPixels(card: Face, canvas: LightCanvas, regions?: Box[]) {
  const { cardWidth: w, cardHeight: h } = card;
  const ctx = canvas.context;
  // 局部膜只读开口和图标，保留抗锯齿边缘的实际底色。空卡图不需要回读整张卡。
  if (regions) {
    if (!regions.length) return new Uint8ClampedArray(w * h * 4);
    ctx.save();
    ctx.beginPath();
    for (const box of regions) ctx.rect(box.x, box.y, box.width, box.height);
    ctx.clip();
  }
  ctx.clearRect(0, 0, w, h);
  drawNodes(canvas, ['artworkPaperNode' in card ? card.artworkPaperNode : card.cardFrameNode, ...decorations(card)]);
  if (!regions) return ctx.getImageData(0, 0, w, h).data;
  ctx.restore();
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (const box of regions) {
    const x = Math.max(0, box.x), y = Math.max(0, box.y);
    const width = Math.min(w, box.x + box.width) - x, height = Math.min(h, box.y + box.height) - y;
    if (width <= 0 || height <= 0) continue;
    const patch = ctx.getImageData(x, y, width, height).data;
    const stride = 4 * width;
    for (let row = 0; row < height; row++) {
      pixels.set(patch.subarray(row * stride, (row + 1) * stride), ((y + row) * w + x) * 4);
    }
  }
  return pixels;
}

// 图框的开口只取自素材自身的透明度。按已解码的图像共享，换图或释放资源时不保留旧版。
const openings = new WeakMap<object, Uint8Array>();

export function artworkOpening(card: Face, canvas: LightCanvas, bottom: number) {
  const frame = ('rankNode' in card ? card.artworkMaskNode : card.cardFrameNode)!;
  const source = ImageManager.get({ url: frame.url! });
  try {
    const existing = openings.get(source.view);
    if (existing) return existing;
    const { x, y, width } = card.artworkNode!;
    const height = bottom - y!;
    const ctx = canvas.context;
    ctx.clearRect(x!, y!, width!, height);
    drawNodes(canvas, [frame]);
    const pixels = ctx.getImageData(x!, y!, width!, height).data;
    const alpha = new Uint8Array(width! * height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[4 * i + 3];
    openings.set(source.view, alpha);
    return alpha;
  } finally {
    ImageManager.recycle(source);
  }
}

function bounds(nodes: Nodes): Box | undefined {
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
  for (const node of nodes) {
    if (!node?.visible) continue;
    const box = node.getBounds('render', 'local');
    x = Math.min(x, Math.floor(box.x));
    y = Math.min(y, Math.floor(box.y));
    right = Math.max(right, Math.ceil(box.x + box.width));
    bottom = Math.max(bottom, Math.ceil(box.y + box.height));
  }
  if (right > x && bottom > y) return { x, y, width: right - x, height: bottom - y };
}

interface Patch extends Box {
  nodes: Nodes;
  role: 'symbol' | 'cover' | Mark['kind'];
  row: number;
  offset: number;
  pad: number;
}

// 把分散的素材紧排在同一块临时画布上，一次回读。坐标仍以卡面为原点，光位不跟随裁切移动。
export function sampleSymbols(card: Face, canvas: LightCanvas, coverage: Uint8ClampedArray, fixedSymbols: boolean) {
  const patches: Patch[] = [], icons: Patch[] = [], covers: Patch[] = [], marks: Mark[] = [];
  let width = 0, height = 0;
  function add(nodes: Nodes, role: Patch['role'], box = bounds(nodes)) {
    if (!box) return;
    const pad = role === 'scale' ? 1 : 0;
    patches.push({ ...box, nodes, role, row: height + pad, offset: 0, pad });
    width = Math.max(width, box.width);
    height += box.height + 2 * pad;
  }
  add([card.attributeNode], 'symbol');
  if ('rankNode' in card) {
    // 只取可见星星的并集。隐藏的占位节点也有默认尺寸，不能用它们扩大星列的包围盒。
    for (const group of [card.levelNode, card.rankNode]) {
      if (!group?.visible) continue;
      const row = bounds(group.children);
      if (row) add([group], 'symbol', row);
    }
    if (card.linkArrowsNode?.visible) {
      for (const node of card.linkArrowsNode.children) {
        const active = !fixedSymbols && (node as IImage).url?.endsWith('-on.svg');
        add([node], active ? 'arrow' : 'cover');
      }
    } else if (!fixedSymbols && card.spellTrapIconNode?.visible) {
      add([card.spellTrapIconNode], 'icon');
    } else if (!fixedSymbols && card.data.cardLayout === 'pendulum') {
      // 菱形嵌在半透明纸面内，需要上下各留一行以估计纸面渐变。
      for (const x of pendulumCenters) {
        add([card.artworkMaskNode], 'scale', { x: x - 45, y: 1320, width: 90, height: 70 });
      }
    }
  } else {
    add([card.levelNode], 'symbol');
    add([card.maximumAtkNode, card.battleStatsNode], 'cover');
    add([card.legendMarkNode], 'cover');
  }

  const ctx = canvas.context;
  ctx.clearRect(0, 0, width, height);
  for (const patch of patches) {
    const { x, y, row, pad, role } = patch;
    patch.offset = (row - y) * width - x;
    if (role === 'symbol') icons.push(patch);
    if (role === 'cover' || role === 'arrow') covers.push(patch);
    if (role !== 'symbol' && role !== 'cover') marks.push({ ...patch, kind: role });
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, row - pad, patch.width, patch.height + 2 * pad);
    ctx.clip();
    drawNodes(canvas, patch.nodes, -x, row - y);
    ctx.restore();
  }
  const pixels = width && height ? ctx.getImageData(0, 0, width, height).data : new Uint8ClampedArray();
  // 连接箭头与 RD 数值栏不会同时出现。借用尚未填充的最终覆盖率，避免独立的整卡遮罩。
  for (const patch of covers) {
    const left = Math.max(0, patch.x), right = Math.min(card.cardWidth, patch.x + patch.width);
    const bottom = Math.min(card.cardHeight, patch.y + patch.height);
    for (let y = Math.max(0, patch.y); y < bottom; y++) {
      for (let x = left; x < right; x++) {
        coverage[y * card.cardWidth + x] = pixels[4 * (y * width + x + patch.offset) + 3];
      }
    }
  }
  return { pixels, width, icons, marks, hasCovers: covers.length > 0 };
}

export interface Artwork extends Box {
  pixels: Uint8ClampedArray;
}

// 使用原图的 cover / top 取景。浮雕需要卡图边缘以外的邻近像素，连续覆膜需要整卡原色。
interface Crop { whole: boolean; pad: number; bottom: number }

export function sampleArtwork(card: Face, canvas: LightCanvas, { whole, pad, bottom }: Crop): Artwork | undefined {
  const { artworkNode: art, cardWidth: w, cardHeight: h } = card;
  if (!whole && !art?.visible) return;
  // 主体估计使用完整原画，普通覆膜只读到灵摆文字栏上沿。
  const box = whole ? { x: 0, y: 0, width: w, height: h }
    : { x: art!.x! - pad, y: art!.y! - pad, width: art!.width! + 2 * pad, height: pad ? art!.height! + 2 * pad : bottom - art!.y! };
  const ctx = canvas.context;
  ctx.clearRect(box.x, box.y, box.width, box.height);
  if (whole) drawNodes(canvas, ['artworkPaperNode' in card ? card.artworkPaperNode : card.cardFrameNode]);
  if (art?.visible) {
    const source = ImageManager.get({ url: card.data.artwork });
    ctx.save();
    try {
      const scale = Math.max(art.width! / source.width, art.height! / source.height);
      if (whole) {
        ctx.beginPath();
        ctx.rect(art.x!, art.y!, art.width!, art.height!);
        ctx.clip();
      }
      ctx.drawImage(source.view, art.x! + (art.width! - source.width * scale) / 2, art.y!, source.width * scale, source.height * scale);
    } finally {
      ctx.restore();
      ImageManager.recycle(source);
    }
  }
  if (whole) drawNodes(canvas, decorations(card));
  try {
    return { ...box, pixels: ctx.getImageData(box.x, box.y, box.width, box.height).data };
  } catch (error) {
    if (!(error instanceof Error && error.name === 'SecurityError')) throw error;
    // 外部图片最后读取，跨域限制不会连带影响图框、底纸和图标。
  }
}
