import type { ICanvas, ICanvasContext2D, IPointData, IUI } from '@leafer-ui/interface';
import { isBrowser } from '../utils/index.ts';

// 反光模块只暴露绘制所需的画布接口，避免发布声明依赖某个平台的实现类。
export interface LightCanvas extends ICanvas {
  readonly context: ICanvasContext2D;
  draw(ui: IUI, offset?: IPointData, scale?: number | IPointData, rotation?: number): void;
  paint(): void;
}

export interface CardLightData {
  /** 在浏览器中播放纸面、罕贵度、卡名、钢印和角标反光。纸面和闪膜的白光峰值分别为 13.5% 和 20%。 */
  animateLight: boolean;
}

/** 卡片时钟提供光位和动画淡入系数。开启静态高光的图层始终使用完整强度。 */
export type LightLayer = (progress: number, strength: number) => void;

export interface LightSurface {
  prepare: () => void;
  paint: LightLayer;
  /** 局部材质取样完成后提供固定覆盖率。整卡膜没有可单独受光的纸面。 */
  readonly coverage?: Uint8ClampedArray;
}

const cycleMs = 5000;
const maxFPS = 120;
export const lightProgress = (elapsedMs: number) => (elapsedMs % cycleMs) / cycleMs;
// 按首帧划分时间段，避免在 144 Hz 上每次等待满 8.33 ms 退化成 72 fps。
export const lightFrame = (elapsedMs: number) => Math.round(elapsedMs * maxFPS / 1000);

/** 一张卡共用一个时钟。帧回调只更新材质，不触发 setData 或新的 ready 周期。 */
export class CardLight {
  #layers: LightLayer[] = [];
  #frame?: number;
  #elapsed = 0;
  #start?: number;
  #restoreLimit?: () => void;

  update(data: CardLightData, renderer: { maxFPS?: number }, ...layers: (LightLayer | undefined)[]) {
    this.#layers = layers.filter(layer => layer !== undefined);
    const play = isBrowser && typeof requestAnimationFrame === 'function' && data.animateLight === true && this.#layers.length > 0;
    if (!play) this.#stop();
    this.paint();
    if (play && this.#frame === undefined) {
      // 播放期间只做一次限帧。Leafer 自带的间隔限制会丢掉高刷屏上的短帧。
      if (renderer.maxFPS === maxFPS) {
        renderer.maxFPS = 0;
        this.#restoreLimit = () => { if (renderer.maxFPS === 0) renderer.maxFPS = maxFPS; };
      }
      this.#frame = requestAnimationFrame(this.#tick);
    }
  }

  paint() {
    const progress = lightProgress(this.#elapsed);
    // 只在开启动画时淡入，跨过循环起点时保持全强度。
    const strength = Math.min(1, this.#elapsed / 250);
    for (const paint of this.#layers) paint(progress, strength);
  }

  #tick = (time: number) => {
    if (this.#frame === undefined) return;
    this.#start ??= time;
    // 跟随浏览器刷新。按时间而非帧数推进，高刷、掉帧和切换材质都不会改变速度。
    const elapsed = time - this.#start;
    if (lightFrame(elapsed) > lightFrame(this.#elapsed)) {
      this.#elapsed = elapsed;
      this.paint();
    }
    if (this.#frame !== undefined) this.#frame = requestAnimationFrame(this.#tick);
  };

  #stop() {
    if (this.#frame !== undefined) cancelAnimationFrame(this.#frame);
    this.#restoreLimit?.();
    this.#restoreLimit = undefined;
    this.#frame = this.#start = undefined;
    this.#elapsed = 0;
  }

  destroy() {
    this.#stop();
    this.#layers = [];
  }
}
