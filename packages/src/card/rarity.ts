import type { IImage, ILeafer, IUI } from '@leafer-ui/interface';
import { Canvas, ImageManager, LeaferEvent } from 'leafer-unified';
import type { RushDuelCard } from '../rush-duel-card/index.ts';
import type { YugiohCard } from '../yugioh-card/index.ts';
import type { LightLayer } from './light.ts';
import { ocgTextBottom } from './frame-layout.ts';
import { pendulumArtBottom, sampleFrame } from './rarity-frame.ts';
import { makeFilm, makeRainbowBase, ocgRarities, rushRarities, type Rarity } from './rarity-light.ts';
import { forEachMark, visibleMarks } from './rarity-marks.ts';
import { smooth } from './rarity-math.ts';
import { frameRelief, materialFor } from './rarity-metal.ts';
import { prepareSquares } from './rarity-squares.ts';
import { createProjector } from './rarity-webgl.ts';

type Face = YugiohCard | RushDuelCard;
interface Plate {
  keys: unknown[];
  destroy: () => void;
  prepare: () => void;
  paint: LightLayer;
}

const plates = new WeakMap<ILeafer, Plate | null>();

function drawNodes(canvas: Canvas, nodes: (IUI | null)[]) {
  for (const node of nodes) {
    if (!node?.visible) continue;
    // Canvas.draw 会留下最后一个子节点的坐标变换，下一块蒙版必须从卡片原点清空。
    canvas.context.save();
    canvas.draw(node, { x: node.x!, y: node.y! });
    canvas.context.restore();
  }
}

function sample(canvas: Canvas, nodes: (IUI | null)[], width: number, height: number) {
  canvas.context.clearRect(0, 0, width, height);
  drawNodes(canvas, nodes);
  return canvas.context.getImageData(0, 0, width, height).data;
}

function lightness(pixels: Uint8ClampedArray, k: number) {
  return (pixels[k] * .2126 + pixels[k + 1] * .7152 + pixels[k + 2] * .0722) / 255;
}

// 卡图、星星和属性按同一规则透出膜色。浅色笔画和亮部少着色，保留底图细节。
function filmExposure(pixels: Uint8ClampedArray, k: number, l = lightness(pixels, k)) {
  const warm = Math.max(pixels[k], pixels[k + 1]) - pixels[k + 2];
  const armour = smooth(.14, .72, l) * (1 - smooth(.035, .22, warm / 255));
  return (.54 + .46 * smooth(.02, .21, l)) * (1 - .79 * armour);
}

