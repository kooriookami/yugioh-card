import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type YugiohStyle } from '../../card/style-types.ts';

export default inheritProp<YugiohStyle>({
  fontFamily: 'custom2',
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
    top: 1286,
    ...textLinePt(4.32, 5.184),
    rtFontSize: pt(1.44),
    rtOffsetY: -4,
  },
  monsterTypeLine: {
    top: 1529,
    ...textLinePt(5.28, 6.336),
    rtFontSize: pt(1.56),
    rtOffsetY: -4,
  },
  cardText: {
    top: 1584,
    topWithoutTypeLine: 1535,
    ...textLinePt(4.32, 5.184),
    rtFontSize: pt(1.44),
    rtOffsetY: -4,
  },
});
