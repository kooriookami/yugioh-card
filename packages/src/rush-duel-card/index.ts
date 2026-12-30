import type { IGroup, IImage, ILeafer, IRect } from '@leafer-ui/interface';
import { Group, Image, Rect, Text } from 'leafer-unified';
import { artworkBoxes, setArtwork } from '../card/frame-layout.ts';
import { nameDefaults, setCardName, type NameFinishData } from '../card/name-finish.ts';
import { setRarity } from '../card/rarity.ts';
import type { rushRarities } from '../card/rarity-light.ts';
import { Card, type CardOptions } from '../card/index.ts';
import { leaferVisibility } from '../utils/index.ts';
import type { RushDuelStyle } from '../card/style-types.ts';
import { CompressText } from '../compress-text/index.ts';
import scStyle from './style/sc-style.ts';
import jpStyle from './style/jp-style.ts';

export interface RushDuelCardData extends NameFinishData {
  language: 'sc' | 'jp';
  name: string;
  nameColor: string;
  cardLayout: 'monster' | 'spell' | 'trap';
  attribute: 'dark' | 'light' | 'earth' | 'water' | 'fire' | 'wind' | 'divine' | '';
  spellTrapIcon: '' | 'equip' | 'field' | 'quick-play' | 'ritual' | 'continuous' | 'counter';
  artwork: string;
  monsterFrame: 'normal' | 'effect' | 'ritual' | 'fusion';
  level: number;
  monsterTypeLine: string;
  maximumAtk: number;
  atk: number;
  def: number;
  cardText: string;
  compressCardTextSegments: number[];
  cardTextAlign: 'left' | 'center' | 'right' | 'justify';
  bodyTextFontSizeScale: number;
  bodyTextStrokeWidth: number;
  cardNumber: string;
  password: string;
  copyrightLanguage: '' | 'jp';
  showLegendMark: boolean;
  cornerMark: '' | 'laser1' | 'laser2' | 'laser3' | 'laser4';
  rarity: '' | typeof rushRarities[number];
  roundCorners: boolean;
  renderScale: number;
}

export class RushDuelCard extends Card<RushDuelCardData> {
  declare leafer: ILeafer;
  cardFrameNode: IImage | null = null;
  nameNode: CompressText | null = null;
  attributeNode: IImage | null = null;
  levelNode: IGroup | null = null;
  spellTrapLabelNode: IGroup | null = null;
  artworkNode: IRect | null = null;
  artworkPaperNode: IRect | null = null;
  cardNumberNode: CompressText | null = null;
  monsterTypeLineNode: CompressText | null = null;
  cardTextNode: CompressText | null = null;
  maximumAtkNode: IGroup | null = null;
  battleStatsNode: IGroup | null = null;
  legendMarkNode: IImage | null = null;
  copyrightMarkNode: IImage | null = null;
  cornerMarkNode: IImage | null = null;
  cardWidth = 1394;
  cardHeight = 2031;

  data: RushDuelCardData = {
    language: 'sc',
    name: '',
    nameColor: '',
    ...nameDefaults,
    cardLayout: 'monster',
    attribute: 'dark',
    spellTrapIcon: '',
    artwork: '',
    monsterFrame: 'normal',
    level: 0,
    monsterTypeLine: '',
    maximumAtk: 0,
    atk: 0,
    def: 0,
    cardText: '',
    compressCardTextSegments: [],
    cardTextAlign: 'justify',
    bodyTextFontSizeScale: 1,
    bodyTextStrokeWidth: 0,
    cardNumber: '',
    password: '',
    copyrightLanguage: '',
    showLegendMark: false,
    cornerMark: '',
    rarity: '',
    roundCorners: true,
    renderScale: 1,
  };

  constructor(data: CardOptions<RushDuelCardData> = {}) {
    super(data);

    this.initLeafer();
    this.setData(data.data);
  }

  get tag() {
    return 'RushDuelCard';
  }

  draw() {
    this.drawArtwork();
    this.drawCardFrame();
    const name = this.drawName();
    this.drawAttribute();
    this.drawLevel();
    this.drawSpellTrapLabel();
    this.drawCardNumber();
    this.drawMonsterTypeLine();
    this.drawCardText();
    this.drawMaximumAtk();
    this.drawBattleStats();
    this.drawLegendMark();
    this.drawCopyrightMark();
    this.drawCornerMark();
    this.applyCardScale();
    const surface = setRarity(this);
    this.setLightLayers(this.data, name, surface, undefined, !!surface);
  }

