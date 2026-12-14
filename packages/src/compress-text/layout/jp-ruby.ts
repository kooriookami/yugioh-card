import { textGraphemes } from '../breaking/text-graphemes.ts';
import type { GlyphMeasurements } from '../glyph-metrics.ts';
import { getContourDistance } from '../glyph-profile.ts';
import { rtStretchTargetWidthRatio } from './body-scale.ts';
import type { JpReading } from './types.ts';

// 第 13 期日文 OCG 扫描样本的近似值。tracking 按注音字号计算，借位阈值按母字字号计算。
const rubySpacing = {
  title: { tracking: 0.12, longTracking: 0.12, edgeInset: 0.3 },
  body: {
    tracking: 0.11,
    longTracking: 0,
    baseWidthBlend: 0.5, // 0 取对齐前宽度，1 取对齐后宽度
    stretchRatio: 0.96,
    maxExtraSpacing: 0.5, // 整组相对基础跨度最多补多少个注音字身
  },
  contourScale: 0.45,
  condenseAfter: 0.65,
  condensedScale: 0.8,
  condensedTracking: -0.05,
};

export interface JpRubyShape {
  /** 各假名的绘制原点相对组中心的距离，尚未应用组的横向倍率。 */
  origins: number[];
  width: number;
  scale: number;
}

export type JpRubyResolver = (reading: JpReading) => JpRubyShape | undefined;

// 只拆分具有全角字身的独立假名和日文间隔符。组合字符、异体选择符等保留原生塑形。
const kana = /^[ぁ-ゖゝゞァ-ヺ・ーヽヾ＝]+$/u;
const han = /\p{Script=Han}/u;
const distances = new WeakMap<GlyphMeasurements['font'], Map<string, number | null>>();

function bodyStretchSpan(reading: JpReading, n: number, span: number, em: number) {
  const { ruby, width, bodyWidthBeforeJustify: before } = reading;
  const { baseWidthBlend, stretchRatio, maxExtraSpacing } = rubySpacing.body;
  const blend = before !== undefined && span + em < width &&
    han.test(ruby.text) && textGraphemes(ruby.text).length !== n;
  const base = blend ? before + (width - before) * baseWidthBlend : width;
  // 短读音先按格等分，超过四个假名时随密度平滑过渡到九成宽目标。
  const cells = base * (n - 1) / n;
  const mix = n > 4 ? Math.max(0, Math.min(1, (n * em / base - 0.35) / 0.30)) : 0;
  const minimum = Math.max(span, cells + mix * (base * rtStretchTargetWidthRatio - em - cells));
  if (!blend) return minimum;
  return Math.max(minimum, Math.min(base * (stretchRatio - 1 / n), minimum + maxExtraSpacing * em));
}

export function createJpRubyResolver(
  metrics: GlyphMeasurements, region: 'title' | 'body', em: number, parentEm: number,
): JpRubyResolver {
  const { font, units, getMeasurement } = metrics;
  const config = rubySpacing[region];
  let pairs = distances.get(font);
  if (!pairs) {
    pairs = new Map();
    distances.set(font, pairs);
  }

  return reading => {
    const { rt, ruby, width: baseWidth } = reading;
    const { text } = rt;
    const n = text.length;
    if (n < 2 || !kana.test(text) || !(baseWidth > 0)) return;
    const tracking = n === 2 ? config.tracking : config.longTracking;
    const origins = [0];
    for (let i = 1; i < n; i++) {
      const key = text.slice(i - 1, i + 1);
      let distance = pairs.get(key);
      if (distance === undefined) {
        const a = getMeasurement(key[0]);
        const b = getMeasurement(key[1]);
        distance = a?.advance === units && b?.advance === units
          ? getContourDistance(a.glyph, b.glyph, units) : null;
        pairs.set(key, distance);
      }
      if (distance === null) return;
      const step = em * (1 + tracking - rubySpacing.contourScale * distance / 1024);
      if (step + em * rubySpacing.condensedTracking <= 0) return;
      origins.push(origins[i - 1] + step);
    }

    const span = origins[n - 1];
    const tight = span + em - baseWidth > parentEm * rubySpacing.condenseAfter;
    let extra = 0;
    if (tight) {
      extra = rubySpacing.condensedTracking * em;
    } else if (rt.stretchGaps) {
      let target = region === 'body' ? bodyStretchSpan(reading, n, span, em) : baseWidth * (n - 1) / n;
      if (region === 'title' && han.test(ruby.text) && ruby.originalWidth > 0) {
        // 汉字卡名首尾假名的中心各留约 0.3 个压缩后的母字。
        const inset = rubySpacing.title.edgeInset * parentEm * baseWidth / ruby.originalWidth;
        target = Math.min(target, baseWidth - 2 * inset);
      }
      extra = Math.max(0, (target - span) / (n - 1));
    }
    const width = span + extra * (n - 1) + em;
    for (let i = 0; i < n; i++) origins[i] += extra * i - width / 2;
    return { origins, width, scale: tight ? rubySpacing.condensedScale : 1 };
  };
}
