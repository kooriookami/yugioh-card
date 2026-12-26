import type { IGroup } from '@leafer-ui/interface';
import { Canvas } from 'leafer-unified';
import type { CompressText } from '../compress-text/index.ts';
import type { CompressTextOptions } from '../compress-text/layout/types.ts';
import type { CardLightData, LightLayer } from './light.ts';
import { foilFinishes, foilOrigin, prepareFoil, type Foil } from './foil.ts';

export type NameFinish = '' | Foil;

export interface NameFinishData extends CardLightData {
  /** 卡名材质。空字符串使用 nameColor 或卡框默认色，箔面自带深色描边。 */
  nameFinish: NameFinish;
}

export const nameDefaults: NameFinishData = {
  nameFinish: '',
  animateLight: false,
};

/** 未指定材质或 JSON 中的值无效时沿用普通印色。 */
export function resolveNameFinish({ nameFinish }: { nameFinish?: NameFinish }): NameFinish {
  return foilFinishes.find(value => value === nameFinish) ?? '';
}

interface Plate {
  canvas: Canvas;
  scale: number;
  pale: boolean;
  paint: (mode: Foil, progress: number, strength: number) => void;
}

// CompressText 在重排时销毁旧 group 和它的子画布。字体、压缩和注音变动自然使缓存失效。
const plates = new WeakMap<IGroup, Plate>();

function createPlate(title: CompressText, scale: number, pale: boolean): Plate {
  const glyphs = title.rubyList.map(item => item.rubyNode).filter(node => node.visible);
  const bounds = glyphs.map(node => node.getBounds('render', 'local'));
  const x = Math.floor(Math.min(...bounds.map(b => b.x))) - 8;
  const y = Math.floor(Math.min(...bounds.map(b => b.y))) - 8;
  const width = Math.ceil(Math.max(...bounds.map(b => b.x + b.width))) - x + 8;
  const height = Math.ceil(Math.max(...bounds.map(b => b.y + b.height))) - y + 8;
  const canvas = new Canvas({ x, y, width, height, pixelRatio: scale, hittable: false });
  try {
    // 复用排好位置的母字，包括逐字调整的日文 Group。注音不参与蒙版。
    title.set({ color: 'black' });
    for (const node of glyphs) {
      canvas.draw(node, { x: node.x! - x, y: node.y! - y }, { x: node.scaleX!, y: node.scaleY! });
    }
    const pixels = canvas.context.getImageData(0, 0, width * scale, height * scale);
    const illuminate = prepareFoil(pixels, scale, title.x + x - foilOrigin.x, title.y + y - foilOrigin.y, pale);
    title.group!.add(canvas, 0);
    let lastMode: Foil | undefined, lastProgress: number, lastStrength: number;
    return {
      canvas, scale, pale,
      paint(mode, progress, strength) {
        if (canvas.destroyed || (lastMode === mode && lastProgress === progress && lastStrength === strength)) return;
        illuminate(mode, progress, strength);
        canvas.context.putImageData(pixels, 0, 0);
        canvas.paint();
        lastMode = mode;
        lastProgress = progress;
        lastStrength = strength;
      },
    };
  } catch (error) {
    canvas.destroy();
    throw error;
  } finally {
    // 透明填充保留字体依赖和布局边界；隐藏整个节点会使 ready 漏收字体。
    title.set({ color: 'transparent' });
  }
}

type NameData = NameFinishData & {
  name: string;
  renderScale: number;
  cardLayout: string;
  monsterFrame: string;
  pendulumFrame?: string;
};

export function setCardName(
  title: CompressText, data: NameData, { foilZIndex, ...layout }: CompressTextOptions & { foilZIndex?: number },
): LightLayer | undefined {
  const mode = resolveNameFinish(data);
  const foil = mode !== '' && !!String(data.name ?? '').trim();
  // 全卡膜覆盖普通印字，独立箔面使用自己的反光。
  if (foil && foilZIndex !== undefined) layout.zIndex = foilZIndex;
  title.set({ ...layout, text: data.name, color: foil ? 'transparent' : layout.color });
  const group = title.group!;
  let plate = plates.get(group);
  if (!foil || !title.rubyList.some(item => item.rubyNode.visible)) {
    plate?.canvas.destroy();
    plates.delete(group);
    return;
  }
  const scale = data.renderScale > 2 ? Math.min(4, Math.ceil(data.renderScale)) : 2;
  const pale = data.cardLayout === 'pendulum' ? data.pendulumFrame === 'synchro-pendulum'
    : data.cardLayout === 'monster' && data.monsterFrame === 'synchro';
  if (!plate || plate.canvas.destroyed || plate.scale !== scale || plate.pale !== pale) {
    const next = createPlate(title, scale, pale);
    plate?.canvas.destroy();
    plates.set(group, next);
    plate = next;
  }
  return (progress, strength) => plate.paint(mode, progress, strength);
}
