import { fontFamilies, fontFamilyKey, getLoadedFontEntry, type FontEntry } from '../utils/font-loader.ts';
import { getFontInfo, type FontGlyph, type FontInfo } from '../utils/font-info.ts';
import { createJpSpacing } from './jp-spacing.ts';
import { jpUnitsPerEm } from './jp-units.ts';
import { featureSettings, normalizeFeatures, type FontFeatures } from '../utils/font-features.ts';

// scale 是每侧留白的保留比例，padding 是 1000 UPM 下的每侧补白。
const baseSideBearings = {
  han: { scale: 0.5, padding: 30 },
  kanaAndMarks: { scale: 0.5, padding: 0 },
  fullWidthDigits: { scale: 0.5, padding: 30 },
  circledNumbers: { scale: 0.5, padding: 0 },
};

interface GlyphMeasurement {
  glyph: FontGlyph;
  advance: number;
  left: number;
  right: number;
}

export interface GlyphMetric {
  width: number;
  offset: number;
  offsetY?: number;
}

export interface GlyphResolver {
  (character: string): GlyphMetric | null;
  /** 用整行母字的原生进宽确定卡名字距，独立于注音分组。 */
  forName?(graphemes: readonly string[]): GlyphResolver;
  /** 在相邻两个逻辑字框之间增加的距离，单位 em。 */
  pair?(first: string, second: string): number;
  /** 光学调整后的轮廓净空与定行后才使用的长音符间距修正，单位 u。 */
  pairMetrics?(first: string, second: string): { clearance: number; longMark: number };
  /** 正文行首和行尾从逻辑字框扣除的距离，单位 em。负值表示补回留白。 */
  lineEdges?(char: string, width: number, offset: number): { start?: number; end: number } | undefined;
}

export type SideBearingMode = 'native' | 'title' | 'optical';

const scripts = /^[\p{Script_Extensions=Han}\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}]$/u;
const letter = /^\p{Letter}$/u;
const ideographs = /^[\p{Unified_Ideograph}\uF900-\uFAFF\u{2F800}-\u{2FA1F}]$/u;
const fullWidthDigits = /^[０-９]$/u;
const circledNumbers = /^[①-⑳]$/u;
export interface GlyphMeasurements {
  font: FontInfo;
  units: number;
  getMeasurement(character: string): GlyphMeasurement | null | undefined;
}

const caches = new WeakMap<FontEntry, Map<string, GlyphMeasurements>>();
const jpResolvers = new WeakMap<GlyphMeasurements, Partial<Record<Exclude<SideBearingMode, 'native'>, GlyphResolver>>>();

const getSideBearingRule = (character: string) => {
  if (Array.from(character).length !== 1) return null;
  if (fullWidthDigits.test(character)) return baseSideBearings.fullWidthDigits;
  if (circledNumbers.test(character)) return baseSideBearings.circledNumbers;
  if (!scripts.test(character) || !letter.test(character)) return null;
  return ideographs.test(character) ? baseSideBearings.han : baseSideBearings.kanaAndMarks;
};

export const isSpacingCharacter = (character: string) => getSideBearingRule(character) !== null;

/** 特性可能同时改变字形和进宽。无法用一个字形表示时交回原生塑形。 */
const measure = (codePoint: number, font: FontInfo, features?: FontFeatures) => {
  const run = features && font.layout(String.fromCodePoint(codePoint), features);
  if (run && run.glyphs.length !== 1) return null;
  const glyph = run ? run.glyphs[0] : font.glyphForCodePoint(codePoint);
  const advance = glyph.advanceWidth;
  const { minX, maxX } = glyph.bbox;
  const values = [advance, minX, advance - maxX, maxX - minX];
  if (!values.every(Number.isFinite)) return null;
  const [width, left, right, ink] = values.map(value => Math.abs(value - Math.round(value)) <= 0.01 ? Math.round(value) : value);
  return width > 0 && ink > 0 ? { glyph, advance: width, left, right } : null;
};

/** 同一加载实例只解析一次。不同特性组合分别保存度量、字偶距和注音轮廓间距。 */
export const getGlyphMeasurements = (fontFamily: string, fonts?: ReadonlyMap<string, FontEntry>, features?: FontFeatures) => {
  const family = fontFamilies(fontFamily)[0];
  const entry = fonts === undefined ? getLoadedFontEntry(family) : [...fonts].find(([name]) => fontFamilyKey(name) === fontFamilyKey(family))?.[1];
  if (!entry || entry.status !== 'loaded') return null;
  const font = getFontInfo(entry);
  if (!font) return null;
  const units = font.unitsPerEm;
  let variants = caches.get(entry);
  if (!variants) caches.set(entry, variants = new Map());
  const selection = normalizeFeatures(features);
  const key = featureSettings(selection);
  const existing = variants.get(key);
  if (existing) return existing;
  const cache = new Map<string, GlyphMeasurement | null>();
  const getMeasurement = (character: string) => {
    if (!cache.has(character)) {
      let metric: GlyphMeasurement | null = null;
      try {
        const codePoint = character.codePointAt(0)!;
        if (font.hasGlyphForCodePoint(codePoint)) metric = measure(codePoint, font, selection);
      } catch { /* 无法确认字形覆盖时保留原生路径。 */ }
      cache.set(character, metric);
    }
    return cache.get(character);
  };
  const measurements = { font, units, getMeasurement };
  variants.set(key, measurements);
  return measurements;
};

/** 卡名和正文共用分类留白。单字框仅处理自身左右两侧，不依赖邻字。 */
const getBaseMetric = (character: string, { units, getMeasurement }: GlyphMeasurements): GlyphMetric | null => {
  const spacing = getSideBearingRule(character);
  if (!spacing) return null;
  const metric = getMeasurement(character);
  if (!metric) return null;
  const { advance, left, right } = metric;
  const padding = spacing.padding * units / jpUnitsPerEm;
  const newLeft = Math.ceil(left * spacing.scale + padding);
  const newRight = Math.ceil(right * spacing.scale + padding);
  const width = advance + newLeft - left + newRight - right;
  if (width <= 0) return null;
  return { width: width / units, offset: (newLeft - left) / units };
};

export const getGlyphMetrics = (fontFamily: string, mode: SideBearingMode = 'native', fonts?: ReadonlyMap<string, FontEntry>, features?: FontFeatures): GlyphResolver | null => {
  if (mode !== 'title' && mode !== 'optical') return null;
  const measurements = getGlyphMeasurements(fontFamily, fonts, features);
  if (!measurements) return null;
  let resolvers = jpResolvers.get(measurements);
  if (!resolvers) {
    resolvers = {};
    jpResolvers.set(measurements, resolvers);
  }
  return resolvers[mode] ??= createJpSpacing(mode, measurements, char => getBaseMetric(char, measurements));
};
