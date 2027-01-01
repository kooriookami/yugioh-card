import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type YugiohStyle } from '../../card/style-types.ts';

export default inheritProp<YugiohStyle>({
  fontFamily: 'ygo-tc',
  name: {
    top: 91,
    fontSize: pt(12.96),
  },
  spellTrapLabel: {
    top: 250,
    fontSize: pt(9.12),
    right: 138,
    icon: {
      marginTop: 12,
      marginLeft: 10,
    },
  },
  pendulumEffect: {
    top: 1280,
    ...textLinePt(4.32, 5.184),
  },
  monsterTypeLine: {
    top: 1525,
    ...textLinePt(5.28, 6.336),
  },
  cardText: {
    top: 1578,
    topWithoutTypeLine: 1535,
    ...textLinePt(4.32, 5.184),
  },
});
