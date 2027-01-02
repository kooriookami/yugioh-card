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

const monster = bodyLine(1619.125, pt(5.3));
const spellTrap = bodyLine(1579.5, pt(5.4));
const labelSize = pt(9.5);
const bracketHeight = pt(10);

export default inheritProp<YugiohStyle>({
  fontFamily: 'ygo-jp',
  punctuationTrim: true,
  name: { ...linePosition(198.5, pt(13), pt(2.4), 83.4), sideBearingMode: 'title' },
  spellTrapLabel: {
    // 括号只在纵向放大，墨迹中心对齐图标。中心在基线上方 0.359 em。
    top: 297.4 - baseline(bracketHeight) + 0.359 * bracketHeight,
    fontSize: labelSize,
    scaleY: bracketHeight / labelSize,
    right: 146,
    icon: {
      left: 1156,
      top: 261,
    },
    rtFontSize: pt(2.4),
  },
  pendulumEffect: {
    sideBearingMode: 'optical',
    left: 218,
    width: 952,
    ...bodyLine(1322.5, pt(5.2), pt(1.488), 29.925),
  },
  monsterTypeLine: {
    top: 1530,
    pendulumTop: 1528.75,
    ...textLinePt(5.5, 6.5),
    rtFontSize: pt(1.8),
    rtOffsetY: -6.5,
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
