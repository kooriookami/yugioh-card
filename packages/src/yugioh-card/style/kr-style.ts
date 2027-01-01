import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type YugiohStyle } from '../../card/style-types.ts';

export default inheritProp<YugiohStyle>({
  fontFamily: 'ygo-kr',
  name: {
    fontFamily: 'ygo-kr-name',
    top: 90,
    fontSize: pt(12.72),
    letterSpacing: 4,
    wordSpacing: -20,
    rtFontSize: pt(2.16),
    rtOffsetY: 6,
  },
  spellTrapLabel: {
    fontFamily: 'ygo-kr-race',
    top: 253,
    fontSize: pt(10.56),
    wordSpacing: 5,
    scaleY: 0.75,
    right: 142,
    icon: {
      marginTop: 6,
      marginLeft: 12,
      marginRight: 12,
    },
  },
  pendulumEffect: {
    top: 1282,
    ...textLinePt(4.32, 5.1408),
    wordSpacing: 5,
  },
  monsterTypeLine: {
    fontFamily: 'ygo-kr-race',
    top: 1526,
    ...textLinePt(5.76, 6.8544),
    wordSpacing: 12,
  },
  cardText: {
    top: 1583,
    topWithoutTypeLine: 1534,
    ...textLinePt(4.32, 5.1408),
    wordSpacing: 5,
  },
});
