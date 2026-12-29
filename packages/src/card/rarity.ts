import type { IImage, ILeafer } from '@leafer-ui/interface';
import { Canvas, LeaferEvent } from 'leafer-unified';
import type { RushDuelCard } from '../rush-duel-card/index.ts';
import type { YugiohCard } from '../yugioh-card/index.ts';
import type { LightSurface } from './light.ts';
import { ocgTextBottom } from './frame-layout.ts';
import { artworkOpening, sampleArtwork, sampleSymbols, stockPixels } from './rarity-assets.ts';
import { prepareGlints, reflectDiffraction } from './rarity-diffraction.ts';
import { pendulumArtBottom, sampleFrame } from './rarity-frame.ts';
import { hologramMix } from './rarity-hologram.ts';
import { ocgFilmRarities, prepareFilmMap, resolveParallel, rushRarities, type Rarity } from './rarity-light.ts';
import { forEachMark } from './rarity-marks.ts';
import { litChannel, smooth, type LightTable } from './rarity-math.ts';
import { frameRelief, materialFor } from './rarity-metal.ts';
import { millenniumPattern, millenniumTable, reflectMillennium, sampleMillennium } from './rarity-millennium.ts';
import { makeRainbowBase, rainbowIndex, rainbowSize } from './rarity-rainbow.ts';
import { prepareRelief, reflectPixels, surface } from './rarity-relief.ts';
import { prepareSquares } from './rarity-squares.ts';
import { createProjector } from './rarity-webgl.ts';
import { registerImageSample } from './resources.ts';

type Face = YugiohCard | RushDuelCard;
interface Plate extends LightSurface {
  keys: unknown[];
  paint(progress: number, strength: number, exposed?: boolean): void;
  destroy: () => void;
}

const plates = new WeakMap<ILeafer, { base?: Plate; parallel?: Plate }>();

function lightness(pixels: Uint8ClampedArray, k: number) {
  return (pixels[k] * .2126 + pixels[k + 1] * .7152 + pixels[k + 2] * .0722) / 255;
}

// 卡图、星星和属性按同一规则透出膜色。浅色笔画和亮部少着色，保留底图细节。
function filmExposure(pixels: Uint8ClampedArray, k: number, l = lightness(pixels, k)) {
  const warm = Math.max(pixels[k], pixels[k + 1]) - pixels[k + 2];
  const armour = smooth(.14, .72, l) * (1 - smooth(.035, .22, warm / 255));
  return (.54 + .46 * smooth(.02, .21, l)) * (1 - .79 * armour);
}

// 区分卡面底纸、文字栏与图框，金属框在合成时单独取样。
function paperOpacity(mode: Rarity, rush: boolean) {
  if (rush || mode === 'dot') return { body: .73, text: .31 };
  switch (mode) {
    case 'esr':
    case 'gser':
    case 'pser': return { body: .96, text: 0 };
    case 'hr': return { body: .78, text: 0 };
    default: return { body: .82, text: .43 };
  }
}

// 圆点、碎片和方块对图标和箭头使用固定透光率，十字和千年直接采样整张底图。
function usesFixedSymbolOpacity(mode: Rarity) {
  return mode === 'dot' || mode === 'shard' || mode === 'square';
}

// 整卡透明膜从普通墨字上方经过。含有不透明底色的局部工艺均由原排版节点覆盖。
function coversCard(mode: Rarity) {
  return materialFor(mode)?.scope === 'whole' || usesFixedSymbolOpacity(mode);
}

