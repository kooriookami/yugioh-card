import type { GlyphMeasurements, GlyphMetric, GlyphResolver } from './glyph-metrics.ts';
import { getContourDistance, getTitleDistance } from './glyph-profile.ts';
import { jpUnitsPerEm } from './jp-units.ts';

// 横排实卡的近似参数，除 strength 外均为 1000 UPM 下的距离。
const optical = {
  tracking: 70,
  strength: 0.45,
  punctuation: -100,
  periodBeforeNumber: 92,
  periodBeforeBullet: 144,
  period: 16,
  middleDot: 16,
  circledNumber: -40,
};

const opening = /^[「『【（〈《［〔]$/u;
const closing = /^[。、，．」』】）〉》］〕]$/u;
const centered = /^[：；・]$/u;
const latin = /^[A-Za-z∀]$/u;
const symbol = /^[×＆＋－＝●☆★△]$/u;
const circled = /^[①-⑳]$/u;
const titleSpacing = { tracking: 173, strength: 0.656, minClearance: 64, smallKana: -30 };
// 平假名、片假名的拗音及小元音共用一个间距修正，不区分浊音或具体字对。
const kanaDigraph = /^[ぁ-ゖァ-ヺ][ぁぃぅぇぉゃゅょァィゥェォャュョ]$/u;
const japanese = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]$/u;
const digit = /^[0-9]$/u;
const separator = /^[・－＆×＋＝：；]$/u;

function titlePair(a: string, b: string) {
  const ja = japanese.test(a);
  const jb = japanese.test(b);
  return (ja && jb) || separator.test(a) || separator.test(b) ||
    (ja && (latin.test(b) || digit.test(b))) || (jb && (latin.test(a) || digit.test(a)));
}

/** 单字的逻辑框用于行首尾、注音居中和没有可用字偶的边界。 */
const getMarkMetric = (char: string, measurements: GlyphMeasurements, title: boolean): GlyphMetric | null => {
  const narrow = char === '！' || char === '？';
  if (!opening.test(char) && !closing.test(char) && !centered.test(char) && !narrow && !latin.test(char) && !symbol.test(char)) return null;
  const raw = measurements.getMeasurement(char);
  if (!raw) return null;
  const { units } = measurements;
  const width = raw.advance / units;
  // 在全角字框内恢复标点的半角排版位置，保留原来的轮廓和基线。
  if (opening.test(char)) return { width: 0.5, offset: 0.5 - width };
  if (closing.test(char)) return { width: 0.5, offset: 0 };
  if (centered.test(char)) return { width: 0.5, offset: (0.5 - width) / 2 };
  const trim = narrow ? 0.75 : title && symbol.test(char) ? 0.5 : 0;
  return { width: width - (raw.left + raw.right) * trim / units, offset: -raw.left * trim / units };
};

const getDelta = (a: string, b: string, distance: number, isRegular: (char: string) => boolean) => {
  if ((closing.test(a) && isRegular(b)) || (opening.test(b) && isRegular(a))) return optical.punctuation;
  if (a === '。' && circled.test(b)) return optical.periodBeforeNumber;
  if (a === '。' && b === '●') return optical.periodBeforeBullet;

  let delta = optical.tracking - optical.strength * distance;
  for (const ch of [a, b]) {
    if (centered.test(ch)) delta += (1 - optical.strength) * jpUnitsPerEm / 4;
    if (circled.test(ch)) delta += optical.circledNumber;
  }
  if (b === '。') delta += optical.period;
  if (a === '・' || b === '・') delta += optical.middleDot;
  return delta;
};

export const createJpSpacing = (mode: 'title' | 'optical', measurements: GlyphMeasurements, baseMetric: GlyphResolver): GlyphResolver => {
  const { units, getMeasurement } = measurements;
  const title = mode === 'title';
  const pairs = new Map<string, { gap: number; clearance: number }>();
  const metrics = new Map<string, GlyphMetric>();
  const resolve = (char: string) => {
    const cached = metrics.get(char);
    if (cached) return cached;
    const metric = baseMetric(char) ?? getMarkMetric(char, measurements, title);
    if (metric) metrics.set(char, metric);
    return metric;
  };

  const isRegular = (char: string) => !circled.test(char) && !!baseMetric(char);
  const adjust = (a: string, b: string, distance: number, trimRight: number, trimLeft: number) => {
    if (/[！？]/u.test(a + b)) return 0;
    const leftLatin = latin.test(a);
    const rightLatin = latin.test(b);
    // 正文字母旁的居中标点仍按半角框计算轮廓间距，其他混排边界保留单字度量。
    if (leftLatin !== rightLatin && !centered.test(leftLatin ? b : a)) return 0;
    if (leftLatin && rightLatin) {
      const delta = optical.tracking - optical.strength * distance;
      return (title ? Math.min(0, delta) : delta) / jpUnitsPerEm;
    }
    // 全角标点只扣相邻一侧多出的空白。用半角框估算距离，再扣掉单字框已做的调整。
    // 例如「。そ」两字绘制原点的间距应为 500 - 100 = 400u。
    const removed = (closing.test(a) || centered.test(a) ? trimRight : 0)
      + (opening.test(b) || centered.test(b) ? trimLeft : 0);
    const delta = getDelta(a, b, distance - removed * jpUnitsPerEm, isRegular);
    return delta / jpUnitsPerEm - removed + trimRight + trimLeft;
  };

  // 断行和光学字偶距共用轮廓。未知轮廓不提供额外的收紧额度。
  const measurePair = (a: string, b: string, needClearance = false) => {
    const key = a + b;
    const contour = title && titlePair(a, b);
    const enabled = !title || (latin.test(a) && latin.test(b)) || contour;
    if (!enabled && !needClearance) return null;
    const cached = pairs.get(key);
    if (cached) return cached;
    const first = resolve(a);
    const second = resolve(b);
    const before = getMeasurement(a);
    const after = getMeasurement(b);
    const distance = before && after ? getContourDistance(before.glyph, after.glyph, units) : null;
    const trimRight = first && before ? before.advance / units - first.width + first.offset : 0;
    const trimLeft = second ? -second.offset : 0;
    let gap = 0;
    if (contour && before && after && distance !== null && (first || digit.test(a)) && (second || digit.test(b))) {
      const weighted = getTitleDistance(before.glyph, after.glyph, units) ?? distance;
      const tracking = titleSpacing.tracking + (kanaDigraph.test(key) ? titleSpacing.smallKana : 0);
      const delta = tracking - titleSpacing.strength * weighted;
      // 目标按原生进宽计算。扣除单字框已经做过的调整，并限制进一步收紧的幅度。
      const current = distance - (trimRight + trimLeft) * jpUnitsPerEm;
      const target = Math.max(distance + delta, Math.min(current, titleSpacing.minClearance));
      gap = (target - current) / jpUnitsPerEm;
    } else if (enabled && first && second && distance !== null) {
      gap = adjust(a, b, distance, trimRight, trimLeft);
    }
    const clearance = distance === null ? 0 : distance + (gap - trimRight - trimLeft) * jpUnitsPerEm;
    const value = { gap, clearance };
    if (pairs.size >= 16384) pairs.clear();
    pairs.set(key, value);
    return value;
  };
  return Object.assign(resolve, {
    pair: (a: string, b: string) => measurePair(a, b)?.gap ?? 0,
    clearance: (a: string, b: string) => measurePair(a, b, true)!.clearance,
  });
};
