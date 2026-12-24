import type { ILeafer, IUI } from '@leafer-ui/interface';
import { Canvas, ImageManager, LeaferEvent } from 'leafer-unified';
import type { RushDuelCard } from '../rush-duel-card/index.ts';
import type { YugiohCard } from '../yugioh-card/index.ts';
import type { LightLayer } from './light.ts';
import { sampleFrame } from './rarity-frame.ts';
import { prepareIconLight, type IconRegion } from './rarity-icons.ts';
import { makeFilm, ocgRarities, rushRarities, smooth, type Rarity } from './rarity-light.ts';
import { createProjector } from './rarity-webgl.ts';

type Face = YugiohCard | RushDuelCard;
interface Plate {
  keys: unknown[];
  destroy: () => void;
  prepare: () => void;
  paint: LightLayer;
}

const plates = new WeakMap<ILeafer, Plate | null>();

function sample(canvas: Canvas, nodes: (IUI | null)[], width: number, height: number) {
  canvas.context.clearRect(0, 0, width, height);
  for (const node of nodes) {
    if (!node?.visible) continue;
    // Canvas.draw 会留下最后一个子节点的坐标变换，下一块蒙版必须从卡片原点清空。
    canvas.context.save();
    canvas.draw(node, { x: node.x!, y: node.y! });
    canvas.context.restore();
  }
  return canvas.context.getImageData(0, 0, width, height).data;
}

function iconRegions(card: Face) {
  const regions: IconRegion[] = [];
  function add(node: IUI | null, kind: IconRegion['kind']) {
    if (!node?.visible) return;
    const { x, y, width, height } = node.getBounds('box', 'local');
    if (width && height) regions.push({ x, y, width, height, kind });
  }
  if ('rankNode' in card) {
    // 等级从右往左排，阶级从左往右排。按实际横坐标统一切面的顺序。
    for (const group of [card.levelNode, card.rankNode]) {
      if (!group?.visible) continue;
      for (const node of group.children) add(node, 'star');
    }
    regions.sort((a, b) => a.x - b.x);
  } else if (card.levelNode?.visible) {
    add(card.levelNode.children[0], 'rush-star');
  }
  add(card.attributeNode, 'rankNode' in card ? 'attribute' : 'rush-attribute');
  return regions;
}