  drawCardFrame() {
    if (!this.cardFrameNode) {
      this.cardFrameNode = new Image();
      this.leafer.add(this.cardFrameNode);
    }
    this.cardFrameNode.set({
      url: this.cardFrameUrl,
      cornerRadius: this.data.roundCorners ? 24 : 0,
      zIndex: 20,
    });
  }

  drawName() {
    const { name } = this.style;

    if (!this.nameNode) {
      this.nameNode = new CompressText({ rtFontFamily: 'rd-tip' });
      this.leafer.add(this.nameNode);
    }
    return setCardName(this.nameNode, this.data, {
      fontFamily: name.fontFamily,
      fontSize: name.fontSize,
      letterSpacing: name.letterSpacing || 0,
      color: this.data.nameColor || 'black',
      rtFontSize: name.rtFontSize,
      rtOffsetY: name.rtOffsetY,
      width: this.showAttribute ? 1025 : 1248,
      height: 200,
      x: 71,
      y: name.top,
      zIndex: 30,
    });
  }

  drawAttribute() {
    if (!this.attributeNode) {
      this.attributeNode = new Image();
      this.leafer.add(this.attributeNode);
    }
    this.attributeNode.set({
      url: this.attributeUrl,
      x: 1138,
      y: 69,
      visible: this.showAttribute,
      zIndex: 21,
    });
  }

  drawLevel() {
    if (!this.levelNode) {
      this.levelNode = new Group();
      const levelImage = new Image();
      const levelText = new Text();
      this.levelNode.add(levelImage);
      this.levelNode.add(levelText);
      this.leafer.add(this.levelNode);
    }

    const levelImage = this.levelNode.children[0];
    const levelText = this.levelNode.children[1];

    const levelUrl = `${this.baseImage}/level.svg`;
    levelImage.set({
      url: this.data.cardLayout === 'monster' ? levelUrl : '',
      x: 80,
      y: 1216,
    });

    levelText.set({
      text: this.data.level,
      fontFamily: 'rd-atk-def',
      fontSize: 116,
      fill: 'white',
      stroke: '#D3100D',
      strokeWidth: 10,
      x: 191,
      y: 1291,
      around: { type: 'percent', x: 0.5, y: 0 },
    });

    this.levelNode.set({
      visible: this.data.cardLayout === 'monster',
      zIndex: 23,
    });
  }

  drawSpellTrapLabel() {
    if (!this.spellTrapLabelNode) {
      this.spellTrapLabelNode = new Group();

      const leftText = new CompressText({ rtFontFamily: 'rd-tip' });
      const spellTrapIcon = new Image();
      const rightText = new CompressText({ rtFontFamily: 'rd-tip' });

      this.spellTrapLabelNode.add(leftText);
      this.spellTrapLabelNode.add(spellTrapIcon);
      this.spellTrapLabelNode.add(rightText);

      this.leafer.add(this.spellTrapLabelNode);
    }

    const { spellTrapLabel } = this.style;
    const { icon } = spellTrapLabel;

    const showLabel = this.data.cardLayout === 'spell' || this.data.cardLayout === 'trap';
    const iconUrl = showLabel && this.data.spellTrapIcon ? `${this.baseImage}/icon-${this.data.spellTrapIcon}.svg` : '';
    const iconWidth = iconUrl ? 60 : 0;
    const leftBracket = '【';
    const rightBracket = '】';
    const letterSpacing = spellTrapLabel.letterSpacing || 0;
    const labelX = 105;
    const marginLeft = icon.marginLeft ?? 0;
    // 图标在固定位置，日文的「フィールド」和「カウンター」各有独立锚点。
    const iconX = this.#symbolLeft;

    const [leftText, spellTrapIcon, rightText] = this.spellTrapLabelNode.children as [CompressText, IImage, CompressText];

    leftText.set({
      text: leftBracket + this.spellTrapName,
      punctuationTrim: spellTrapLabel.punctuationTrim ? 'start' : undefined,
      fontFamily: spellTrapLabel.fontFamily,
      fontSize: spellTrapLabel.fontSize,
      fontWeight: spellTrapLabel.fontWeight,
      letterSpacing,
      rtFontSize: spellTrapLabel.rtFontSize,
      rtOffsetY: spellTrapLabel.rtOffsetY,
      x: labelX,
      y: spellTrapLabel.top,
      width: iconUrl ? iconX - labelX - marginLeft : 0,
      height: 60,
    });

    spellTrapIcon.set({
      url: iconUrl,
      visible: !!iconUrl,
      x: iconUrl ? iconX : Math.round(labelX + leftText.bounds.width),
      y: spellTrapLabel.top + (icon.marginTop || 0),
    });

    rightText.set({
      text: rightBracket,
      punctuationTrim: spellTrapLabel.punctuationTrim ? 'end' : undefined,
      fontFamily: spellTrapLabel.fontFamily,
      fontSize: spellTrapLabel.fontSize,
      fontWeight: spellTrapLabel.fontWeight,
      letterSpacing,
      x: spellTrapIcon.x! + (iconUrl ? (icon.marginRight || 0) : 0) + iconWidth,
      y: spellTrapLabel.top,
    });

    this.spellTrapLabelNode.set({
      visible: showLabel,
      zIndex: 30,
    });
  }

