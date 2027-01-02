import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type YugiohStyle } from '../../card/style-types.ts';
import { baseline } from '../../compress-text/layout/baseline.ts';

const body = textLinePt(4.5, 5.3);
const firstBaseline = baseline(body.fontSize, body.fontSize * body.lineHeight);

export default inheritProp<YugiohStyle>({
  fontFamily: 'ygo-sc',
  name: {
    left: 115,
    width: 1025,
    top: 95,
    fontSize: pt(13),
  },
  spellTrapLabel: {
    top: 251,
    fontSize: pt(9.5),
    right: 130,
    icon: {
      left: 1155,
      top: 261,
      marginLeft: 10,
    },
  },
  pendulumEffect: {
    left: 229,
    width: 940,
    top: 1316 - firstBaseline,
    ...body,
    letterSpacing: -0.01 * body.fontSize,
  },
  monsterTypeLine: {
    left: 110.25,
    top: 1528.5,
    pendulumTop: 1527.25,
    ...textLinePt(5.5, 6.3),
    letterSpacing: 0.9,
  },
  cardText: {
    left: 110.5,
    width: 1172,
    top: 1612.75 - firstBaseline,
    pendulumTop: 1611.5 - firstBaseline,
    spellTrapTop: 1562.5 - firstBaseline,
    topWithoutTypeLine: 1528,
    ...body,
  },
});