/** 只从已经加载的图层读取覆盖范围。文字、注音、链接箭头和防伪标在膜面上方单独绘制。 */
function prepareFilm(card: Face, mode: Rarity, canvas: Canvas) {
  const { cardWidth: w, cardHeight: h, artworkNode: art, data } = card;
  const rush = !('rankNode' in card);
  const pendulum = data.cardLayout === 'pendulum';
  const gold = mode === 'gr' || mode === 'gser';
  const metal = gold || mode === 'pser';
  const edgeWidth = rush ? 44 : 47;
  const full = mode === 'pser' || mode === 'dt' || mode === 'hr';
  const regions = mode === 'pser' || mode === 'gser' ? iconRegions(card) : [];
  const film = makeFilm(mode, w, h, regions.reduce((sum, box) => sum + box.width * box.height, 0));
  let lightIcons: ReturnType<typeof prepareIconLight> | undefined;
  const map = new Uint32Array(w * h);
  const coverage = new Uint8ClampedArray(w * h);
  const tone = mode === 'hr' ? new Uint8ClampedArray(w * h) : null;
  const buffer = canvas.context.createImageData(w, h);
  const pixels = new Uint32Array(buffer.data.buffer);
  const colours = new Uint32Array(film.table.buffer);

  // 单独采样卡图，避免将跨域图片的读取限制传递给输出画布。
  const scratch = new Canvas({ width: w, height: h, pixelRatio: 1, contextSettings: { willReadFrequently: true } });
  try {
    const mask = sample(scratch, [card.artworkMaskNode], w, h);
    const stats = rush ? sample(scratch, [card.maximumAtkNode, card.battleStatsNode], w, h) : null;
    const symbols = [card.attributeNode, card.levelNode, rush ? null : card.rankNode];
    const icons = sample(scratch, symbols, w, rush ? h : 340);
    const frame = metal && !rush ? sampleFrame(scratch, card.artworkMaskNode!, card.cardFrameNode!, pendulum, gold) : null;
    const left = art!.x!, top = art!.y!, right = left + art!.width!, bottom = top + art!.height!;
    let image: Uint8ClampedArray | undefined;
    if (art?.visible) {
      // 原图按与 artworkNode 相同的 cover / top 取景。绘制节点本身会替换缩放预览中的 Leafer 图案缓存。
      const source = ImageManager.get({ url: data.artwork });
      try {
        const scale = Math.max(art.width! / source.width, art.height! / source.height);
        scratch.context.clearRect(0, 0, w, h);
        scratch.context.drawImage(source.view, left + (art.width! - source.width * scale) / 2, top, source.width * scale, source.height * scale);
        image = scratch.context.getImageData(0, 0, w, h).data;
      } catch (error) {
        if (!(error instanceof Error && error.name === 'SecurityError')) throw error;
      } finally {
        ImageManager.recycle(source);
      }
    }
    const lightness = (i: number) => (image![i] * .2126 + image![i + 1] * .7152 + image![i + 2] * .0722) / 255;
    for (let y = 0, p = 0; y < h; y++) {
      for (let x = 0; x < w; x++, p++) {
        const k = p * 4;
        const dx = Math.min(x, w - 1 - x), dy = Math.min(y, h - 1 - y);
        if (data.roundCorners && dx < 24 && dy < 24 && (23.5 - dx) ** 2 + (23.5 - dy) ** 2 > 24 ** 2) continue;
        const edge = dx < 48 || dy < 48;
        const inBox = x >= left && x < right && y >= top && y < bottom;
        const artRim = pendulum
          ? dx >= 81 && y >= 352 && (y < 364 || dx < 95 && y < 1508)
          : !inBox && x >= left - 22 && x < right + 22 && y >= top - 22 && y < bottom + 22;
        const outer = metal && (dx < edgeWidth || dy < edgeWidth);
        const trim = frame ? frame[k + 3] : 0;
        if (outer || trim) {
          // 外边使用金属底。内框用原图的明暗保留压纹，银色图框透出下方的斜面。
          const level = outer ? 0 : (frame![k] + 2 * frame![k + 1] + frame![k + 2]) / 4;
          const mid = pendulum ? 76 : y >= 1500 ? 110 : 92;
          const relief = outer ? 0 : (level - mid) / 190;
          coverage[p] = outer ? 255 : trim * (gold ? 1 : .68);
          map[p] = film.index(x + .5, y + .5, true, relief);
          continue;
        }
        const text = rush ? y > 1445 : (dx > 84 && y > 1510 && y < 1929) || (pendulum && y >= 1250 && y < 1500);
        const icon = k < icons.length ? icons[k + 3] / 255 : 0;
        const artAlpha = inBox ? (1 - mask[k + 3] / 255) * (1 - icon) : 0;
        if (!full && !icon && !artAlpha) continue;
        let open = 1, slope = 0;
        if (artAlpha && image) {
          const l = lightness(k);
          const warm = Math.max(image[k], image[k + 1]) - image[k + 2];
          const armour = smooth(.14, .72, l) * (1 - smooth(.035, .22, warm / 255));
          open = (.54 + .46 * smooth(.02, .21, l)) * (1 - .79 * armour);
          if (tone) {
            tone[p] = 1 + 254 * (smooth(.075, .99, l) + .08 * armour);
          } else if (mode === 'rr') {
            const relief = .74 * (lightness(k + 12) - lightness(k - 12))
              + .58 * (lightness(k + 12 * w) - lightness(k - 12 * w));
            slope = relief + .106 * Math.sin(.57 * Math.hypot(x - 700, y - 836) + 4.1 * l);
            open = 1;
          }
        }
        const paper = text ? .31 : edge || artRim ? 1 : .73;
        const weight = full ? paper * (1 - artAlpha - icon) + icon * .83 + artAlpha * open
          : artAlpha * open + icon * .8;
        const exposed = stats ? 255 - stats[k + 3] * (1 - icon) : 255;
        coverage[p] = tone?.[p] ? artAlpha * 255 : weight * exposed;
        map[p] = film.index(x + .5, y + .5, false, slope);
      }
    }
    if (regions.length) {
      // 依照实际层序保留星星下沿的图框投影。超速决斗的等级标覆盖卡图，只取图标自身的不透明部分。
      const ground = rush ? icons : sample(scratch, [card.cardFrameNode, ...symbols, card.artworkMaskNode], w, 340);
      const level = regions.find(box => box.kind === 'rush-star');
      if (level) {
        scratch.context.clearRect(0, 0, level.width, level.height);
        scratch.draw(card.levelNode!.children[0], { x: 0, y: 0 });
        level.image = scratch.context.getImageData(0, 0, level.width, level.height).data;
      }
      lightIcons = prepareIconLight(regions, {
        width: w, height: h, icons, ground, map, coverage, table: film.table, extraOffset: film.extraOffset,
      });
    }
  } finally {
    scratch.destroy();
  }

  function paintPixels() {
    const rgba = buffer.data;
    for (let i = 0; i < pixels.length; i++) {
      if (!coverage[i]) continue;
      const k = i * 4, j = map[i];
      if (tone && tone[i]) {
        const value = tone[i] / 255;
        rgba[k] = 9 + value * film.table[j * 4 + 4];
        rgba[k + 1] = 23 + value * film.table[j * 4 + 5];
        rgba[k + 2] = 39 + value * film.table[j * 4 + 6];
        rgba[k + 3] = coverage[i];
      } else {
        pixels[i] = colours[j];
        rgba[k + 3] = rgba[k + 3] * coverage[i] / 255;
      }
    }
    canvas.context.putImageData(buffer, 0, 0);
  }

  let projector: ReturnType<typeof createProjector> | undefined;
  return {
    paint(progress: number, moving: boolean) {
      film.illuminate(progress);
      lightIcons?.(progress);
      if (moving && projector === undefined) projector = createProjector(w, h, map, coverage, tone, film.table, film.columns);
      if (!moving || !projector?.draw(canvas.context)) paintPixels();
      canvas.paint();
    },
    destroy() { projector?.destroy(); },
  };
}

