import { textGraphemes } from '../breaking/text-graphemes.ts';
import type { GlyphMeasurements } from '../glyph-metrics.ts';
import { getContourDistance } from '../glyph-profile.ts';
import { rtStretchTargetWidthRatio } from './body-scale.ts';
import type { JpReading, TextItem } from './types.ts';
import { jpUnitsPerEm } from '../jp-units.ts';

// 第 13 期日文 OCG 扫描样本的近似值。tracking 按注音字号计算，借位阈值按母字字号计算。
const rubySpacing = {
  title: { tracking: 0.12, edgeInset: 0.3, latinInset: 1 / 6 },
  body: {
    tracking: 0.09,
    longTracking: -0.02,
    wordWidth: 1.5, // 多母字合注达到这个母字宽度时，先按常规字距排。
    initialAllowance: 1.2, // 开始横压前可借用的注音字身总数
    condensedScale: 0.785, // 13.25px 的长读音常用字宽约为 10.4px。
    minClearance: 0.064, // 同组笔画预留给合成粗体的距离，按注音字身计。
    baseWidthBlend: 0.5, // 0 取对齐前宽度，1 取对齐后宽度
    stretchRatio: 0.96,
    maxExtraSpacing: 0.5, // 整组相对基础跨度最多补多少个注音字身
    shortLetterSpace: 0.088, // 独立字母的三个假名，按正文字身留空
    letterSpace: 0.1, // 四个及以上假名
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
  /** 整组开始横压前可以借用的宽度，和组内收字距共用。 */
  initialAllowance: number;
}

export type JpRubyResolver = (reading: JpReading, abbreviation: boolean) => JpRubyShape | undefined;

// 只拆分具有全角字身的独立假名和日文间隔符。组合字符、异体选择符等保留原生塑形。
const kana = /^[ぁ-ゖゝゞァ-ヺ・ーヽヾ＝]+$/u;
const han = /\p{Script=Han}/u;
const latinWord = /^[A-Za-z.]+$/u;
const letter = /^[A-Za-z]$/u;
const japanese = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー０-９]$/u;
const distances = new WeakMap<GlyphMeasurements, Map<string, number | null>>();

// 读音可以使用的两侧余白总和。单个卡名字母需要容纳「P（ペンデュラム）」这类读音。
export function jpRubyAllowance(region: 'title' | 'body', grouped: boolean, em: number, parentEm: number) {
  if (region === 'title') return grouped ? 2 * em : parentEm * rubySpacing.titleOverhang;
  return (grouped ? 4 : 2.5) * em;
}

// 用完常规余量才横压。达到常用窄幅后继续借位，借满后只收窄读音。
export function fitJpRubyWidth(natural: number, base: number, allowance: number, initialAllowance: number, body = false) {
  const scale = body ? rubySpacing.body.condensedScale : rubySpacing.condensedScale;
  const preferred = Math.max(base + initialAllowance, natural * scale);
  return Math.min(natural, base + allowance, preferred);
}

