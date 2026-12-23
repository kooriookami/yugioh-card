import { isBrowser } from '../utils/index.ts';

export interface CardLightData {
  /** 实验功能。浏览器中让反光沿同一方向循环移动。 */
  animateLight: boolean;
}

/** 各图层共用单向循环进度和启动强度。静态正面光对应 (0, 0)。 */
export type LightLayer = (progress: number, strength: number) => void;

const cycleMs = 4000;
export const lightProgress = (elapsedMs: number) => (elapsedMs % cycleMs) / cycleMs;

/** 一张卡共用一个时钟。帧回调只更新材质，不触发 setData 或新的 ready 周期。 */
export class CardLight {
  #layers: LightLayer[] = [];
  #frame?: number;
  #elapsed = 0;
  #start?: number;
  #last = 0;

  update(data: CardLightData, ...layers: (LightLayer | undefined)[]) {
    this.#layers = layers.filter(layer => layer !== undefined);
    const play = isBrowser && typeof requestAnimationFrame === 'function' && data.animateLight === true && this.#layers.length > 0;
    if (!play) this.#stop();
    this.#paint();
    if (play && this.#frame === undefined) this.#frame = requestAnimationFrame(this.#tick);
  }

  #paint() {
    const progress = lightProgress(this.#elapsed);
    // 只在开启动画时淡入，跨过循环起点时保持全强度。
    const strength = Math.min(1, this.#elapsed / 250);
    for (const paint of this.#layers) paint(progress, strength);
  }

  #tick = (time: number) => {
    if (this.#frame === undefined) return;
    this.#start ??= time;
    // 按实际耗时推进，掉帧或切换箔面时仍沿同一方向移动。
    if (time - this.#last >= 1000 / 30 - 1) {
      this.#last = time;
      this.#elapsed = time - this.#start;
      this.#paint();
    }
    if (this.#frame !== undefined) this.#frame = requestAnimationFrame(this.#tick);
  };

  #stop() {
    if (this.#frame !== undefined) cancelAnimationFrame(this.#frame);
    this.#frame = this.#start = undefined;
    this.#elapsed = 0;
    this.#last = 0;
  }

  destroy() {
    this.#stop();
    this.#layers = [];
  }
}
