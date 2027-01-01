import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type RushDuelStyle } from '../../card/style-types.ts';

export default inheritProp<RushDuelStyle>({
  fontFamily: 'rd-jp',
  punctuationTrim: true,
  name: {
    fontFamily: 'rd-jp-name',
    top: 76,
    fontSize: pt(11.04),
    rtFontSize: pt(2.4),
    rtOffsetY: -15,
  },
  spellTrapLabel: {
    fontFamily: 'rd-jp-effect',
    top: 1478,
    fontSize: pt(5.52),
    letterSpacing: 2,
    icon: {
      marginTop: -4,
      marginLeft: 5,
    },
    rtFontSize: pt(1.68),
    rtOffsetY: -13,
  },
  monsterTypeLine: {
    fontFamily: 'rd-jp-effect',
    top: 1478,
    fontSize: pt(5.52),
    letterSpacing: 2,
    rtFontSize: pt(1.68),
    rtOffsetY: -13,
  },
  cardText: {
    top: 1560,
    ...textLinePt(4.68, 6.552),
    rtFontSize: pt(1.56),
    rtOffsetY: -6,
  },
});