function createPlate(card: Face, mode: Rarity, keys: unknown[]): Plate {
  const canvas = new Canvas({
    width: card.cardWidth, height: card.cardHeight, pixelRatio: 1, hittable: false, zIndex: 25,
  });
  card.leafer.add(canvas);
  let illuminate: ReturnType<typeof prepareFilm> | undefined;
  let phase = 0, moving = false;
  return {
    keys,
    destroy() {
      illuminate?.destroy();
      if (!canvas.destroyed) canvas.destroy();
    },
    prepare() {
      if (illuminate || canvas.destroyed) return;
      illuminate = prepareFilm(card, mode, canvas);
      illuminate.paint(phase, moving);
    },
    paint(progress, strength) {
      if (canvas.destroyed || (phase === progress && moving === (strength > 0))) return;
      phase = progress;
      moving = strength > 0;
      illuminate?.paint(phase, moving);
    },
  };
}

export function setRarity(card: Face) {
  const { leafer, data } = card;
  const ocg = 'rankNode' in card;
  const mode = (ocg ? ocgRarities : rushRarities).find(value => value === data.rarity);
  const previous = plates.get(leafer);
  if (!mode) {
    if (previous) {
      previous.destroy();
      plates.set(leafer, null);
    }
    return;
  }
  const keys = [mode, data.artwork, data.cardLayout, card.artworkMaskNode!.url, card.cardFrameNode!.url, card.attributeNode!.url,
    card.levelNode!.visible, data.level, ocg && card.rankNode!.visible, ocg && card.data.rank, !ocg && card.data.maximumAtk, data.roundCorners];
  if (previous && previous.keys.every((key, i) => key === keys[i])) return previous;
  if (previous === undefined) leafer.on(LeaferEvent.END, () => {
    plates.get(leafer)?.destroy();
    plates.delete(leafer);
  });
  previous?.destroy();
  const plate = createPlate(card, mode, keys);
  plates.set(leafer, plate);
  return plate;
}