  drawArtwork() {
    // 右上折角和投影已经包含在整框里。空图及插画的透明区域透出白底。
    if (!this.artworkPaperNode) {
      this.artworkPaperNode = new Rect({ ...artworkBoxes.rush, fill: 'white', zIndex: 0 });
      this.leafer.add(this.artworkPaperNode);
    }
    if (!this.artworkNode) {
      this.artworkNode = new Rect();
      this.leafer.add(this.artworkNode);
    }

    setArtwork(this.artworkNode, 'rush', this.data.artwork);
  }

  drawCardNumber() {
    if (!this.cardNumberNode) {
      this.cardNumberNode = new CompressText({ rtFontFamily: 'rd-tip' });
      this.leafer.add(this.cardNumberNode);
    }

    this.cardNumberNode.set({
      text: this.data.cardNumber,
      fontFamily: 'rd-tip',
      fontSize: 33,
      color: 'white',
      textAlign: 'right',
      scaleX: 0.86,
      y: 1915,
      zIndex: 30,
    });
    const bounds = this.cardNumberNode.bounds;
    this.cardNumberNode.x = Math.round(this.cardWidth - 134 - bounds.width);
  }

  drawMonsterTypeLine() {
    if (!this.monsterTypeLineNode) {
      this.monsterTypeLineNode = new CompressText({ rtFontFamily: 'rd-tip' });
      this.leafer.add(this.monsterTypeLineNode);
    }

    const { monsterTypeLine } = this.style;

    const leftBracket = '【';
    const rightBracket = '】';

    this.monsterTypeLineNode.set({
      text: leftBracket + this.data.monsterTypeLine + rightBracket,
      punctuationTrim: monsterTypeLine.punctuationTrim ? 'both' : undefined,
      fontFamily: monsterTypeLine.fontFamily,
      fontSize: monsterTypeLine.fontSize,
      fontWeight: monsterTypeLine.fontWeight,
      strokeWidth: this.data.bodyTextStrokeWidth,
      letterSpacing: monsterTypeLine.letterSpacing || 0,
      rtFontSize: monsterTypeLine.rtFontSize,
      rtStrokeWidth: this.data.bodyTextStrokeWidth,
      rtOffsetY: monsterTypeLine.rtOffsetY,
      width: 1000,
      height: 80,
      x: 105,
      y: monsterTypeLine.top,
      visible: leaferVisibility(this.data.cardLayout === 'monster' && this.data.monsterTypeLine),
      zIndex: 30,
    });
  }

