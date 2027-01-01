import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type Series2Style } from '../../card/style-types.ts';

export default inheritProp<Series2Style>({
  fontFamily: 'ygo-jp',
  fontFeatures: { OLDS: true },
  punctuationTrim: true,
  name: {
    top: 136,
    fontSize: pt(13.68),
    rtFontSize: pt(3.12),
    rtOffsetY: -8,
  },
  spellTrapLabel: {
    top: 312,
    fontSize: pt(9.6),
    right: 167,
    icon: {
      marginTop: 2,
    },
    rtFontSize: pt(2.4),
    rtOffsetY: -11,
    rtScaleXOverride: 1.2,
  },
  monsterTypeLine: {
    top: 1688,
    ...textLinePt(6, 7.2),
    minHeight: 10,
    rtFontSize: pt(1.92),
    rtOffsetY: -7,
  },
  cardText: {
    ...textLinePt(5.28, 6.336),
    rtFontSize: pt(1.68),
    rtOffsetY: -6,
  },
});
