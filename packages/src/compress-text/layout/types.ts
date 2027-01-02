import type { IGroup, IFill, IFontWeight, IGroupInputData, IStroke, ITextInputData, IText } from '@leafer-ui/interface';
import type { BodyRun } from '../body-run.ts';
import type { SideBearingMode } from '../glyph-metrics.ts';
import type { PunctuationSpacing, PunctuationTrim } from './line-punctuation.ts';
import type { JpParagraphOptions } from './jp-paragraph.ts';
import type { FontFeatures } from '../../utils/font-features.ts';

export interface TextSettings {
  text: string | number;
  fontFamily: string;
  fontFeatures?: FontFeatures;
  fontSize: number;
  fontWeight: IFontWeight;
  lineHeight: number;
  letterSpacing: number;
  wordSpacing: number;
  compressSegments: number[];
  textAlign: 'left' | 'center' | 'right' | 'justify';
  textJustifyLast: boolean;
  color: IFill & IStroke;
  strokeWidth: number;
  rtFontFamily: string;
  rtFontFeatures?: FontFeatures;
  rtFontSize: number;
  rtFontWeight: IFontWeight;
  rtLineHeight: number;
  rtLetterSpacing: number;
  rtOffsetY: number;
  rtColor: IFill;
  rtStrokeWidth: number;
  rtScaleXOverride: number | null;
  fontSizeScale: number;
  autoSmallSize: boolean;
  smallFontSize: number;
  smallLineHeight?: number;
  /** 现代简中效果栏使用中文标点进宽和段内断行。 */
  scParagraph?: boolean;
  /** 英文正文共用自动横向倍率。素材框型可将独立的首段留给素材。 */
  enParagraph?: 'effect' | 'material';
  width: number;
  height: number;
  /** 启用末行基线约束，单位为局部 px。未设置时仍以完整行框判断。 */
  bottomClearance?: number;
  x: number;
  y: number;
  zIndex: number;
}

export type CompressTextOptions = IGroupInputData & Partial<TextSettings> & {
  sideBearingMode?: SideBearingMode;
  /** ink 和 label 均以首字原点到末笔约束整行。固定标签保留独立字距。 */
  jpTitle?: boolean | 'ink' | 'label';
  jpParagraph?: JpParagraphOptions;
  punctuationTrim?: PunctuationTrim;
};
export type TextPaint = Omit<ITextInputData, 'stroke'> & { stroke?: IStroke | null };
export type TextLeafStyle = TextPaint & { text: string; fontSize: number; lineHeight: number; letterSpacing: number; fontFeatures?: FontFeatures };

export interface ParsedRuby {
  text: string;
  bold: boolean;
  atomic?: boolean;
}

export interface RubyLayout extends ParsedRuby {
  rubyNode: IText | IGroup;
  bodyRun: BodyRun | null;
  /** 与前一项在同一行时，两字框之间的额外间距。 */
  pairGapEm?: number;
  /** 仅在确定换行后写入，已包含横向缩放。 */
  gapBefore?: number;
  originalWidth: number;
  normalWidth: number;
  width: number;
  line: number;
  paddingLeft?: number;
  paddingRight?: number;
  punctuationSpacing?: PunctuationSpacing;
}

export interface Annotation {
  text: string;
  rtNode?: IText | IGroup;
  width?: number;
  /** 通用注音试排的最小占宽。0 表示母字排定后再适配读音。 */
  minWidth?: number;
  /** 独立字母已计入同行字距，注音避让时优先保持居中。 */
  spacedLetter?: boolean;
  stretchGaps?: number;
  /** 注音扩字距时，可见字缝数与用于计算字距的字素间隙数之比。 */
  stretchGapRatio?: number;
}

export interface TextItem<Ruby extends ParsedRuby = RubyLayout> {
  ruby: Ruby;
  rt: Annotation;
}

export interface JpReading extends TextItem {
  /** 前一项母字也带读音。用于区分连续标注的缩写与隔字的两组读音。 */
  adjacent: boolean;
  /** 紧接的母字，供句点结尾的缩写识别后续编号。 */
  following?: string;
  center: number;
  width: number;
  /** 普通效果正文分配行内字距前的母字组宽，已计入横向倍率。卡名和素材条件不传。 */
  bodyWidthBeforeJustify?: number;
}

export type BreakUnit = TextItem[];
export type HardBreakSegment = BreakUnit[];