// 单独采样卡图。原图按 artworkNode 的 cover / top 取景，避免替换 Leafer 的缩放预览缓存。
function sampleImage(card: Face, scratch: Canvas, wholeCard: boolean) {
  const { artworkNode: art, cardWidth: w, cardHeight: h } = card;
  const ctx = scratch.context;
  if (!wholeCard && !art?.visible) return;
  ctx.clearRect(0, 0, w, h);
  const rush = 'artworkPaperNode' in card;
  if (wholeCard) drawNodes(scratch, [rush ? card.artworkPaperNode : card.cardFrameNode]);
  if (art?.visible) {
    const source = ImageManager.get({ url: card.data.artwork });
    ctx.save();
    try {
      const scale = Math.max(art.width! / source.width, art.height! / source.height);
      if (wholeCard) {
        // 平爆与底框在同一张画布采样，裁掉 cover 超出卡图的部分。浮雕需要保留边界外的邻近像素。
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
  if (wholeCard && rush) {
    drawNodes(scratch, [card.cardFrameNode, card.attributeNode, card.maximumAtkNode, card.battleStatsNode, card.levelNode, card.legendMarkNode]);
  } else if (wholeCard && !rush) {
    drawNodes(scratch, [card.attributeNode, card.levelNode, card.rankNode, card.artworkMaskNode, card.linkArrowsNode]);
    if (card.spellTrapLabelNode?.visible && card.data.spellTrapIcon) drawNodes(scratch, [card.spellTrapLabelNode.children[1]]);
  }
  try {
    return ctx.getImageData(0, 0, w, h).data;
  } catch (error) {
    if (!(error instanceof Error && error.name === 'SecurityError')) throw error;
    // 跨域图片不可读时只保留表膜。后面不再从这张临时画布读取其他蒙版。
  }
}

// 区分卡面底纸、文字栏与图框，金属框在合成时单独取样。
function paperOpacity(mode: Rarity, rush: boolean) {
  if (rush || mode === 'dt-dot') return { body: .73, text: .31 };
  switch (mode) {
    case 'gser':
    case 'pser': return { body: .96, text: 0 };
    case 'hr': return { body: .78, text: 0 };
    default: return { body: .82, text: .43 };
  }
}

/** 只从已经加载的图层读取覆盖范围。文字、注音和防伪标保留原色。 */
function prepareFilm(card: Face, mode: Rarity, canvas: Canvas) {
  const { cardWidth: w, cardHeight: h, artworkNode: art, data } = card;
  const rush = !('rankNode' in card);
  const pendulum = data.cardLayout === 'pendulum';
  const material = materialFor(mode);
  const rainbow = material?.film === 'rainbow';
  const artworkRelief = material?.artworkRelief;
  const wholeCard = material?.scope === 'whole';
  const hr = material?.film === 'hologram';
  const dt = mode.startsWith('dt-');
  const dtSymbolOpacity = .83;
  const metal = !!material?.frame;
  const edgeWidth = 48;
  const body = material?.scope === 'body';
  const full = body || dt;
  const opacity = paperOpacity(mode, rush);
  const marks = !rush && !wholeCard && !dt ? visibleMarks(card) : [];
  const map = new Uint32Array(mode === 'dt-square' ? 0 : w * h);
  const film = mode === 'dt-square' ? null : makeFilm(mode, w, h, { pendulum, map });
  const base = material?.rainbowBase ? makeRainbowBase(w, h, material.rainbowBase) : null;
  const coverage = new Uint8ClampedArray(w * h);
  const tone = metal ? new Uint8ClampedArray(w * h) : null;
  let detail: Uint8ClampedArray | undefined;

  const scratch = new Canvas({ width: w, height: h, pixelRatio: 1, contextSettings: { willReadFrequently: true } });
  try {
    const label = !rush && card.spellTrapLabelNode?.visible && card.data.spellTrapIcon ? card.spellTrapLabelNode : null;
    const letters = label ? sample(scratch, [label.children[0], label.children[2]], w, 360) : null;
    const arrows = !wholeCard && !rush && card.linkArrowsNode?.visible ? sample(scratch, [card.linkArrowsNode], w, h) : null;
    // RD 整框在插画上方，取 alpha 补值可保留折角及半透明内阴影。
    const mask = wholeCard ? null : sample(scratch, [rush ? card.cardFrameNode : card.artworkMaskNode], w, h);
    const stats = rush ? sample(scratch, [card.maximumAtkNode, card.battleStatsNode, card.legendMarkNode], w, h) : null;
    const symbols = [card.attributeNode, card.levelNode, rush ? null : card.rankNode];
    const icons = wholeCard ? null : sample(scratch, symbols, w, rush ? h : 340);
    const frame = metal && !rush ? sampleFrame(scratch, card.artworkMaskNode!, card.cardFrameNode!, pendulum, !hr) : null;
    const ink = marks.length ? arrows ?? (label ? sample(scratch, [label.children[1]], w, 360) : mask) : null;
    const left = art!.x!, top = art!.y!, right = left + art!.width!;
    // 灵摆卡图延伸至半透明文字纸下方。彩虹膜只到图框，刻度菱形在下方按轮廓单独取样。
    const bottom = top + art!.height!;
    const openingBottom = pendulum ? pendulumArtBottom : bottom;
    const visibleBottom = art!.visible ? openingBottom : 0;
    const image = sampleImage(card, scratch, wholeCard);
    if (wholeCard || hr) detail = image;
    for (let y = 0, p = 0; y < h; y++) {
      for (let x = 0; x < w; x++, p++) {
        const k = p * 4;
        const dx = Math.min(x, w - 1 - x), dy = Math.min(y, h - 1 - y);
        if (data.roundCorners && dx < 24 && dy < 24 && (23.5 - dx) ** 2 + (23.5 - dy) ** 2 > 24 ** 2) continue;
        const lettering = letters && k < letters.length ? letters[k + 3] : 0;
        if (wholeCard) {
          const white = image ? Math.min(image[k], image[k + 1], image[k + 2]) / 255 : 0;
          coverage[p] = (255 - lettering) * (1 - .53 * smooth(.62, .975, white));
          map[p] = film!.index(x + .5, y + .5, false, 0);
          continue;
        }
        // 箭头盖住纸面、图框和卡图。先按完整轮廓扣除下层，红色内芯最后单独覆膜。
        const arrow = arrows ? arrows[k + 3] : 0;
        if (arrow === 255 && !dt) continue;
        const edge = dx < edgeWidth || dy < edgeWidth;
        const inBox = x >= left && x < right && y >= top && y < openingBottom;
        const artRim = pendulum
          ? dx >= 81 && y >= 352 && (y < 364 || dx < 95 && y < 1508)
          : !rush && !inBox && x >= left - 21 && x < right + 21 && y >= top - 21 && y < bottom + 21;
        const outer = metal && edge;
        const trim = frame?.[k + 3] ?? 0;
        if (outer || trim) {
          // 外边使用金属底。内框用原图的明暗保留压纹，银色图框透出下方的斜面。
          const level = outer ? 0 : (frame![k] + 2 * frame![k + 1] + frame![k + 2]) / 4;
          const mid = pendulum ? 76 : y >= 1490 ? 110 : 92;
          const relief = outer ? 0 : (level - mid) / 190;
          const silver = material?.frame === 'silver' && (pendulum || y < 1490);
          coverage[p] = outer ? 255 : trim * (hr ? .94 : silver ? .83 : 1) * (1 - arrow / 255);
          tone![p] = frameRelief(x, y, w, h, outer ? edgeWidth : 0, pendulum, relief);
          map[p] = film!.index(x + .5, y + .5, true, relief);
          continue;
        }
        const text = rush ? y >= 1463 && y < 1902
          : dx >= 94 && ((y >= (pendulum ? 1517 : 1519) && y < (pendulum ? ocgTextBottom.pendulum : ocgTextBottom.full))
            || (pendulum && y >= 1277 && y < ocgTextBottom.upper));
        // 灵摆效果纸有透明度，必须在计算透过纸面的卡图反光前扣除。菱形在下方按轮廓补回同一层膜。
        if (body && !rush && text) continue;
        const icon = icons && k < icons.length ? icons[k + 3] / 255 : 0;
        const artAlpha = inBox ? (1 - mask![k + 3] / 255) * (1 - icon) : 0;
        if (!full && !icon && !artAlpha) continue;
        // HR 会借用 alpha 通道存浮雕高度，先保留卡图自己的透明度。
        const artworkAlpha = y < visibleBottom ? (image ? image[k + 3] / 255 : 1) : 0;
        let open = hr ? artworkAlpha : 1, slope = 0;
        if (artAlpha && image) {
          const l = lightness(image, k);
          open = filmExposure(image, k, l);
          if (hr && tone) {
            tone[p] = 1 + 254 * smooth(.012, .986, l);
            // 复用原画 alpha 通道保存浮雕的高度差，RGB 用于还原受光处的原色。
            const relief = 2 * l - lightness(image, k - 8 * w) - lightness(image, k - 8);
            image[k + 3] = 128 + Math.min(125, Math.max(-125, relief * 173));
          } else if (artworkRelief) {
            const relief = .74 * (lightness(image, k + 12) - lightness(image, k - 12))
              + .58 * (lightness(image, k + 12 * w) - lightness(image, k - 12 * w));
            slope = relief + .106 * Math.sin(.57 * Math.hypot(x - 700, y - 836) + 4.1 * l);
            open = 1;
          }
        }
        const paper = text ? opacity.text : edge || artRim ? 1 : opacity.body;
        const iconOpen = !icon ? 0 : dt ? dtSymbolOpacity : artworkRelief ? 1 : filmExposure(icons!, k);
        const exposed = stats ? 255 - stats[k + 3] * (1 - icon) : (255 - lettering) * (1 - arrow / 255);
        if (rainbow || base) {
          // 两种用法共用 SR 遮罩。空卡图、透明像素和文字纸下的原画都不反射彩虹膜。
          const visible = open * artworkAlpha;
          if (base) base.cover(x, y, (icon * iconOpen + artAlpha * visible) * exposed);
          else open = visible;
        }
        const weight = (full ? paper * (1 - artAlpha - icon) : 0) + (icon * iconOpen + artAlpha * open);
        // DT 整卡纹理在箭头表面保持一致，不随下方的金属边或插画开口变色。
        coverage[p] = (tone?.[p] ? artAlpha * artworkAlpha : weight) * exposed + (dt ? arrow * dtSymbolOpacity : 0);
        if (film && mode !== 'dt-shard') map[p] = film.index(x + .5, y + .5, false, slope);
      }
    }
    if (!film) return prepareSquares(canvas, w, h, coverage);
    if (ink) {
      // 异形标记可能落在金属框或文字开口上，直接取所在坐标的卡图膜色。
      forEachMark(marks, ink, w, (x, y, alpha) => {
        const p = y * w + x, k = 4 * p;
        if (tone) tone[p] = 0;
        // 魔陷图标外沿的半透明像素仍能看见底纸。彩虹底膜只覆盖图标本身。
        const stock = label ? coverage[p] * (1 - ink[k + 3] / 255) : 0;
        const surface = alpha * filmExposure(ink, k);
        coverage[p] = surface + stock;
        map[p] = film.index(x + .5, y + .5, false, 0);
        base?.cover(x, y, surface);
      });
    }
  } finally {
    scratch.destroy();
  }

  const buffer = canvas.context.createImageData(w, h);
  const pixels = new Uint32Array(buffer.data.buffer);
  const { table, hologramEntries = 0 } = film;
  const colours = new Uint32Array(table.buffer);
  function paintPixels() {
    const rgba = buffer.data;
    for (let i = 0; i < pixels.length; i++) {
      if (!coverage[i]) continue;
      const k = i * 4, j = map[i];
      if (tone && tone[i] && j >= hologramEntries) {
        const relief = tone[i] - 128;
        for (let c = 0; c < 3; c++) rgba[k + c] = table[j * 4 + c] + relief;
        rgba[k + 3] = coverage[i];
      } else if (tone && tone[i] && detail) {
        const q = j * 4, y = tone[i] / 255, roll = 4 * y * (1 - y);
        const relief = (detail[k + 3] - 128) * .21;
        const vivid = table[q + 11] / 255, shine = table[q + 7] / 255;
        const light = relief * (.35 + shine) + shine * (8 + 16 * y);
        for (let c = 0; c < 3; c++) {
          const band = table[q + 8 + c] * roll;
          const plate = table[q + 4 + c] * y + band;
          rgba[k + c] = 16 + 3 * c + plate * (1 - vivid) + (detail[k + c] * .96 + band * .29) * vivid + light;
        }
        rgba[k + 3] = coverage[i];
      } else {
        pixels[i] = colours[j];
        rgba[k + 3] = rgba[k + 3] * coverage[i] / 255;
        if (base && base.map[i]) base.blend(rgba, k, base.map[i]);
        if (wholeCard && detail && rgba[k + 3] > 1) {
          const light = (.55 + .43 * detail[k + 1] / 255) / 255;
          for (let c = k; c < k + 3; c++) rgba[c] += (255 - rgba[c]) * detail[c] * light;
        }
      }
    }
    canvas.context.putImageData(buffer, 0, 0);
  }

  let projector: ReturnType<typeof createProjector> | undefined;
  return {
    paint(progress: number, moving: boolean) {
      film.illuminate(progress);
      base?.film.illuminate(progress);
      if (moving && projector === undefined) projector = createProjector(w, h, map, coverage, tone, detail, film, base);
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
  // SR 和 UR 引用同一预设，切换时保留膜层。DT 各自按罕贵度缓存。
  const keys = [materialFor(mode) ?? mode, data.artwork, data.cardLayout, ocg && card.artworkMaskNode!.url, card.cardFrameNode!.url, card.attributeNode!.url,
    card.levelNode!.visible, data.level, ocg && card.rankNode!.visible, ocg && card.data.rank, !ocg && card.data.maximumAtk, data.roundCorners];
  if (!ocg) keys.push(card.data.showLegendMark, card.data.atk, card.data.def);
  if (ocg && card.linkArrowsNode?.visible) {
    for (const arrow of card.linkArrowsNode.children) keys.push((arrow as IImage).url);
  }
  if (ocg && card.spellTrapLabelNode?.visible) {
    const icon = card.spellTrapLabelNode.children[1];
    keys.push(card.data.spellTrapIcon, card.data.language, card.data.textStylePreset, icon.x, icon.y);
  }
  if (previous && previous.keys.length === keys.length && previous.keys.every((key, i) => key === keys[i])) return previous;
  if (previous === undefined) leafer.on(LeaferEvent.END, () => {
    plates.get(leafer)?.destroy();
    plates.delete(leafer);
  });
  previous?.destroy();
  const plate = createPlate(card, mode, keys);
  plates.set(leafer, plate);
  return plate;
}
