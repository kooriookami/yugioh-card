import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type RushDuelStyle } from '../../card/style-types.ts';

export default inheritProp<RushDuelStyle>({
  fontFamily: 'rd-sc',
  name: {
    fontFamily: 'rd-sc-name',
    top: 71,
    fontSize: pt(11.04),
  },
  spellTrapLabel: {
    top: 1476,
    fontSize: pt(5.52),
    fontWeight: 'bold',
    letterSpacing: 2,
    icon: {
      marginTop: -5,
      marginLeft: 5,
    },
  },
  monsterTypeLine: {
    top: 1476,
    fontSize: pt(5.52),
    fontWeight: 'bold',
    letterSpacing: 2,
  },
  cardText: {
    top: 1561,
    ...textLinePt(4.68, 6.5052),
  },
});
