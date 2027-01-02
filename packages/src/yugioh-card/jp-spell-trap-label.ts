import type { IGroup } from '@leafer-ui/interface';
import { pt } from '../card/style-types.ts';
import { createGlyphGroup } from '../compress-text/body-run.ts';
import { baseline, defaultLineHeightRatio } from '../compress-text/layout/baseline.ts';
import jpStyle from './style/jp-style.ts';

// 从右括号原点向左量，两个短语共用「カード」的三个字位。
export function setJpSpellTrapLabel(label: IGroup, kind: 'spell' | 'trap', right: number, icon: boolean) {
  const { fontFamily, fontSize, scaleY, top, rtFontSize } = jpStyle.spellTrapLabel;
  const trap = kind === 'trap';
  const x = right - (icon ? (trap ? 1 : 0.95) * fontSize : 0);
  const previous = label.children[1];
  if (previous?.name === kind) {
    previous.x = x;
    return;
  }
  previous?.destroy();
  const prefix = trap ? [4.44, 3.4] : [5.39, 4.37, 3.37];
  const origins = [...prefix, 2.46, 1.61, 0.88].map(distance => -distance * fontSize);
  const y = 326.125 - baseline(fontSize);
  const body = createGlyphGroup({
    text: trap ? '【罠カード' : '【魔法カード', fontFamily, fontSize, fill: 'black',
    y, lineHeight: defaultLineHeightRatio * fontSize, letterSpacing: 0,
  }, origins);
  body.set({ x, name: kind });
  body.children[0].set({ y: top, scaleY });
  body.children.at(-2)!.y = y - 0.02 * fontSize;

  // 读音宽 2.8 pt、高 2.4 pt。以对应母字的字身为锚点，图标切换时整组平移。
  const em = rtFontSize!;
  const reading = (text: string, index: number, center: number, pitch = 1) => {
    const offsets = Array.from(text, (_, i) => ((i - (text.length - 1) / 2) * pitch - 0.5) * em);
    const group = createGlyphGroup({
      text, fontFamily: 'ygo-tip', fontSize: em, fontWeight: 'bold', fill: 'black',
      lineHeight: defaultLineHeightRatio * em, letterSpacing: 0,
    }, offsets);
    group.set({ x: origins[index] + center * fontSize, y: 264.5 - baseline(em), scaleX: pt(2.8) / em });
    body.add(group);
  };
  if (trap) reading('トラップ', 1, 0.5, 0.94);
  else {
    reading('ま', 1, 0.52);
    reading('ほう', 2, 0.54, 1.2);
  }
  label.add(body);
}
