import { textGraphemes } from '../breaking/text-graphemes.ts';
import type { GlyphMeasurements } from '../glyph-metrics.ts';
import { getContourDistance } from '../glyph-profile.ts';
import { rtStretchTargetWidthRatio } from './body-scale.ts';
import type { JpReading, TextItem } from './types.ts';
import { jpUnitsPerEm } from '../jp-units.ts';

// 第 13 期日文 OCG 扫描样本的近似值。tracking 按注音字号计算，借位阈值按母字字号计算。
const rubySpacing = {
  title: { tracking: 0.12, longTracking: 0.12, edgeInset: 0.3 },
  body: {
    tracking: 0.11,
    longTracking: 0,
    baseWidthBlend: 0.5, // 0 取对齐前宽度，1 取对齐后宽度
    stretchRatio: 0.96,
    maxExtraSpacing: 0.5, // 整组相对基础跨度最多补多少个注音字身
    letterSpace: 0.1, // 长读音的独立字母与日文相邻时，按正文字身留空
    maxLetterSpace: 0.2, // 包含日文侧恢复的留白
  },
  contourScale: 0.45,
  titleOverhang: 0.65,
  condensedScale: 0.8,
  condensedTracking: -0.05,
};

export interface JpRubyShape {
  /** 各假名的绘制原点相对组中心的距离，尚未应用组的横向倍率。 */
  origins: number[];
  width: number;
}

export type JpRubyResolver = (reading: JpReading, abbreviation: boolean) => JpRubyShape | undefined;

// 只拆分具有全角字身的独立假名和日文间隔符。组合字符、异体选择符等保留原生塑形。
const kana = /^[ぁ-ゖゝゞァ-ヺ・ーヽヾ＝]+$/u;
const han = /\p{Script=Han}/u;
const letter = /^[A-Za-z]$/u;
const japanese = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー０-９]$/u;
const distances = new WeakMap<GlyphMeasurements, Map<string, number | null>>();

// 读音可以使用的两侧余白总和。单个卡名字母需要容纳「P（ペンデュラム）」这类读音。
export function jpRubyAllowance(region: 'title' | 'body', grouped: boolean, em: number, parentEm: number) {
  if (region === 'title') return grouped ? 2 * em : parentEm * rubySpacing.titleOverhang;
  return (grouped ? 4 : 2.5) * em;
}

// 先在一个注音字身的余量内逐渐收窄。达到常用的 80% 后可继续借位，借满后只收窄读音。
export function fitJpRubyWidth(natural: number, base: number, allowance: number, em: number, singleTitle: boolean) {
  const initial = base + (singleTitle ? allowance : Math.min(allowance, em));
  const preferred = Math.min(base + allowance, Math.max(initial, natural * rubySpacing.condensedScale));
  return Math.min(natural, preferred);
}

// 字母与日文之间的基础字偶距为零。只恢复相邻日文字朝向字母一侧的留白，
// 所以「てX召」两侧宽度不同。记录在后一个字上，换行时自然丢弃跨行间隔。
export function spaceJpRubyLetters(items: TextItem[], metrics: GlyphMeasurements, fontSize: number) {
  const { letterSpace, maxLetterSpace } = rubySpacing.body;
  for (const [i, { ruby, rt }] of items.entries()) {
    if (!rt.text || !letter.test(ruby.text) || !ruby.bodyRun) continue;
    const before = items[i - 1]?.ruby;
    const after = items[i + 1]?.ruby;
    if (/[A-Za-z]$/u.test(before?.text ?? '') || /^[A-Za-z]/u.test(after?.text ?? '')) continue;
    // 每侧分摊超出部分的 1/5，三假名「リンク」通常只需约 0.08em。
    const excess = (rt.width ?? 0) - ruby.originalWidth;
    const active = rt.text.length >= 3 && kana.test(rt.text) && excess > 0;
    const extra = active ? Math.min(letterSpace, excess / (5 * fontSize)) : 0;
    rt.spacedLetter = false;
    for (const left of [true, false]) {
      const neighbor = left ? before : after;
      const part = neighbor?.bodyRun?.segments.at(left ? -1 : 0);
      if (!part?.metric || !japanese.test(part.text)) continue;
      const raw = metrics.getMeasurement(part.text);
      if (!raw) continue;
      const trim = left ? raw.advance / metrics.units - part.metric.width + part.metric.offset : -part.metric.offset;
      const gap = active ? Math.max(0, Math.min(maxLetterSpace, trim + extra)) : 0;
      (left ? ruby : after).pairGapEm = gap;
      if (gap) rt.spacedLetter = true;
    }
  }
}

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

/** 全角假名的自然原点，和母字宽度、注音组的压缩或展开无关。 */
export function jpKanaOrigins(metrics: GlyphMeasurements, text: string, em: number, tracking: number) {
  if (!kana.test(text)) return;
  const { units, getMeasurement } = metrics;
  let pairs = distances.get(metrics);
  if (!pairs) {
    pairs = new Map();
    distances.set(metrics, pairs);
  }

  const origins = [0];
  for (let i = 1; i < text.length; i++) {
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
    const step = em * (1 + tracking - rubySpacing.contourScale * distance / jpUnitsPerEm);
    if (step + em * rubySpacing.condensedTracking <= 0) return;
    origins.push(origins[i - 1] + step);
  }
  return origins;
}

export function createJpRubyResolver(
  metrics: GlyphMeasurements, region: 'title' | 'body', em: number, parentEm: number,
): JpRubyResolver {
  const config = rubySpacing[region];
  return (reading, abbreviation) => {
    const { rt, ruby, width: baseWidth } = reading;
    const { text } = rt;
    const n = text.length;
    if (n < 2 || !(baseWidth > 0)) return;
    const origins = jpKanaOrigins(metrics, text, em, n === 2 ? config.tracking : config.longTracking);
    if (!origins) return;

    const span = origins[n - 1];
    const singleTitle = region === 'title' && !rt.stretchGaps;
    // 缩写中的各段共用母字范围，短段不单独拉开读音，避免挤窄相邻长段。
    const allowance = abbreviation ? 0 : singleTitle ? parentEm * rubySpacing.titleOverhang : em;
    const excess = span + em - baseWidth - allowance;
    let extra = 0;
    if (excess > 0) {
      extra = Math.max(rubySpacing.condensedTracking * em, -excess / (n - 1));
    } else if (rt.stretchGaps && !abbreviation) {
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
    return { origins, width };
  };
}