  drawCardText() {
    if (!this.cardTextNode) {
      this.cardTextNode = new CompressText({ rtFontFamily: 'rd-tip' });
      this.leafer.add(this.cardTextNode);
    }

    const { cardText } = this.style;

    this.cardTextNode.set({
      text: this.data.cardText,
      punctuationTrim: cardText.punctuationTrim ? 'both' : undefined,
      fontFamily: cardText.fontFamily,
      fontSize: cardText.fontSize,
      fontSizeScale: this.data.bodyTextFontSizeScale,
      textAlign: this.data.cardTextAlign,
      compressSegments: this.data.compressCardTextSegments,
      strokeWidth: this.data.bodyTextStrokeWidth,
      lineHeight: cardText.lineHeight,
      letterSpacing: cardText.letterSpacing || 0,
      rtFontSize: cardText.rtFontSize,
      rtStrokeWidth: this.data.bodyTextStrokeWidth,
      rtOffsetY: cardText.rtOffsetY,
      width: 1184,
      height: 1890 - cardText.top,
      x: 105,
      y: cardText.top,
      zIndex: 30,
    });
  }

  drawMaximumAtk() {
    if (!this.maximumAtkNode) {
      this.maximumAtkNode = new Group();
      const maximumAtkImage = new Image();
      const maximumAtkText = new Text();
      this.maximumAtkNode.add(maximumAtkImage);
      this.maximumAtkNode.add(maximumAtkText);
      this.leafer.add(this.maximumAtkNode);
    }

    const maximumAtkImage = this.maximumAtkNode.children[0];
    const maximumAtkText = this.maximumAtkNode.children[1];

    const maximumAtkUrl = `${this.baseImage}/maximum-atk.svg`;
    maximumAtkImage.set({
      url: this.data.cardLayout === 'monster' && this.data.maximumAtk ? maximumAtkUrl : '',
      x: 190,
      y: 1254,
    });

    maximumAtkText.set({
      text: this.data.maximumAtk,
      fontFamily: 'rd-atk-def',
      fontSize: 97,
      fill: 'white',
      stroke: 'black',
      strokeWidth: 3,
      letterSpacing: -6,
      x: this.cardWidth - 229,
      y: 1248,
      around: { type: 'percent', x: 1, y: 0 },
    });

    this.maximumAtkNode.set({
      visible: leaferVisibility(this.data.cardLayout === 'monster' && this.data.maximumAtk),
      zIndex: 22,
    });
  }

  drawBattleStats() {
    if (!this.battleStatsNode) {
      this.battleStatsNode = new Group();
      const statsLineImage = new Image();
      const atkText = new Text();
      const defText = new Text();

      this.battleStatsNode.add(statsLineImage);
      this.battleStatsNode.add(atkText);
      this.battleStatsNode.add(defText);

      this.leafer.add(this.battleStatsNode);
    }

    const statsLineImage = this.battleStatsNode.children[0];
    const atkText = this.battleStatsNode.children[1];
    const defText = this.battleStatsNode.children[2];

    const atkDefUrl = `${this.baseImage}/atk-def.svg`;
    statsLineImage.set({
      url: this.data.cardLayout === 'monster' ? atkDefUrl : '',
      x: 186,
      y: 1355,
    });

    atkText.set({
      text: this.data.atk >= 0 ? this.data.atk : '?',
      fontFamily: 'rd-atk-def',
      fontSize: 97,
      fill: 'white',
      stroke: 'black',
      strokeWidth: 3,
      letterSpacing: -6,
      x: this.cardWidth - 656,
      y: 1349,
      around: { type: 'percent', x: 1, y: 0 },
    });

    defText.set({
      text: this.data.def >= 0 ? this.data.def : '?',
      fontFamily: 'rd-atk-def',
      fontSize: 97,
      fill: 'white',
      stroke: 'black',
      strokeWidth: 3,
      letterSpacing: -6,
      x: this.cardWidth - 229,
      y: 1349,
      around: { type: 'percent', x: 1, y: 0 },
    });

    this.battleStatsNode.set({
      visible: this.data.cardLayout === 'monster',
      zIndex: 22,
    });
  }

  drawLegendMark() {
    if (!this.legendMarkNode) {
      this.legendMarkNode = new Image();
      this.leafer.add(this.legendMarkNode);
    }

    const legendMarkUrl = this.data.showLegendMark ? `${this.baseImage}/legend.svg` : '';
    this.legendMarkNode.set({
      url: legendMarkUrl,
      x: 84,
      y: 214,
      visible: this.data.showLegendMark,
      zIndex: 30,
    });
  }

