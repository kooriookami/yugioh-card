import type { IGroup, IText, ITextInputData } from '@leafer-ui/interface';
import { Group } from '#leafer';
import { createTextLeaf } from './feature-text.ts';
import { textGraphemes } from './breaking/text-graphemes.ts';
import type { GlyphMetric, GlyphResolver } from './glyph-metrics.ts';
import type { TextLeafStyle, TextPaint } from './layout/types.ts';

/** 仅用于已确认可按单个字符绘制的固定术语及假名注音。 */
export function createGlyphGroup(style: TextLeafStyle, origins: number[]): IGroup {
  const group = new Group();
  for (const [i, x] of origins.entries()) {
    group.add(createTextLeaf({ ...style, text: style.text[i], x }));
  }
  return group;
}

export interface BodyRun {
  node: IGroup;
  segments: readonly BodySegment[];
  width: number;
  first?: string;
  last?: string;
  resize(fontSize: number, lineHeight: number): number;
  paint(data: TextPaint): void;
}

interface BodySegment {
  text: string;
  metric: GlyphMetric | null;
  /** 原生文字在当前字号下的测量宽度，单位 px。 */
  nativeWidth?: number;
  gap?: number;
  node?: IText;
}

/** 数字串保留整组原生塑形，只让首尾数字参与相邻日文的字偶距计算。 */
export function nativeEdge(text: string, side: 'first' | 'last') {
  const edge = side === 'first' ? text[0] : text.at(-1);
  return edge && /\d/u.test(edge) ? edge : undefined;
}

/** 逻辑占宽独立于 Group 包围盒；未调整的连续文字保留原生塑形。 */
export const createBodyRun = (style: TextLeafStyle, metrics: GlyphResolver | null | undefined): BodyRun | null => {
  if (!metrics || style.text === '\n') return null;
  const segments: BodySegment[] = [];
  let native = '';
  const flush = () => {
    if (native) segments.push({ text: native, metric: null });
    native = '';
  };
  for (const character of textGraphemes(style.text)) {
    const metric = metrics(character);
    if (metric) {
      flush();
      segments.push({ text: character, metric });
    } else native += character;
  }
  flush();
  if (!segments.some(segment => segment.metric)) return null;
  const node = new Group();
  let first: string | undefined;
  let last: string | undefined;
  for (const [index, segment] of segments.entries()) {
    const edge = segment.metric ? segment.text : nativeEdge(segment.text, 'first');
    if (!index) first = edge;
    if (last && edge) segment.gap = metrics.pair?.(last, edge);
    last = segment.metric ? segment.text : nativeEdge(segment.text, 'last');
    segment.node = createTextLeaf({ ...style, text: segment.text, letterSpacing: segment.metric ? 0 : style.letterSpacing });
    node.add(segment.node);
  }
  const run: BodyRun = {
    node,
    segments,
    width: 0,
    first,
    last,
    resize(fontSize, lineHeight) {
      let x = 0;
      const spacing = style.letterSpacing * fontSize / style.fontSize;
      for (const segment of segments) {
        const { node, metric } = segment;
        const text = node!;
        text.set({ fontSize, lineHeight, letterSpacing: metric ? 0 : spacing });
        if (segment.gap) x += segment.gap * fontSize;
        text.x = x + (metric ? metric.offset * fontSize : 0);
        if (metric?.offsetY) text.y = metric.offsetY * fontSize;
        if (metric) x += metric.width * fontSize + spacing;
        else {
          segment.nativeWidth = text.getBounds('content', 'inner').width;
          x += segment.nativeWidth;
        }
      }
      this.width = x;
      return x;
    },
    paint(data) {
      for (const segment of segments) segment.node!.set(data as ITextInputData);
    },
  };
  run.resize(style.fontSize, style.lineHeight);
  return run;
};
