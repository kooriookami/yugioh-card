import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type YugiohStyle } from '../../card/style-types.ts';

export default inheritProp<YugiohStyle>({
  fontFamily: 'custom1',
  name: {
    top: 92,
    fontSize: pt(12.96),
  },
  spellTrapLabel: {
    top: 250,
    fontSize: pt(9.12),
    right: 149,
    icon: {
      marginTop: 12,
      marginLeft: 10,
    },
  },
  pendulumEffect: {
    top: 1285,
    ...textLinePt(4.56, 5.244),
    rtFontSize: pt(1.44),
    rtOffsetY: -4,
  },
  monsterTypeLine: {
    top: 1529,
    ...textLinePt(5.52, 6.348),
    rtFontSize: pt(1.56),
    rtOffsetY: -4,
  },
  cardText: {
    top: 1581,
    topWithoutTypeLine: 1535,
    ...textLinePt(4.56, 5.244),
    rtFontSize: pt(1.44),
    rtOffsetY: -3,
  },
});
