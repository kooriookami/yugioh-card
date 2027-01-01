import { inheritProp } from '../../utils/index.ts';
import { pt, textLinePt, type YugiohStyle } from '../../card/style-types.ts';
import { baseline } from '../../compress-text/layout/baseline.ts';

// 在卡面坐标中按首行基线定位，注音抬高量取两条基线的距离。
function linePosition(firstBaseline: number, fontSize: number, rtFontSize: number, rise: number, pitch?: number) {
  const offset = baseline(fontSize, pitch);
  return {
    top: firstBaseline - offset,
    fontSize,
    rtFontSize,
    rtOffsetY: offset - rise - baseline(rtFontSize),
  };
}

function bodyLine(firstBaseline: number, pitch: number, rtFontSize = pt(1.59), rise = 29.125) {
  const fontSize = pt(4.5);
  return { ...linePosition(firstBaseline, fontSize, rtFontSize, rise, pitch), lineHeight: pitch / fontSize };
}

const monster = bodyLine(1619.125, pt(5.295));
const spellTrap = bodyLine(1579.5, pt(5.4));

export default inheritProp<YugiohStyle>({
  fontFamily: 'ygo-jp',
  sideBearingMode: 'title',
  punctuationTrim: true,
  name: linePosition(198.5, pt(13), pt(2.4), 83.4),
  spellTrapLabel: {
    top: 252,
    fontSize: pt(9.6),
    right: 146,
    // 左括号和文字共用一个单行框，图标不占用框内宽度。
    leftWidth: { spell: 366, trap: 288 },
    icon: {
      left: 1156,
      top: 261,
      marginLeft: 6,
    },
    rtFontSize: pt(2.76),
    rtOffsetY: -9,
  },
  pendulumEffect: {
    sideBearingMode: 'optical',
    left: 218,
    width: 952,
    ...bodyLine(1322.5, pt(5.2), pt(1.488), 29.925),
  },
  monsterTypeLine: {
    top: 1530,
    ...textLinePt(5.52, 6.4584),
    sideBearingMode: 'native',
    rtFontSize: pt(1.8),
    rtOffsetY: -7,
  },
  cardText: {
    sideBearingMode: 'optical',
    left: 109,
    width: 1174,
    ...monster,
    pendulumTop: monster.top - 1.25,
    topWithoutTypeLine: 1545,
    spellTrapTop: spellTrap.top,
    spellTrapLineHeight: spellTrap.lineHeight,
    spellTrapRtOffsetY: spellTrap.rtOffsetY,
  },
});