// 字母与日文之间的基础字偶距为零。只恢复相邻日文字朝向字母一侧的留白，
// 所以「てX召」两侧宽度不同。记录在后一个字上，换行时自然丢弃跨行间隔。
export function spaceJpRubyLetters(items: TextItem[], metrics: GlyphMeasurements) {
  const { shortLetterSpace, letterSpace, maxLetterSpace } = rubySpacing.body;
  for (const [i, { ruby, rt }] of items.entries()) {
    if (!rt.text || !letter.test(ruby.text) || !ruby.bodyRun) continue;
    const before = items[i - 1]?.ruby;
    const after = items[i + 1]?.ruby;
    if (/[A-Za-z]$/u.test(before?.text ?? '') || /^[A-Za-z]/u.test(after?.text ?? '')) continue;
    // 按读音长度给母字留位，避免注音字号或平台测宽的细微变化改变正文断点。
    const active = rt.text.length >= 3 && kana.test(rt.text) && (rt.width ?? 0) > ruby.originalWidth;
    const extra = rt.text.length === 3 ? shortLetterSpace : letterSpace;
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

function titleStretchSpan({ ruby, width }: JpReading, n: number, em: number, parentEm: number) {
  const cells = width * (n - 1) / n;
  const latin = latinWord.test(ruby.text);
  // 英文词只读两个假名时，首尾与中间三处留白等宽。
  if (latin && n === 2) return (width + em) / 3;
  if ((!latin && !han.test(ruby.text)) || !ruby.originalWidth) return cells;
  // 首尾假名中心的内收量跟随母字横压，比例英字留白比汉字小。
  const inset = latin ? rubySpacing.title.latinInset : rubySpacing.title.edgeInset;
  return Math.min(cells, width - 2 * inset * parentEm * width / ruby.originalWidth);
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

function bodyTracking({ ruby, rt }: JpReading, abbreviation: boolean, parentEm: number) {
  const { tracking, longTracking, wordWidth } = rubySpacing.body;
  // 按母字原宽判断合注词的疏密，同一个词不随整行的压缩率切换字距。
  if (rt.text.length === 2 || (rt.stretchGaps && !abbreviation && ruby.originalWidth >= wordWidth * parentEm)) return tracking;
  return rt.text.length === 3 ? 0 : longTracking;
}

function measureKana(metrics: GlyphMeasurements, text: string, em: number, tracking: number, body: boolean) {
  if (!kana.test(text)) return;
  const { units, getMeasurement } = metrics;
  let pairs = distances.get(metrics);
  if (!pairs) {
    pairs = new Map();
    distances.set(metrics, pairs);
  }

  const origins = [0];
  const minExtras: number[] | undefined = body ? [] : undefined;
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
    // 先保留自然跨度供整组伸缩使用。每对假名能再收多少，由这对笔画的实际距离决定。
    minExtras?.push(em * (1 - distance / jpUnitsPerEm + rubySpacing.body.minClearance) - step);
    origins.push(origins[i - 1] + step);
  }
  return { origins, minExtras };
}

/** 全角假名的自然原点，和母字宽度、注音组的压缩或展开无关。 */
export function jpKanaOrigins(metrics: GlyphMeasurements, text: string, em: number, tracking: number) {
  return measureKana(metrics, text, em, tracking, false)?.origins;
}

export function createJpRubyResolver(
  metrics: GlyphMeasurements, region: 'title' | 'body', em: number, parentEm: number,
): JpRubyResolver {
  const body = region === 'body';
  const room = body ? rubySpacing.body.initialAllowance * em : em;
  return (reading, abbreviation) => {
    const { rt, ruby, width: baseWidth } = reading;
    const { text } = rt;
    const n = text.length;
    if (n < 2 || !(baseWidth > 0)) return;
    const tracking = body ? bodyTracking(reading, abbreviation, parentEm) : rubySpacing.title.tracking;
    const measured = measureKana(metrics, text, em, tracking, body);
    if (!measured) return;
    const { origins, minExtras } = measured;

    const span = origins[n - 1];
    const singleTitle = region === 'title' && !rt.stretchGaps;
    // 已给独立字母留位时，按横压前的字母宽试排。最终仍受实际行宽和邻组限制。
    const initialAllowance = body && rt.spacedLetter ? room + Math.max(0, ruby.originalWidth - baseWidth) : room;
    // 缩写中的各段共用母字范围，短段不单独拉开读音，避免挤窄相邻长段。
    const allowance = abbreviation ? 0 : singleTitle ? parentEm * rubySpacing.titleOverhang : initialAllowance;
    const excess = span + em - baseWidth - allowance;
    let extra = 0;
    if (excess > 0) {
      extra = Math.max(rubySpacing.condensedTracking * em, -excess / (n - 1));
    } else if (rt.stretchGaps && !abbreviation) {
      const target = body ? bodyStretchSpan(reading, n, span, em) : titleStretchSpan(reading, n, em, parentEm);
      extra = Math.max(0, (target - span) / (n - 1));
    }
    // 在组间避让前确定最终跨度，让居中、借位和横压都使用同一组宽。
    if (minExtras) {
      let added = 0;
      for (let i = 1; i < n; i++) {
        added += Math.max(extra, minExtras[i - 1]);
        origins[i] += added;
      }
      extra = 0;
    }
    const width = origins[n - 1] + extra * (n - 1) + em;
    for (let i = 0; i < n; i++) origins[i] += extra * i - width / 2;
    return { origins, width, initialAllowance };
  };
}
