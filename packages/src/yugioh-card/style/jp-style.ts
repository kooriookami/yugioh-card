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
    top: 253,
    fontSize: 80,
    right: 149,
    icon: {
      marginTop: 10,
    },
    rtFontSize: 20,
    rtOffsetY: -8,
    rtScaleXOverride: 1.2,
  },
  pendulumEffect: {
    sideBearingMode: 'optical',
    top: 1287,
    fontSize: 38,
    lineHeight: 1.14,
    rtFontSize: 12,
    rtOffsetY: -5,
  },
  monsterTypeLine: {
    top: 1528,
    fontSize: 46,
    sideBearingMode: 'native',
    lineHeight: 1.17,
    rtFontSize: 14,
    rtOffsetY: -6,
  },
  cardText: {
    sideBearingMode: 'optical',
    top: 1583,
    topWithoutTypeLine: 1545,
    spellTrapTop: 1544,
    fontSize: 38,
    lineHeight: 1.16,
    spellTrapLineHeight: 1.18,
    rtFontSize: 13,
    rtOffsetY: -6,
  },
});