  drawCopyrightMark() {
    if (!this.copyrightMarkNode) {
      this.copyrightMarkNode = new Image();
      this.leafer.add(this.copyrightMarkNode);
    }

    const visible = this.data.copyrightLanguage === 'jp';
    this.copyrightMarkNode.set({
      url: visible ? `${this.baseImage}/copyright-jp-white.svg` : '',
      x: 76,
      y: 1915,
      visible,
      zIndex: 30,
    });
  }

  drawCornerMark() {
    if (!this.cornerMarkNode) {
      this.cornerMarkNode = new Image();
      this.leafer.add(this.cornerMarkNode);
    }

    const cornerMarkUrl = this.data.cornerMark ? `${this.baseImage}/${this.data.cornerMark}.svg` : '';
    this.cornerMarkNode.set({
      url: cornerMarkUrl,
      x: 1276,
      y: 1913,
      visible: leaferVisibility(this.data.cornerMark),
      zIndex: 120,
    });
  }

  get baseImage() {
    return `${this.resourcePath}/rush-duel/image`;
  }

  get style() {
    let style = {} as RushDuelStyle;
    if (this.data.language === 'sc') {
      style = scStyle;
    } else if (this.data.language === 'jp') {
      style = jpStyle;
    }
    return style;
  }

  get cardFrameUrl() {
    if (this.data.cardLayout === 'monster') {
      return `${this.baseImage}/card-${this.data.monsterFrame}.svg`;
    } else {
      return `${this.baseImage}/card-${this.data.cardLayout}.svg`;
    }
  }

  get showAttribute() {
    if (this.data.cardLayout === 'monster') {
      return !!this.data.attribute;
    }
    return true;
  }

  get attributeUrl() {
    let suffix = '';
    if (this.data.language === 'jp') {
      suffix = '-jp';
    }
    if (this.data.cardLayout === 'monster') {
      if (!this.data.attribute) {
        return '';
      }
      return `${this.baseImage}/attribute-${this.data.attribute}${suffix}.svg`;
    } else {
      return `${this.baseImage}/attribute-${this.data.cardLayout}${suffix}.svg`;
    }
  }

  get #symbolLeft() {
    const { language, cardLayout, spellTrapIcon } = this.data;
    if (language === 'sc') return 389;
    const trap = cardLayout === 'trap';
    if (spellTrapIcon === 'field') return trap ? 567 : 604;
    if (spellTrapIcon === 'counter') return trap ? 573 : 621;
    return trap ? 446 : 486;
  }

  get spellTrapName() {
    let name = '';
    if (this.data.language === 'sc') {
      if (this.data.cardLayout === 'spell') {
        name = '魔法卡';
      } else if (this.data.cardLayout === 'trap') {
        name = '陷阱卡';
      }
      if (this.data.spellTrapIcon === 'equip') {
        name += '/装备';
      } else if (this.data.spellTrapIcon === 'field') {
        name += '/场地';
      } else if (this.data.spellTrapIcon === 'quick-play') {
        name += '/速攻';
      } else if (this.data.spellTrapIcon === 'ritual') {
        name += '/仪式';
      } else if (this.data.spellTrapIcon === 'continuous') {
        name += '/永续';
      } else if (this.data.spellTrapIcon === 'counter') {
        name += '/反击';
      }
    } else if (this.data.language === 'jp') {
      if (this.data.cardLayout === 'spell') {
        name = '[魔(ま)][法(ほう)]カード';
      } else if (this.data.cardLayout === 'trap') {
        name = '[罠(トラップ)]カード';
      }
      if (this.data.spellTrapIcon === 'equip') {
        name += '／[装(そう)][備(び)]';
      } else if (this.data.spellTrapIcon === 'field') {
        name += '／フィールド';
      } else if (this.data.spellTrapIcon === 'quick-play') {
        name += '／[速(そっ)][攻(こう)]';
      } else if (this.data.spellTrapIcon === 'ritual') {
        name += '／[儀(ぎ)][式(しき)]';
      } else if (this.data.spellTrapIcon === 'continuous') {
        name += '／[永(えい)][続(ぞく)]';
      } else if (this.data.spellTrapIcon === 'counter') {
        name += '／カウンター';
      }
    }
    return name;
  }
}
