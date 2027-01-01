import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type YugiohStyle } from '../../card/style-types.ts';

const body = textLinePt(5, 5.1);
const smallBody = textLinePt(4.2, 4.4);

export default inheritProp<YugiohStyle>({
  fontFamily: 'ygo-en',
  name: {
    fontFamily: 'ygo-en-name',
    left: 105,
    width: 1035,
    top: 53,
    fontSize: pt(19.2),
  },
  spellTrapLabel: {
    fontFamily: 'ygo-en-race',
    top: 254.5,
    fontSize: pt(8.7),
    right: 136,
    icon: {
      left: 1151,
      top: 263,
      marginLeft: 6,
    },
  },
  pendulumEffect: {
    left: 223,
    width: 946,
    top: 1279,
    wordSpacing: 0.5,
    ...body,
  },
  monsterTypeLine: {
    fontFamily: 'ygo-en-race',
    left: 105,
    top: 1528.5,
    pendulumTop: 1527,
    ...textLinePt(6.6, 6.6),
    small: textLinePt(6.3, 6.6),
  },
  cardText: {
    left: 112.5,
    width: 1170,
    top: 1584.5,
    pendulumTop: 1583.25,
    topWithoutTypeLine: 1527,
    spellTrapTop: 1531.5,
    ...body,
    smallFontSize: smallBody.fontSize,
    smallLineHeight: smallBody.lineHeight,
  },
});
