import { inheritProp } from '../../utils/index.ts';
import type { YugiohStyle } from '../../card/style-types.ts';

export default inheritProp<YugiohStyle>({
  fontFamily: 'ygo-jp',
  sideBearingMode: 'title',
  punctuationTrim: true,
  name: {
    top: 98,
    fontSize: 108,
    rtFontSize: 20,
    rtOffsetY: -2,
  },
  spellTrapLabel: {
    top: 252,
    fontSize: 80,
    right: 146,
    // 左括号和文字共用一个单行框，图标不占用框内宽度。
    leftWidth: { spell: 366, trap: 288 },
    icon: {
      left: 1156,
      top: 261,
      marginLeft: 6,
    },
    rtFontSize: 23,
    rtOffsetY: -9,
  },
  pendulumEffect: {
    sideBearingMode: 'optical',
    top: 1288,
    fontSize: 38,
    lineHeight: 1.14,
    rtFontSize: 12,
    rtOffsetY: -6,
  },
  monsterTypeLine: {
    top: 1530,
    fontSize: 46,
    sideBearingMode: 'native',
    lineHeight: 1.17,
    rtFontSize: 15,
    rtOffsetY: -7,
  },
  cardText: {
    sideBearingMode: 'optical',
    top: 1584,
    topWithoutTypeLine: 1545,
    spellTrapTop: 1544,
    fontSize: 38,
    lineHeight: 1.16,
    spellTrapLineHeight: 1.18,
    rtFontSize: 13,
    rtOffsetY: -6,
  },
});
