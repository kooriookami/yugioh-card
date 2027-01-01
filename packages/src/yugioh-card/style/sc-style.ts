import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type YugiohStyle } from '../../card/style-types.ts';

export default inheritProp<YugiohStyle>({
  fontFamily: 'ygo-sc',
  name: {
    top: 97,
    fontSize: pt(12.96),
  },
  spellTrapLabel: {
    top: 254,
    fontSize: pt(9.12),
    right: 134,
    letterSpacing: 2,
    icon: {
      marginTop: 8,
      marginLeft: 10,
    },
  },
  pendulumEffect: {
    top: 1282,
    ...textLinePt(4.32, 5.184),
    letterSpacing: 2,
  },
  monsterTypeLine: {
    top: 1530,
    ...textLinePt(5.28, 6.336),
    letterSpacing: 2,
  },
  cardText: {
    top: 1581,
    topWithoutTypeLine: 1528,
    ...textLinePt(4.32, 5.184),
    letterSpacing: 2,
  },
});