function prepareFilm(card: Face, mode: Rarity, canvas: Canvas, patternUrl?: string) {
  const { cardWidth: w, cardHeight: h, artworkNode: art, data } = card;
  const rush = !('rankNode' in card);
  const pendulum = data.cardLayout === 'pendulum';
  const material = materialFor(mode);
  const rainbow = material?.film === 'rainbow';
  const artworkRelief = material?.artworkRelief;
  const wholeCard = material?.scope === 'whole';
  const hr = material?.film === 'hologram';
  const diagonal = material?.film === 'diagonal';
  const fixedSymbols = usesFixedSymbolOpacity(mode);
  const coating = coversCard(mode);
  const symbolOpacity = .83;
  const metal = !!material?.frame;
  const edgeWidth = 48;
  const body = material?.scope === 'body';
  const full = body || fixedSymbols;
  const opacity = paperOpacity(mode, rush);
  const reliefMode = mode === 'utr' || mode === 'cr';
  const { film, map } = prepareFilmMap(mode, w, h, pendulum);
  const wideMap = map instanceof Uint32Array ? map : null;
  const wholeStock = wholeCard || diagonal;
  let light: LightTable | null = mode === 'millennium' ? millenniumTable() : film;
  const base = material?.rainbowBase ? makeRainbowBase(w, h, material.rainbowBase) : null;
  const coverage = new Uint8ClampedArray(w * h);
  const tone = metal || reliefMode || patternUrl ? new Uint8ClampedArray(w * h) : null;
  let detail: Uint8ClampedArray | undefined;

  const createScratch = () => new Canvas({ width: w, height: h, pixelRatio: 1, contextSettings: { willReadFrequently: true } });
  const scratch = createScratch();
  try {
    const left = art!.x!, top = art!.y!, right = left + art!.width!, bottom = top + art!.height!;
    const openingBottom = pendulum ? pendulumArtBottom : bottom;
    // Leafer 的 visible 是节点访问器。在进入像素循环前只读取一次。
    const hasArtwork = !!art!.visible;
    const empty = !hasArtwork && (rainbow || reliefMode);
    // ESR 只在合成时使用底色。斜纹从底框连续铺到插画上，不计算插画开口。
    const mask = wholeStock || empty ? null : artworkOpening(card, scratch, openingBottom);
    const symbols = wholeCard ? null : sampleSymbols(card, scratch, coverage, fixedSymbols);
    // 内框先占用尚未写入的切面索引。取完颜色后原位替换为光照索引。
    const frame = (metal || reliefMode) && !rush ? new Uint8ClampedArray(wideMap!.buffer) : null;
    if (frame && !rush) sampleFrame(scratch, card.artworkMaskNode!, card.cardFrameNode!, pendulum, !hr, frame);
    if (rainbow && symbols) {
      detail = stockPixels(card, scratch, [
        ...symbols.icons, ...symbols.marks,
        ...(hasArtwork ? [{ x: left, y: top, width: right - left, height: openingBottom - top }] : []),
      ]);
    } else if (!wholeStock) detail = stockPixels(card, scratch);
    const pattern = patternUrl ? millenniumPattern(scratch, patternUrl, w, h) : null;
    const image = sampleArtwork(card, scratch, {
      whole: wholeStock, bottom: openingBottom, pad: artworkRelief ? 3 : hr ? 2 : reliefMode ? 1 : 0,
    });
    // 无法回读跨域卡图时，保留独立的纹样和光位，用中性灰估计底色。
    if (wholeStock) detail = image?.pixels ?? new Uint8ClampedArray(w * h * 4).fill(128);
    const local = !full && !metal && !wholeCard;
    for (let y = 0; y < h; y++) {
      const icons = symbols?.icons.find(box => y >= box.y && y < box.y + box.height);
      const iconRow = icons ? y * symbols!.width + icons.offset : 0;
      const imageRow = image ? (y - image.y) * image.width - image.x : 0;
      const artRow = (y - top) * art!.width! - left;
      // 局部彩虹膜和十字膜只扫描卡图与可见图标，异形标记稍后按原坐标补入。
      const artLine = !empty && y >= top && y < openingBottom;
      const start = local ? Math.max(0, Math.min(icons?.x ?? w, artLine ? left : w)) : 0;
      const end = local ? Math.min(w, Math.max(icons ? icons.x + icons.width : 0, artLine ? right : 0)) : w;
      if (local && symbols?.hasCovers) {
        // 紧凑扫描跳过的区域可能有箭头或数值栏，不能留下临时的遮挡值。
        coverage.fill(0, y * w, y * w + start);
        if (end > start) coverage.fill(0, y * w + end, (y + 1) * w);
      }
      for (let x = start, p = y * w + x; x < end; x++, p++) {
        const k = (imageRow + x) * 4;
        const dx = Math.min(x, w - 1 - x), dy = Math.min(y, h - 1 - y);
        if (data.roundCorners && dx < 24 && dy < 24 && (23.5 - dx) ** 2 + (23.5 - dy) ** 2 > 24 ** 2) continue;
        if (wholeCard) {
          if (pattern) {
            sampleMillennium(x, y, (x + .5) / w, (y + .5) / h, p, pattern, detail!, wideMap!, coverage, tone!);
            continue;
          }
          const white = detail ? Math.min(detail[k], detail[k + 1], detail[k + 2]) / 255 : 0;
          coverage[p] = 255 * (1 - .53 * smooth(.62, .975, white));
          wideMap![p] = film!.index(x + .5, y + .5, false, 0);
          continue;
        }
        // 箭头盖住纸面、图框和卡图。先按完整轮廓扣除下层，红色内芯最后单独覆膜。
        const occluded = coverage[p];
        coverage[p] = 0;
        const arrow = rush ? 0 : occluded;
        if (arrow === 255 && !fixedSymbols) {
          if (map) map[p] = 0;
          continue;
        }
        const edge = dx < edgeWidth || dy < edgeWidth;
        const inBox = x >= left && x < right && y >= top && y < openingBottom;
        const artRim = pendulum
          ? dx >= 81 && y >= 352 && (y < 364 || dx < 95 && y < 1508)
          : !rush && !inBox && x >= left - 21 && x < right + 21 && y >= top - 21 && y < bottom + 21;
        const outer = metal && edge;
        const frameIndex = p * 4;
        const trim = frame?.[frameIndex + 3] ?? 0;
        if (!reliefMode && (outer || trim)) {
          const effectFrame = !outer && !pendulum && y >= 1490;
          // 非灵摆效果框保留原色时，按素材轮廓留出框线和四角的凸起。
          if (effectFrame && material?.effect === null) {
            wideMap![p] = 0;
            continue;
          }
          // 外边使用金属底。内框用原图的明暗保留压纹，银色图框透出下方的斜面。
          const level = outer ? 0 : (frame![frameIndex] + 2 * frame![frameIndex + 1] + frame![frameIndex + 2]) / 4;
          const mid = pendulum ? 76 : effectFrame ? 110 : 92;
          const relief = outer ? 0 : (level - mid) / 190;
          const silver = material?.frame === 'silver' && !effectFrame;
          coverage[p] = outer ? 255 : trim * (hr ? .94 : silver ? .83 : 1) * (1 - arrow / 255);
          tone![p] = frameRelief(x, y, w, h, outer ? edgeWidth : 0, pendulum, relief);
          wideMap![p] = film!.index(x + .5, y + .5, true, relief);
          continue;
        }
        const text = rush ? y >= 1463 && y < 1902
          : dx >= 94 && ((y >= (pendulum ? 1517 : 1519) && y < (pendulum ? ocgTextBottom.pendulum : ocgTextBottom.full))
            || (pendulum && y >= 1277 && y < ocgTextBottom.upper));
        // 灵摆效果纸有透明度，必须在计算透过纸面的卡图反光前扣除。菱形在下方按轮廓补回同一层膜。
        if (body && !rush && text && !trim) continue;
        const symbolIndex = (iconRow + x) * 4;
        const icon = icons && x >= icons.x && x < icons.x + icons.width ? symbols!.pixels[symbolIndex + 3] / 255 : 0;
        const artAlpha = inBox && mask ? (1 - mask[artRow + x] / 255) * (1 - icon) : 0;
        if (reliefMode) {
          if (trim) wideMap![p] = 0;
          // tone 在分区阶段暂存工艺类型，预计算完成后复用为第一束反射的强度。
          const illustration = inBox && !trim;
          tone![p] = edge ? surface.edge : trim ? (artRim ? surface.rim : surface.effect)
            : illustration ? surface.art : icon ? surface.symbol : surface.stock;
          const opacity = illustration ? (image ? artAlpha * image.pixels[k + 3] / 255 : 0) : 1;
          coverage[p] = opacity * 255 * (1 - arrow / 255);
          continue;
        }
        if (!full && !icon && !artAlpha) continue;
        // 卡图透明度只参与覆盖率，独立于表膜的光照强度。
        const artworkAlpha = inBox && hasArtwork ? (image ? image.pixels[k + 3] / 255 : 1) : 0;
        let open = hr ? artworkAlpha : 1, slope = 0;
        if (artAlpha && image && detail) {
          const l = lightness(image.pixels, k);
          open = filmExposure(image.pixels, k, l);
          // 分光按纸面、符号和可见卡图的合成原色计算。
          const amount = artAlpha * artworkAlpha;
          for (let c = 0; c < 3; c++) detail[p * 4 + c] += (image.pixels[k + c] - detail[p * 4 + c]) * amount;
          if (hr && tone) {
            tone[p] = 1 + 254 * smooth(.012, .986, l);
            // 原画透明度只参与覆盖率，合成底色的第四通道保存全息浮雕高度差。
            const relief = 2 * l - lightness(image.pixels, k - 8 * image.width) - lightness(image.pixels, k - 8);
            detail[p * 4 + 3] = 128 + Math.min(125, Math.max(-125, relief * 173));
          } else if (artworkRelief) {
            const relief = .74 * (lightness(image.pixels, k + 12) - lightness(image.pixels, k - 12))
              + .58 * (lightness(image.pixels, k + 12 * image.width) - lightness(image.pixels, k - 12 * image.width));
            slope = relief + .106 * Math.sin(.57 * Math.hypot(x - 700, y - 836) + 4.1 * l);
            open = 1;
          }
        }
        const paper = text ? opacity.text : edge || artRim ? 1 : opacity.body;
        const iconOpen = !icon ? 0 : fixedSymbols ? symbolOpacity : artworkRelief ? 1 : filmExposure(symbols!.pixels, symbolIndex);
        const exposed = rush ? 255 - occluded * (1 - icon) : 255 * (1 - arrow / 255);
        if (rainbow || base) {
          // 两种彩虹膜共用可见范围。空卡图、透明像素和文字纸下的原画都不反光。
          const visible = open * artworkAlpha;
          if (base) base.cover(x, y, (icon * iconOpen + artAlpha * visible) * exposed);
          else open = visible;
        }
        const weight = (full ? paper * (1 - artAlpha - icon) : 0) + (icon * iconOpen + artAlpha * open);
        // 整卡纹理在箭头表面保持一致，不随下方的金属边或插画开口变色。
        coverage[p] = (tone?.[p] ? artAlpha * artworkAlpha : weight) * exposed + (fixedSymbols ? arrow * symbolOpacity : 0);
        if (film && mode !== 'shard') {
          // 无索引的规则网格仍需登记用到的单元，逐像素的边缘透明度保留在 coverage 中。
          const index = film.index(x + .5, y + .5, false, slope);
          if (map) map[p] = index;
        }
      }
    }
    if (mode === 'square') return { ...prepareSquares(canvas, w, h, coverage, detail!), coverage: undefined };
    if (symbols?.marks.length) {
      const { pixels: ink, marks, width } = symbols;
      // 异形标记可能落在金属框或文字开口上，直接取所在坐标的卡图膜色。
      forEachMark(marks, ink, width, (x, y, alpha, k, kind) => {
        const p = y * w + x;
        if (reliefMode) {
          tone![p] = surface.mark;
          coverage[p] = alpha;
          return;
        }
        if (tone) tone[p] = 0;
        // 魔陷图标外沿的半透明像素仍能看见底纸。彩虹底膜只覆盖图标本身。
        const stock = kind === 'icon' ? coverage[p] * (1 - ink[k + 3] / 255) : 0;
        const reflection = alpha * filmExposure(ink, k);
        coverage[p] = reflection + stock;
        const index = film!.index(x + .5, y + .5, false, 0);
        if (map) map[p] = index;
        base?.cover(x, y, reflection);
      });
    }
    if (reliefMode && !rush) light = prepareRelief(card, mode, image, wideMap!, coverage, tone!, detail!);
    if (film?.diffraction === 'cross') prepareGlints(w, wideMap!, coverage, tone, detail!);
  } finally {
    scratch.destroy();
  }

  const buffer = canvas.context.createImageData(w, h);
  const pixels = new Uint32Array(buffer.data.buffer);
  const reflection = light!;
  const { table, hologramEntries = 0 } = reflection;
  const colours = new Uint32Array(table.buffer);
  function paintPixels() {
    const rgba = buffer.data;
    if (reflection.millennium) {
      reflectMillennium(rgba, wideMap!, coverage, tone!, detail!, table);
      canvas.context.putImageData(buffer, 0, 0);
      return;
    }
    if (reflection.dualReflection) {
      reflectPixels(rgba, wideMap!, coverage, tone!, detail!, table);
      canvas.context.putImageData(buffer, 0, 0);
      return;
    }
    for (let i = 0; i < pixels.length; i++) {
      if (!coverage[i]) continue;
      const k = i * 4, j = map ? map[i] : rainbowIndex(i, w, reflection.columns, rainbowSize);
      if (tone && tone[i] && j >= hologramEntries) {
        const relief = tone[i] - 128;
        for (let c = 0; c < 3; c++) rgba[k + c] = table[j * 4 + c] + relief;
        rgba[k + 3] = coverage[i];
      } else if (tone && tone[i] && detail) {
        const q = j * 4, y = tone[i] / 255, middle = 4 * y * (1 - y);
        const vivid = table[q + 11] / 255;
        const relief = (detail[k + 3] - 128) * (hologramMix.relief + hologramMix.reliefGain * table[q + 7] / 255);
        const white = table[q + 3] / 255 * (hologramMix.white + hologramMix.whiteLight * y + hologramMix.whiteMid * middle);
        const reflect = (hologramMix.energyMid * middle + hologramMix.energyLight * y) / 255;
        for (let c = 0; c < 3; c++) {
          const silver = hologramMix.silver[c] * (1 - y) + y * table[q + 4 + c];
          const v = Math.max(0, silver + (detail[k + c] - silver) * vivid + relief);
          rgba[k + c] = litChannel(v, white, table[q + 8 + c] * reflect);
        }
        rgba[k + 3] = coverage[i];
      } else if (reflection.diffraction) {
        reflectDiffraction(rgba, k, j, coverage[i] / 255, detail!, table, base, reflection.diffraction, coating);
      } else {
        pixels[i] = colours[j];
        rgba[k + 3] = rgba[k + 3] * coverage[i] / 255;
      }
    }
    canvas.context.putImageData(buffer, 0, 0);
  }

  let projector: ReturnType<typeof createProjector> | undefined;
  let artwork = data.artwork;
  return {
    coverage: coating ? undefined : coverage,
    refreshStock() {
      // ESR 的几何和覆盖范围与卡图无关。换图只更新底色及对应的 GPU 纹理。
      if (!diagonal || artwork === card.data.artwork) return false;
      const scratch = createScratch();
      try {
        const image = sampleArtwork(card, scratch, { whole: true, pad: 0, bottom: h });
        detail = image?.pixels ?? new Uint8ClampedArray(w * h * 4).fill(128);
        artwork = card.data.artwork;
        if (!projector?.updateDetail(detail)) {
          projector?.destroy();
          projector = undefined;
        }
        return true;
      } finally {
        scratch.destroy();
      }
    },
    paint(progress: number, moving: boolean, exposed: boolean) {
      reflection.illuminate(progress, exposed);
      // 十字表膜和 55% 彩虹底膜共用一个外表面，底膜只保留分光。
      base?.film.illuminate(progress, false);
      if (moving && projector === undefined) projector = createProjector(w, h, map, coverage, tone, detail, reflection, base, coating);
      if (!moving || !projector?.draw(canvas.context)) paintPixels();
      canvas.paint();
    },
    destroy() { projector?.destroy(); },
  };
}

