import type { IFontWeight } from '@leafer-ui/interface';
import type { SideBearingMode } from '../compress-text/glyph-metrics.ts';
import type { FontFeatures } from '../utils/font-features.ts';

// 样式中的字号和基线间距最多保留四位小数。先转为整数再相除，避免等值换算改变行高倍率。
const pointScale = 10_000;
const scaledPoints = (value: number) => Math.round(value * pointScale);
const scaledPointsPerPixel = pointScale * 72 / 600;

/** 印刷 pt 转为 600 ppi 的卡面设计坐标，独立于导出倍率和屏幕像素比。 */
export const pt = (value: number) => scaledPoints(value) / scaledPointsPerPixel;

/** 字号和相邻基线的距离都用 pt 声明，排版器接收 px 字号和无单位行高倍率。 */
export const textLinePt = (size: number, pitch: number) => ({
  fontSize: pt(size),
  lineHeight: scaledPoints(pitch) / scaledPoints(size),
});

interface FontStyle {
  fontFamily?: string;
  fontFeatures?: FontFeatures;
  rtFontFeatures?: FontFeatures;
}

/** 每次切换样式都显式传递两个开关，未设置的区域恢复字体默认值。 */
export const fontStyle = ({ fontFamily, fontFeatures, rtFontFeatures }: FontStyle) => ({
  fontFamily, fontFeatures, rtFontFeatures,
});

interface TextStyle extends FontStyle {
  fontSize: number;
  fontWeight?: IFontWeight;
  lineHeight?: number;
  letterSpacing?: number;
  wordSpacing?: number;
  sideBearingMode?: SideBearingMode;
  punctuationTrim?: boolean;
  rtFontSize?: number;
  rtOffsetY?: number;
}

type PositionedTextStyle = TextStyle & { top: number };

interface SpellTrapLabelStyle extends PositionedTextStyle {
  scaleY?: number;
  rtScaleXOverride?: number;
  icon: { left?: number; top?: number; marginTop?: number; marginRight?: number; marginLeft?: number };
}

interface CardStyle extends FontStyle {
  fontFamily: string;
  sideBearingMode?: SideBearingMode;
  punctuationTrim?: boolean;
  name: PositionedTextStyle;
  spellTrapLabel: SpellTrapLabelStyle;
  monsterTypeLine: PositionedTextStyle;
  cardText: TextStyle;
}

export interface Series2Style extends CardStyle {
  spellTrapLabel: SpellTrapLabelStyle & { right: number };
  monsterTypeLine: CardStyle['monsterTypeLine'] & { minHeight: number; lineHeight: number };
}

export interface OcgTextArea {
  top: number;
  left?: number;
  width?: number;
}

export interface YugiohStyle extends CardStyle {
  name: CardStyle['name'] & OcgTextArea;
  spellTrapLabel: SpellTrapLabelStyle & {
    right: number;
    leftWidth?: Record<'spell' | 'trap', number>;
  };
  monsterTypeLine: CardStyle['monsterTypeLine'] & OcgTextArea & {
    lineHeight: number;
    pendulumTop?: number;
    small?: { fontSize: number; lineHeight: number };
  };
  cardText: CardStyle['cardText'] & OcgTextArea & {
    topWithoutTypeLine: number;
    pendulumTop?: number;
    smallFontSize?: number;
    smallLineHeight?: number;
    spellTrapTop?: number;
    spellTrapLineHeight?: number;
    spellTrapRtOffsetY?: number;
  };
  pendulumEffect: TextStyle & OcgTextArea;
}

export interface RushDuelStyle extends CardStyle {
  cardText: CardStyle['cardText'] & { top: number };
}
