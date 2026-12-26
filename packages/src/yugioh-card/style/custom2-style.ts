import { inheritProp } from '../../utils/index.ts';
import type { YugiohStyle } from '../../card/style-types.ts';

export default inheritProp<YugiohStyle>({
  fontFamily: 'custom2',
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
    top: 1286,
    fontSize: 36,
    lineHeight: 1.2,
    rtFontSize: 12,
    rtOffsetY: -4,
  },
  monsterTypeLine: {
    top: 1529,
    fontSize: 44,
    lineHeight: 1.2,
    rtFontSize: 13,
    rtOffsetY: -4,
  },
  cardText: {
    top: 1584,
    topWithoutTypeLine: 1535,
    fontSize: 36,
    lineHeight: 1.2,
    rtFontSize: 12,
    rtOffsetY: -4,
  },
});