function createPlate(card: Face, mode: Rarity, keys: unknown[]): Plate {
  const canvas = new Canvas({
    width: card.cardWidth, height: card.cardHeight, pixelRatio: 1, hittable: false, zIndex: coversCard(mode) ? 35 : 25,
  });
  const patternUrl = mode === 'millennium' ? `${card.baseImage}/parallel-millennium.svg` : undefined;
  if (patternUrl) registerImageSample(canvas, patternUrl);
  card.leafer.add(canvas);
  let illuminate: ReturnType<typeof prepareFilm> | undefined;
  let phase = 0, moving = false, exposed = true;
  return {
    keys,
    get coverage() { return illuminate?.coverage; },
    destroy() {
      illuminate?.destroy();
      if (!canvas.destroyed) canvas.destroy();
    },
    prepare() {
      if (canvas.destroyed) return;
      if (illuminate) {
        if (!illuminate.refreshStock?.()) return;
      } else illuminate = prepareFilm(card, mode, canvas, patternUrl);
      illuminate.paint(phase, moving, exposed);
    },
    paint(progress, strength, outermost = true) {
      // 切换全卡膜不重建底层，即使光位未变也要刷新原膜的白光。
      if (canvas.destroyed || (phase === progress && moving === (strength > 0) && exposed === outermost)) return;
      phase = progress;
      moving = strength > 0;
      exposed = outermost;
      illuminate?.paint(phase, moving, exposed);
    },
  };
}

