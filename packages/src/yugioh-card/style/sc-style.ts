import { inheritProp } from '../../utils/index.ts';
import type { YugiohStyle } from '../../card/style-types.ts';

export default inheritProp<YugiohStyle>({
  fontFamily: 'ygo-sc',
  name: {
    top: 97,
    fontSize: 108,
  },
  spellTrapLabel: {
    top: 254,
    fontSize: 76,
    right: 134,
    letterSpacing: 2,
    icon: {
      marginTop: 8,
      marginLeft: 10,
    },
  },
  pendulumEffect: {
    top: 1282,
    fontSize: 36,
    letterSpacing: 2,
    lineHeight: 1.2,
  },
  monsterTypeLine: {
    top: 1528,
    fontSize: 44,
    letterSpacing: 2,
    lineHeight: 1.2,
  },
  cardText: {
    top: 1581,
    topWithoutTypeLine: 1528,
    fontSize: 36,
    letterSpacing: 2,
    lineHeight: 1.2,
  },
});
