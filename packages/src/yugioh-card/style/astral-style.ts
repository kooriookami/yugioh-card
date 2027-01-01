import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type YugiohStyle } from '../../card/style-types.ts';

export default inheritProp<YugiohStyle>({
  fontFamily: 'ygo-astral',
  name: {
    top: 107,
    fontSize: pt(12.36),
  },
  spellTrapLabel: {
    top: 258,
    fontSize: pt(9.12),
    right: 144,
    icon: {
      marginTop: 4,
    },
  },
  pendulumEffect: {
    top: 1284,
    ...textLinePt(5.04, 5.2416),
  },
  monsterTypeLine: {
    top: 1533,
    ...textLinePt(5.28, 5.4912),
  },
  cardText: {
    top: 1579,
    topWithoutTypeLine: 1533,
    ...textLinePt(5.04, 5.2416),
  },
});
