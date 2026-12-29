import type { IImage, ILeafer, ILeaferInputData, IRect } from '@leafer-ui/interface';
import { Text, Leafer, LeaferEvent, useCanvas } from 'leafer-unified';
import { isBrowser, isNode } from '../utils/index.ts';
import { getBrowserCardFonts, getNodeFontResource, type SkiaCanvas } from '../utils/font-loader.ts';
import { createCornerLight } from './corner-light.ts';
import { CardLight, type CardLightData, type LightLayer, type LightSurface } from './light.ts';
import { createPaperLight } from './paper-light.ts';
import { CardReadiness } from './readiness.ts';
import { registerImageSample } from './resources.ts';
import { createStampLight } from './stamp-light.ts';

const fontPathMap: Partial<Record<string, string>> = {
  YugiohCard: '/yugioh/font',
  YugiohSeries2Card: '/yugioh/font',
  RushDuelCard: '/rush-duel/font',
};

const resetAttr = () => {
  Text.changeAttr('lineHeight', {
    type: 'percent',
    value: 1.15,
  });
};

export interface CardOptions<TData extends object = object> {
  /** Leafer 画布或容器，Node 中可省略。 */
  view?: ILeaferInputData['view'];
  data?: Partial<TData>;
  resourcePath?: string;
  skia?: SkiaCanvas;
  /** 每轮 ready 的超时毫秒数，默认 30000。 */
  readyTimeout?: number;
}

export class Card<TData extends object = object> {
  leafer: ILeafer | null = null;
  declare artworkNode?: IRect | null;
  declare cornerMarkNode?: IImage | null;
  cardWidth = 100;
  cardHeight = 100;
  data = {} as TData;
  view: CardOptions<TData>['view'] | null = null;
  resourcePath: CardOptions<TData>['resourcePath'] | null = null;
  skia: SkiaCanvas | null | undefined = null;
  protected readonly light = new CardLight();
  #paper?: ReturnType<typeof createPaperLight>;
  #stamp?: ReturnType<typeof createStampLight>;
  #corner?: ReturnType<typeof createCornerLight>;
  #cornerImage?: object;
  private _readiness: CardReadiness;

  constructor(data: CardOptions<TData> = {}) {
    this.view = data.view;
    this.resourcePath = data.resourcePath;
    this.skia = data.skia;
    resetAttr();

    if (isNode) {
      if (!this.skia) {
        throw new Error('skia-canvas is required in Node environment');
      }
      useCanvas('skia', this.skia);
    }

    const fontPath = fontPathMap[(this as { tag?: string }).tag ?? ''];
    this._readiness = new CardReadiness(this, retry => {
      if (!fontPath) return null;
      const path = `${this.resourcePath}${fontPath}`;
      return isNode ? getNodeFontResource(path, this.skia!) : getBrowserCardFonts(path, retry);
    }, data.readyTimeout);
  }

  /**
   * 当前更新周期的资源、最终排版和渲染全部成功后完成。
   * @returns {Promise<void>}
   */
  get ready() {
    return this._readiness.promise;
  }

  setData(data: Partial<TData> = {}) {
    const patch = Object(data) as Partial<TData>;
    for (const key of Reflect.ownKeys(patch) as (keyof TData)[]) {
      if (!Object.prototype.propertyIsEnumerable.call(patch, key)) continue;
      const value = patch[key];
      if (value !== undefined) this.data[key] = value;
    }
    this._readiness.update();
  }

  initLeafer() {
    try {
      this.leafer = new Leafer({
        view: this.view ?? undefined,
        width: this.cardWidth,
        height: this.cardHeight,
      });
      this.leafer.on(LeaferEvent.END, () => {
        this.light.destroy();
        this.#paper = undefined;
        this.#stamp = undefined;
        this.#corner = undefined;
        this.#cornerImage = undefined;
      });
    } catch (error) {
      this._readiness.finish(error);
      this._readiness.destroy();
      throw error;
    }
  }