function updatePlate(card: Face, previous: Plate | undefined, mode: Rarity | undefined) {
  if (!mode) {
    previous?.destroy();
    return;
  }
  const { data } = card;
  const ocg = 'rankNode' in card;
  // 每层只关心自身的材质和取样依赖。SR 和 UR 复用同一预设。
  const material = materialFor(mode);
  const artwork = material?.film === 'diagonal' ? null : data.artwork;
  const keys = [material ?? mode, artwork, data.cardLayout, ocg && card.artworkMaskNode!.url,
    card.cardFrameNode!.url, card.attributeNode!.url, card.levelNode!.visible && data.level,
    ocg && card.rankNode!.visible && card.data.rank, data.roundCorners];
  if (!ocg) {
    keys.push(card.data.showLegendMark);
    if (card.battleStatsNode?.visible) keys.push(card.data.maximumAtk, card.data.atk, card.data.def);
  }
  if (ocg && card.linkArrowsNode?.visible) {
    for (const arrow of card.linkArrowsNode.children) keys.push((arrow as IImage).url);
  }
  if (ocg && card.spellTrapIconNode?.visible) {
    const icon = card.spellTrapIconNode;
    keys.push(icon.url, icon.x, icon.y);
  }
  if (previous && previous.keys.length === keys.length && previous.keys.every((key, i) => key === keys[i])) return previous;
  previous?.destroy();
  return createPlate(card, mode, keys);
}

export function setRarity(card: Face): LightSurface | undefined {
  const { leafer, data } = card;
  const ocg = 'rankNode' in card;
  const mode = (ocg ? ocgFilmRarities : rushRarities).find(value => value === data.rarity);
  const film = ocg ? resolveParallel(card.data) : '';
  const previous = plates.get(leafer);
  if (!previous && !mode && !film) return;
  const layers = previous ?? {};
  if (!previous) {
    plates.set(leafer, layers);
    leafer.on(LeaferEvent.END, () => {
      layers.base?.destroy();
      layers.parallel?.destroy();
      plates.delete(leafer);
    });
  }
  layers.base = updatePlate(card, layers.base, mode);
  layers.parallel = updatePlate(card, layers.parallel, film || undefined);
  const { base, parallel } = layers;
  if (!base || !parallel) return base ?? parallel;

  // 普通墨字位于两层之间。整卡膜已覆盖全部纸面，无需合并局部覆盖率。
  return {
    prepare() {
      base.prepare();
      parallel.prepare();
    },
    paint(progress, strength) {
      base.paint(progress, strength, false);
      parallel.paint(progress, strength);
    },
  };
}
