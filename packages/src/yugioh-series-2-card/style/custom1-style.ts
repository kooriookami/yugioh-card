import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type Series2Style } from '../../card/style-types.ts';

export default inheritProp<Series2Style>({
  fontFamily: 'custom1',
  name: {
    top: 128,
    fontSize: pt(13.68),
  },
  spellTrapLabel: {
    top: 308,
    fontSize: pt(9.12),
    right: 167,
    icon: {
      marginTop: 6,
      marginLeft: 10,
    },
  },
  monsterTypeLine: {
    top: 1687,
    ...textLinePt(6, 7.2),
    rtFontSize: pt(1.68),
    rtOffsetY: -5,
    minHeight: 10,
  },
  cardText: {
    ...textLinePt(5.28, 6.072),
    rtFontSize: pt(1.56),
    rtOffsetY: -4,
  },
});