  draw() {
    // need to be overridden
  }

  #loadedImage(node?: IImage | null) {
    // 按本轮 URL 取已就绪的原图，Leafer 图片节点可能尚未刷新。
    const source = node?.url ? this._readiness.images.records.get(node.url)?.image : undefined;
    return source?.ready ? source.view : undefined;
  }

  protected setLightLayers(data: CardLightData & { roundCorners?: boolean; cornerMark?: string }, name?: LightLayer,
    surface?: LightSurface, stamp?: IImage, staticLight = false, stampPaper?: IImage | null) {
    const leafer = this.leafer!;
    const rounded = !!data.roundCorners;
    const corner = this.cornerMarkNode;
    // 图片就绪后按当前光位补绘，不依赖下一帧动画。
    this._readiness.afterImages = surface || stamp || corner?.url ? () => {
      surface?.prepare();
      this.light.paint();
    } : undefined;
    const reflections: LightLayer = (progress, fade) => {
      // 罕贵度已有正面光，开启动画只移动光位。闪膜仍用原始动画状态选择 CPU 或 WebGL。
      const strength = staticLight ? 1 : fade;
      name?.(progress, strength);
      const mark = strength > 0 ? this.#loadedImage(corner) : undefined;
      if (this.#cornerImage !== mark) {
        this.#corner?.canvas.destroy();
        this.#corner = undefined;
        this.#cornerImage = undefined;
        if (corner) corner.opacity = 1;
        if (mark && corner?.url && data.cornerMark) {
          this.#corner = createCornerLight(leafer, this.cardWidth, this.cardHeight, corner, data.cornerMark, mark);
          this.#cornerImage = mark;
          // 着色画布已经保留原图 Alpha。隐藏原图时改由画布登记资源，避免重复叠印边缘。
          if (this.#corner) {
            registerImageSample(this.#corner.canvas, corner.url);
            corner.opacity = 0;
          }
        }
      }
      this.#corner?.paint(progress, strength);
      const image = strength > 0 ? this.#loadedImage(stamp) : undefined;
      const stock = image && this.#loadedImage(stampPaper);
      if (this.#stamp && (this.#stamp.image !== image || this.#stamp.stock !== stock)) {
        this.#stamp.canvas.destroy();
        this.#stamp = undefined;
      }
      if (image && stamp && stock && stampPaper) {
        this.#stamp ??= createStampLight(leafer, this.cardWidth, this.cardHeight, stamp, stampPaper, image, stock);
        this.#stamp.paint(progress, strength);
      }
      const coverage = surface?.coverage;
      // 整卡膜和尚未完成取样的局部膜都不绘制纸面。N 和 R 直接使用整张纸面。
      const visible = strength > 0 && (!surface || !!coverage) && (!stamp || !!this.#stamp);
      if (this.#paper && (!visible || this.#paper.coverage !== coverage || this.#paper.rounded !== rounded || this.#paper.stamp !== this.#stamp)) {
        this.#paper.canvas.destroy();
        this.#paper = undefined;
      }
      if (!visible) return;
      this.#paper ??= createPaperLight(leafer, this.cardWidth, this.cardHeight, rounded, coverage, this.#stamp);
      this.#paper.paint(progress, strength);
    };
    this.light.update(data, leafer.renderer.config, surface?.paint, reflections);
  }

  applyCardScale() {
    const pixelRatio = isBrowser ? devicePixelRatio : 1;
    const { renderScale } = this.data as TData & { renderScale: number };
    const leafer = this.leafer!;
    leafer.pixelRatio = pixelRatio;
    leafer.width = this.cardWidth * renderScale / pixelRatio;
    leafer.height = this.cardHeight * renderScale / pixelRatio;
    leafer.scaleX = renderScale / pixelRatio;
    leafer.scaleY = renderScale / pixelRatio;
  }
}
