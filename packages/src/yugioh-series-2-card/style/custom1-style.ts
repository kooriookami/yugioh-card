import { inheritProp } from '../../utils/index.ts';
import type { Series2Style } from '../../card/style-types.ts';

export default inheritProp<Series2Style>({
  fontFamily: 'custom1',
  name: {
    top: 128,
    fontSize: 114,
  },
  spellTrapLabel: {
    top: 308,
    fontSize: 76,
    right: 167,
    icon: {
      marginTop: 6,
      marginLeft: 10,
    },
  },
  monsterTypeLine: {
    top: 1687,
    fontSize: 50,
    lineHeight: 1.2,
    rtFontSize: 14,
    rtOffsetY: -5,
    minHeight: 10,
  },
  cardText: {
    fontSize: 44,
    lineHeight: 1.15,
    rtFontSize: 13,
    rtOffsetY: -4,
  },
});
