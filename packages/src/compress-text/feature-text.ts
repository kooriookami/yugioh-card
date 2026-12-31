import type { IText, ITextInputData } from '@leafer-ui/interface';
import type { TextLeafStyle } from './layout/types.ts';
import { Platform, Text } from '#leafer';
import { featureSettings, type FontFeatures } from '../utils/font-features.ts';
import { fontFamilies, getLoadedFontEntry } from '../utils/font-loader.ts';
import { isBrowser } from '../utils/index.ts';

type RenderCanvas = Parameters<Text['__drawRenderPath']>[0];
type FeatureContext = { fontFeatureSettings: string };

/** 只给实际启用特性的叶节点增加适配。资源收集和调用方始终看到原始 fontFamily。 */
class FeatureText extends Text {
  declare featureSettings: string;

  override __updateTextDrawData() {
    if (isBrowser) {
      const data = this.__;
      const original = data.fontFamily;
      try {
        // Leafer 在此生成量宽、填充、描边和离屏遮罩共用的 __font。
        data.fontFamily = original?.split(',').map(family => {
          const variant = getLoadedFontEntry(family)?.featureFaces?.get(this.featureSettings);
          return variant?.status === 'loaded' ? variant.family : family;
        }).join(',');
        super.__updateTextDrawData();
      } finally {
        data.fontFamily = original;
      }
      return;
    }

    // Leafer 在开始量宽时重设 font，Skia 会同时清空特性。只在这次同步测量内设置。
    const canvas = Platform.canvas!;
    const context = canvas.context as unknown as FeatureContext;
    const measure = canvas.measureText;
    canvas.save();
    try {
      canvas.measureText = text => {
        context.fontFeatureSettings = this.featureSettings;
        return measure.call(canvas, text);
      };
      super.__updateTextDrawData();
    } finally {
      canvas.measureText = measure;
      canvas.restore();
    }
  }

  override __draw(...args: Parameters<Text['__draw']>) {
    if (isBrowser) return super.__draw(...args);
    const [canvas] = args;
    canvas.save();
    try {
      super.__draw(...args);
    } finally {
      canvas.restore();
    }
  }

  override __drawRenderPath(canvas: RenderCanvas) {
    super.__drawRenderPath(canvas);
    if (!isBrowser) (canvas.context as unknown as FeatureContext).fontFeatureSettings = this.featureSettings;
  }
}

export function createTextLeaf(style: TextLeafStyle): IText {
  if (!style.fontFeatures) return new Text(style as ITextInputData);
  const { fontFeatures, ...data } = style;
  const node = new FeatureText(data as ITextInputData);
  node.featureSettings = featureSettings(fontFeatures);
  return node;
}

/** 独立 CompressText 没有卡片的 ready 周期，基础字体注册后自行请求并重排。 */
export function loadTextFeatures(family: string, features: FontFeatures | undefined, relayout: () => void) {
  if (!features) return;
  const settings = featureSettings(features);
  for (const name of fontFamilies(family)) {
    const variant = getLoadedFontEntry(name)?.requestFeatures?.(settings, false);
    if (variant?.status === 'loading') variant.promise?.then(relayout, () => {});
  }
}
