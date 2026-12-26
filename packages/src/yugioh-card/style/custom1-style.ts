import { inheritProp } from '../../utils/index.ts';
import type { YugiohStyle } from '../../card/style-types.ts';

export default inheritProp<YugiohStyle>({
  fontFamily: 'custom1',
  name: {
    top: 92,
    fontSize: 108,
  },
  spellTrapLabel: {
    top: 250,
    fontSize: 76,
    right: 149,
    icon: {
      marginTop: 12,
      marginLeft: 10,
    },
  },
  pendulumEffect: {
    top: 1285,
    fontSize: 38,
    lineHeight: 1.15,
    rtFontSize: 12,
    rtOffsetY: -4,
  },
  monsterTypeLine: {
    top: 1529,
    fontSize: 46,
    lineHeight: 1.15,
    rtFontSize: 13,
    rtOffsetY: -4,
  },
  cardText: {
    top: 1581,
    topWithoutTypeLine: 1535,
    fontSize: 38,
    lineHeight: 1.15,
    rtFontSize: 12,
    rtOffsetY: -3,
  },
});
