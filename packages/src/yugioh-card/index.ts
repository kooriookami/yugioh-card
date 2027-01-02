import type { IGroup, IImage, ILeafer, IRect } from '@leafer-ui/interface';
import { Group, Image, Rect, Text } from '#leafer';
import { linkDirections, ocgTextBottom, ocgTextBox, pendulumCenters, setArtwork, setStars } from '../card/frame-layout.ts';
import { nameDefaults, setCardName, type NameFinishData } from '../card/name-finish.ts';
import { setRarity } from '../card/rarity.ts';
import { ocgFilmRarities, ocgRarities, resolveParallel, type OcgRarity, type Parallel } from '../card/rarity-light.ts';
import { Card, type CardOptions } from '../card/index.ts';
import { fontStyle, type YugiohStyle } from '../card/style-types.ts';
import { CompressText } from '../compress-text/index.ts';
import { numberToFull, leaferVisibility } from '../utils/index.ts';
import { setJpSpellTrapLabel } from './jp-spell-trap-label.ts';
import { positionMonsterTypeLine } from './monster-type-line.ts';
import scStyle from './style/sc-style.ts';
import tcStyle from './style/tc-style.ts';
import jpStyle from './style/jp-style.ts';
import krStyle from './style/kr-style.ts';
import enStyle from './style/en-style.ts';
import astralStyle from './style/astral-style.ts';
import custom1Style from './style/custom1-style.ts';
import custom2Style from './style/custom2-style.ts';

// 各款按字形落位，25th 右侧的星芒不参与居中。
const stampBounds = {
  '20th': { x: 472, y: 1532, width: 445, height: 358 },
  '25th': { x: 532, y: 1523, width: 372, height: 385 },
  '10000': { x: 195, y: 1565, width: 1011, height: 302 },
};
export type Stamp = '' | keyof typeof stampBounds;

export interface YugiohCardData extends NameFinishData {
  language: 'sc' | 'tc' | 'jp' | 'kr' | 'en' | 'astral';
  textStylePreset: '' | 'custom1' | 'custom2';
  name: string;
  nameColor: string;
  nameTextAlign: 'left' | 'center' | 'right';
  cardLayout: 'monster' | 'spell' | 'trap' | 'pendulum';
  attribute: 'dark' | 'light' | 'earth' | 'water' | 'fire' | 'wind' | 'divine' | '';
  spellTrapIcon: '' | 'equip' | 'field' | 'quick-play' | 'ritual' | 'continuous' | 'counter';
  artwork: string;
  monsterFrame: 'normal' | 'effect' | 'ritual' | 'fusion' | 'synchro' | 'xyz' | 'link' | 'token';
  pendulumFrame: 'normal-pendulum' | 'effect-pendulum' | 'ritual-pendulum' | 'fusion-pendulum' | 'synchro-pendulum' | 'xyz-pendulum';
  level: number;
  rank: number;
  pendulumScale: number;
  pendulumEffect: string;
  monsterTypeLine: string;
  showBattleStats: boolean;
  atk: number;
  def: number;
  linkArrows: number[];
  cardText: string;
  compressCardTextSegments: number[];
  cardTextAlign: 'left' | 'center' | 'right' | 'justify';
  bodyTextFontSizeScale: number;
  bodyTextStrokeWidth: number;
  cardNumber: string;
  password: string;
  copyrightLanguage: '' | 'sc' | 'jp' | 'en';
  cornerMark: '' | 'laser1' | 'laser2' | 'laser3' | 'laser4';
  /** 空值不启用静态高光。n 与 r 共用纸面反光，卡名材质由 nameFinish 单独设置。 */
  rarity: OcgRarity;
  /** 全卡闪膜图案，省略或设为空字符串时关闭。 */
  parallel?: Parallel;
  /** 效果栏钢印，空字符串关闭。独立于罕贵度、闪膜和卡名材质。 */
  stamp: Stamp;
  roundCorners: boolean;
  renderScale: number;
}

const usesHalfwidthBrackets = (language: YugiohCardData['language']) => language === 'en' || language === 'kr';
const languageStyles = new Map<YugiohCardData['language'], YugiohStyle>([
  ['sc', scStyle],
  ['tc', tcStyle],
  ['jp', jpStyle],
  ['kr', krStyle],
  ['en', enStyle],
  ['astral', astralStyle],
]);

export class YugiohCard extends Card<YugiohCardData> {
  declare leafer: ILeafer;
  cardFrameNode: IImage | null = null;
  nameNode: CompressText | null = null;
  attributeNode: IImage | null = null;
  levelNode: IGroup | null = null;
  rankNode: IGroup | null = null;
  spellTrapLabelNode: IGroup | null = null;
  spellTrapIconNode: IImage | null = null;
  artworkNode: IRect | null = null;
  artworkMaskNode: IImage | null = null;
  pendulumScaleNode: IGroup | null = null;
  pendulumEffectNode: CompressText | null = null;
  cardNumberNode: CompressText | null = null;
  linkArrowsNode: IGroup | null = null;
  monsterTypeLineNode: CompressText | null = null;
  cardTextNode: CompressText | null = null;
  battleStatsNode: IGroup | null = null;
  passwordNode: CompressText | null = null;
  copyrightMarkNode: IImage | null = null;
  cornerMarkNode: IImage | null = null;
  stampNode: IImage | null = null;
  cardWidth = 1394;
  cardHeight = 2031;

  data: YugiohCardData = {
    language: 'sc',
    textStylePreset: '',
    name: '',
    nameColor: '',
    ...nameDefaults,
    nameTextAlign: 'left',
    cardLayout: 'monster',
    attribute: 'dark',
    spellTrapIcon: '',
    artwork: '',
    monsterFrame: 'normal',
    pendulumFrame: 'normal-pendulum',
    level: 0,
    rank: 0,
    pendulumScale: 0,
    pendulumEffect: '',
    monsterTypeLine: '',
    showBattleStats: true,
    atk: 0,
    def: 0,
    linkArrows: [],
    cardText: '',
    compressCardTextSegments: [],
    cardTextAlign: 'justify',
    bodyTextFontSizeScale: 1,
    bodyTextStrokeWidth: 0,
    cardNumber: '',
    password: '',
    copyrightLanguage: '',
    cornerMark: '',
    rarity: '',
    parallel: '',
    stamp: '',
    roundCorners: true,
    renderScale: 1,
  };

  constructor(data: CardOptions<YugiohCardData> = {}) {
    super(data);

    this.initLeafer();
    this.setData(data.data);
  }

  get tag() {
    return 'YugiohCard';
  }

  draw() {
    const directions = Array.isArray(this.data.linkArrows) ? this.data.linkArrows : [];
    const linkArrows = new Set(directions.filter(direction => Number.isInteger(direction) && direction >= 1 && direction <= 8));

    this.drawCardFrame();
    const name = this.drawName();
    this.drawAttribute();
    this.drawLevel();
    this.drawRank();
    this.drawSpellTrapLabel();
    this.drawArtwork();
    this.drawArtworkMask();
    this.drawPendulumScale();
    this.drawPendulumEffect();
    this.drawCardNumber();
    this.drawLinkArrows(linkArrows);
    // 英文类型行跟随正文实际采用的字号档。
    this.drawCardText();
    this.drawMonsterTypeLine();
    this.drawBattleStats(linkArrows.size);
    this.drawPassword();
    this.drawCopyrightMark();
    this.drawCornerMark();
    const stamp = this.drawStamp();
    this.applyCardScale();
    const lit = ocgRarities.some(value => value === this.data.rarity);
    const paper = this.data.cardLayout === 'pendulum' ? this.artworkMaskNode : this.cardFrameNode;
    this.setLightLayers(this.data, name, setRarity(this), stamp, lit, paper);
  }

  drawCardFrame() {
    if (!this.cardFrameNode) {
      this.cardFrameNode = new Image();
      this.leafer.add(this.cardFrameNode);
    }
    this.cardFrameNode.set({
      url: this.cardFrameUrl,
      cornerRadius: this.data.roundCorners ? 24 : 0,
      zIndex: 0,
    });
  }

  drawName() {
    const style = this.style;
    const { name } = style;
    const textAlign = this.data.nameTextAlign || 'left';
    const jpTitle = name.sideBearingMode === 'title';
    const fitInk = jpTitle && this.showAttribute && textAlign === 'left';
    const box = !this.showAttribute ? { width: 1161 } : fitInk ? { left: 112, width: 1032 } : name;

    if (!this.nameNode) {
      this.nameNode = new CompressText();
      this.leafer.add(this.nameNode);
    }
    return setCardName(this.nameNode, this.data, {
      ...fontStyle(name),
      compressSegments: style === scStyle || style === enStyle ? [1] : [],
      sideBearingMode: name.sideBearingMode,
      jpTitle: fitInk ? 'ink' : jpTitle,
      fontSize: name.fontSize,
      letterSpacing: name.letterSpacing || 0,
      wordSpacing: name.wordSpacing || 0,
      textAlign,
      color: this.data.nameColor || this.autoNameColor,
      rtFontSize: name.rtFontSize,
      rtOffsetY: name.rtOffsetY,
      rtColor: this.autoNameColor,
      width: box.width ?? 1033,
      height: 200,
      x: box.left ?? 116,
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
      // 星光体的地、魔、陷有外伸笔画。按扩展视口居中，保留球心 (1230, 159)。
      x: 1230 - this.#attributeHalfWidth,
      y: 95,
      visible: this.showAttribute,
      zIndex: 10,
    });
  }

  drawLevel() {
    this.levelNode = setStars(this.leafer, this.levelNode, this.baseImage, 'level', this.data.level, this.showLevel);
  }

  drawRank() {
    this.rankNode = setStars(this.leafer, this.rankNode, this.baseImage, 'rank', this.data.rank, this.showRank);
  }

  drawSpellTrapLabel() {
    if (!this.spellTrapLabelNode) {
      this.spellTrapLabelNode = new Group({ zIndex: 30 });
      this.spellTrapLabelNode.add(new CompressText());
      this.leafer.add(this.spellTrapLabelNode);
    }
    // 图标位于局部膜下，文字由原排版节点直接覆盖膜面，保留缩放和注音。
    if (!this.spellTrapIconNode) {
      this.spellTrapIconNode = new Image({ zIndex: 24 });
      this.leafer.add(this.spellTrapIconNode);
    }

    const style = this.style;
    const { spellTrapLabel } = style;
    const { icon } = spellTrapLabel;

    const { cardLayout } = this.data;
    const showLabel = cardLayout === 'spell' || cardLayout === 'trap';
    const iconUrl = showLabel && this.data.spellTrapIcon ? `${this.baseImage}/icon-${this.data.spellTrapIcon}.svg` : '';
    const trimPunctuation = this.#languageStyle?.spellTrapLabel.punctuationTrim;
    const useHalfwidth = usesHalfwidthBrackets(this.data.language);
    const label = this.spellTrapLabelNode;
    const rightText = label.children[0] as CompressText;
    const spellTrapIcon = this.spellTrapIconNode;

    const textStyle = {
      ...fontStyle(spellTrapLabel),
      sideBearingMode: spellTrapLabel.sideBearingMode,
      fontSize: spellTrapLabel.fontSize,
      letterSpacing: spellTrapLabel.letterSpacing || 0,
      wordSpacing: spellTrapLabel.wordSpacing || 0,
      scaleY: spellTrapLabel.scaleY || 1,
      y: spellTrapLabel.top,
    };
    rightText.set({
      text: useHalfwidth ? ']' : '】',
      punctuationTrim: trimPunctuation ? 'end' : undefined,
      ...textStyle,
    });
    const rightBounds = rightText.bounds;
    rightText.x = Math.round(this.cardWidth - spellTrapLabel.right - rightBounds.width);

    spellTrapIcon.set({
      url: iconUrl,
      visible: !!iconUrl,
      x: iconUrl ? icon.left ?? rightText.x - 72 - (icon.marginRight ?? 0) : rightText.x,
      y: icon.top ?? spellTrapLabel.top + (icon.marginTop ?? 0),
    });

    label.visible = showLabel;
    if (!showLabel) {
      label.children[1]?.destroy();
      return;
    }
    if (style === jpStyle) {
      setJpSpellTrapLabel(label, cardLayout, rightText.x, !!iconUrl);
      return;
    }
    const previous = label.children[1];
    const leftText = previous instanceof CompressText ? previous : new CompressText();
    if (leftText !== previous) {
      previous?.destroy();
      // 固定为自然排宽，避免 Leafer 将首帧子节点的包围盒回填为后续排版的宽度。
      leftText.width = 0;
      label.add(leftText);
    }
    const endX = iconUrl ? spellTrapIcon.x! - (icon.marginLeft ?? 0) : rightText.x;
    leftText.set({
      text: (useHalfwidth ? '[' : '【') + this.spellTrapName,
      punctuationTrim: trimPunctuation ? 'start' : undefined,
      ...textStyle,
      textAlign: 'left',
      rtFontSize: spellTrapLabel.rtFontSize,
      rtOffsetY: spellTrapLabel.rtOffsetY,
      rtScaleXOverride: spellTrapLabel.rtScaleXOverride ?? null,
    });
    leftText.x = Math.round(endX - leftText.bounds.width);
  }

  drawArtwork() {
    if (!this.artworkNode) {
      this.artworkNode = new Rect();
      this.leafer.add(this.artworkNode);
    }

    setArtwork(this.artworkNode, this.data.cardLayout === 'pendulum' ? 'pendulum' : 'modern', this.data.artwork);
  }

  drawArtworkMask() {
    if (!this.artworkMaskNode) {
      this.artworkMaskNode = new Image();
      this.leafer.add(this.artworkMaskNode);
    }

    const artworkMaskUrl = this.data.cardLayout === 'pendulum' ? `${this.baseImage}/card-mask-pendulum.svg` : `${this.baseImage}/card-mask.svg`;
    this.artworkMaskNode.set({
      url: artworkMaskUrl,
      x: this.data.cardLayout === 'pendulum' ? 68 : 91,
      y: this.data.cardLayout === 'pendulum' ? 338 : 296,
      zIndex: 20,
    });
  }

  drawPendulumScale() {
    if (!this.pendulumScaleNode) {
      this.pendulumScaleNode = new Group();
      const leftPendulumScale = new Text();
      const rightPendulumScale = new Text();
      this.pendulumScaleNode.add(leftPendulumScale);
      this.pendulumScaleNode.add(rightPendulumScale);
      this.leafer.add(this.pendulumScaleNode);
    }

    const astral = this.data.language === 'astral';
    this.pendulumScaleNode.children.forEach((node, index) => {
      node.set({
        text: this.data.pendulumScale,
        fontFamily: astral ? 'ygo-astral' : 'ygo-atk-def',
        fontSize: astral ? 84 : 98,
        fill: 'black',
        letterSpacing: astral ? 0 : -10,
        x: pendulumCenters[index],
        y: astral ? 1385 : 1366,
        around: { type: 'percent', x: 0.5, y: 0 },
      });
    });

    this.pendulumScaleNode.set({
      visible: this.data.cardLayout === 'pendulum',
      zIndex: 30,
    });
  }

  drawPendulumEffect() {
    if (!this.pendulumEffectNode) {
      this.pendulumEffectNode = new CompressText();
      this.leafer.add(this.pendulumEffectNode);
    }

    const style = this.style;
    const { pendulumEffect } = style;

    this.pendulumEffectNode.set({
      text: this.data.pendulumEffect,
      punctuationTrim: this.#languageStyle?.pendulumEffect.punctuationTrim ? 'both' : undefined,
      ...fontStyle(pendulumEffect),
      sideBearingMode: pendulumEffect.sideBearingMode,
      jpParagraph: pendulumEffect.sideBearingMode === 'optical' ? { pendulum: true } : undefined,
      scParagraph: style === scStyle,
      enParagraph: style === enStyle ? 'effect' : undefined,
      fontSize: pendulumEffect.fontSize,
      fontSizeScale: this.data.bodyTextFontSizeScale,
      strokeWidth: this.data.bodyTextStrokeWidth,
      lineHeight: pendulumEffect.lineHeight,
      letterSpacing: pendulumEffect.letterSpacing || 0,
      wordSpacing: pendulumEffect.wordSpacing || 0,
      rtFontSize: pendulumEffect.rtFontSize,
      rtStrokeWidth: this.data.bodyTextStrokeWidth,
      rtOffsetY: pendulumEffect.rtOffsetY,
      ...ocgTextBox('upper', pendulumEffect),
      visible: this.data.cardLayout === 'pendulum',
      zIndex: 30,
    });
  }

  drawCardNumber() {
    if (!this.cardNumberNode) {
      this.cardNumberNode = new CompressText();
      this.leafer.add(this.cardNumberNode);
    }

    this.cardNumberNode.set({
      text: this.data.cardNumber,
      fontFamily: 'ygo-password',
      fontSize: 40,
      color: this.data.cardLayout === 'monster' && this.data.monsterFrame === 'xyz' ? 'white' : 'black',
      textAlign: this.data.cardLayout === 'pendulum' ? 'left' : 'right',
      y: this.data.cardLayout === 'pendulum' ? 1859 : 1455,
      zIndex: 30,
    });
    if (this.data.cardLayout === 'pendulum') {
      this.cardNumberNode.x = 116;
    } else {
      const bounds = this.cardNumberNode.bounds;
      const right = this.data.cardLayout === 'monster' && this.data.monsterFrame === 'link' ? 252 : 148;
      this.cardNumberNode.x = Math.round(this.cardWidth - right - bounds.width);
    }
  }

  drawLinkArrows(linkArrows: ReadonlySet<number>) {
    if (!this.linkArrowsNode) {
      this.linkArrowsNode = new Group();
      for (let i = 0; i < 8; i++) {
        const arrow = new Image();
        this.linkArrowsNode.add(arrow);
      }
      this.leafer.add(this.linkArrowsNode);
    }

    const visible = this.data.cardLayout === 'monster' && this.data.monsterFrame === 'link';
    this.linkArrowsNode.children.forEach((arrow, index) => {
      const [direction, x, y] = linkDirections[index];
      const state = linkArrows.has(index + 1) ? 'on' : 'off';
      arrow.set({ url: visible ? `${this.baseImage}/arrow-${direction}-${state}.svg` : '', x, y });
    });

    this.linkArrowsNode.set({
      visible,
      // 平卡的箭头仍在印字上方，随纸面一起受光。
      zIndex: this.#hasFilm ? 24 : 31,
    });
  }

  drawMonsterTypeLine() {
    if (!this.monsterTypeLineNode) {
      this.monsterTypeLineNode = new CompressText();
      this.leafer.add(this.monsterTypeLineNode);
    }

    const style = this.style;
    const { monsterTypeLine: area } = style;
    const { fontSize, lineHeight } = this.cardTextNode?.isSmallSize && area.small ? area.small : area;
    const { monsterTypeLine, cardLayout } = this.data;
    // 简中和英文类型行都按半角斜杠排版，保留种族名内部的空格。
    const text = (style === scStyle || style === enStyle) && typeof monsterTypeLine === 'string'
      ? monsterTypeLine.replace(/[ \u3000]*[/／][ \u3000]*/gu, '/') : monsterTypeLine;
    const useHalfwidth = usesHalfwidthBrackets(this.data.language);
    const leftBracket = useHalfwidth ? '[' : '【';
    const rightBracket = useHalfwidth ? ']' : '】';

    const previous = this.monsterTypeLineNode.group;
    this.monsterTypeLineNode.set({
      text: leftBracket + text + rightBracket,
      punctuationTrim: this.#languageStyle?.monsterTypeLine.punctuationTrim ? 'both' : undefined,
      ...fontStyle(area),
      sideBearingMode: area.sideBearingMode,
      fontSize,
      strokeWidth: this.data.bodyTextStrokeWidth,
      lineHeight,
      letterSpacing: area.letterSpacing || 0,
      wordSpacing: area.wordSpacing || 0,
      rtFontSize: area.rtFontSize,
      rtStrokeWidth: this.data.bodyTextStrokeWidth,
      rtOffsetY: area.rtOffsetY,
      width: area.width ?? 1172,
      height: 100,
      x: area.left ?? 111,
      y: cardLayout === 'pendulum' ? area.pendulumTop ?? area.top : area.top,
      visible: leaferVisibility(this.showMonsterTypeLine),
      zIndex: 30,
    });
    if (style === jpStyle && this.monsterTypeLineNode.group !== previous) {
      positionMonsterTypeLine(this.monsterTypeLineNode);
    }
  }

  drawCardText() {
    if (!this.cardTextNode) {
      this.cardTextNode = new CompressText();
      this.leafer.add(this.cardTextNode);
    }

    const style = this.style;
    const { cardText } = style;
    const { cardLayout, monsterFrame, pendulumFrame } = this.data;
    const frame = cardLayout === 'pendulum' ? pendulumFrame.replace('-pendulum', '')
      : cardLayout === 'monster' ? monsterFrame : cardLayout;
    const material = ['fusion', 'synchro', 'xyz', 'link'].includes(frame);
    let { fontFamily, lineHeight, rtOffsetY } = cardText;
    if (style === enStyle && frame === 'normal') fontFamily = 'ygo-en-italic';

    const spellTrap = cardLayout === 'spell' || cardLayout === 'trap';
    const monsterTop = cardLayout === 'pendulum' ? cardText.pendulumTop ?? cardText.top : cardText.top;
    const top = spellTrap ? cardText.spellTrapTop ?? cardText.topWithoutTypeLine
      : this.showMonsterTypeLine ? monsterTop : cardText.topWithoutTypeLine;
    if (spellTrap) {
      lineHeight = cardText.spellTrapLineHeight ?? lineHeight;
      rtOffsetY = cardText.spellTrapRtOffsetY ?? rtOffsetY;
    }

    const area = this.showBattleStats ? 'stats' : cardLayout === 'pendulum' ? 'pendulum' : 'full';
    this.cardTextNode.set({
      text: this.data.cardText,
      punctuationTrim: this.#languageStyle?.cardText.punctuationTrim ? 'both' : undefined,
      ...fontStyle(cardText),
      fontFamily,
      sideBearingMode: cardText.sideBearingMode,
      jpParagraph: cardText.sideBearingMode === 'optical'
        ? { material: material && cardLayout === 'pendulum' ? 'pendulum' : material } : undefined,
      scParagraph: style === scStyle,
      enParagraph: style === enStyle ? (material ? 'material' : 'effect') : undefined,
      fontSize: cardText.fontSize,
      fontSizeScale: this.data.bodyTextFontSizeScale,
      textAlign: this.data.cardTextAlign,
      compressSegments: this.data.compressCardTextSegments,
      strokeWidth: this.data.bodyTextStrokeWidth,
      lineHeight,
      letterSpacing: cardText.letterSpacing || 0,
      wordSpacing: cardText.wordSpacing || 0,
      rtFontSize: cardText.rtFontSize,
      rtStrokeWidth: this.data.bodyTextStrokeWidth,
      rtOffsetY,
      autoSmallSize: !!cardText.smallFontSize,
      smallFontSize: cardText.smallFontSize,
      smallLineHeight: cardText.smallLineHeight,
      ...ocgTextBox(area, cardText, top),
      zIndex: 30,
    });
  }

  /** @param {number} linkRating */
  drawBattleStats(linkRating: number) {
    if (!this.battleStatsNode) {
      this.battleStatsNode = new Group();
      const statsLineImage = new Image();
      const atk = new Text();
      const def = new Text();
      const link = new Text();

      this.battleStatsNode.add(statsLineImage);
      this.battleStatsNode.add(atk);
      this.battleStatsNode.add(def);
      this.battleStatsNode.add(link);

      this.leafer.add(this.battleStatsNode);
    }

    const statsLineImage = this.battleStatsNode.children[0];
    const atk = this.battleStatsNode.children[1];
    const def = this.battleStatsNode.children[2];
    const link = this.battleStatsNode.children[3];
    statsLineImage.set({
      url: this.showBattleStats ? this.statsLineUrl : '',
      x: 110,
      y: ocgTextBottom.stats,
    });

    let atkText: string | number = '';
    if (this.data.atk >= 0) {
      atkText = this.data.language === 'astral' ? numberToFull(this.data.atk) : this.data.atk;
    } else if (this.data.atk === -1) {
      atkText = '?';
    } else if (this.data.atk === -2) {
      atkText = '∞';
    }
    const atkLeft = this.data.language === 'astral' ? 898 : 999;
    atk.set({
      text: atkText,
      fontFamily: this.data.language === 'astral' ? 'ygo-astral' : 'ygo-atk-def',
      fontSize: this.data.language === 'astral' ? 49 : 62,
      fill: 'black',
      letterSpacing: this.data.language === 'astral' ? 0 : 2,
      x: atkLeft,
      y: this.data.language === 'astral' ? 1850 : 1839,
      around: { type: 'percent', x: 1, y: 0 },
      visible: ['monster', 'pendulum'].includes(this.data.cardLayout),
    });

    let defText: string | number = '';
    if (this.data.def >= 0) {
      defText = this.data.language === 'astral' ? numberToFull(this.data.def) : this.data.def;
    } else if (this.data.def === -1) {
      defText = '?';
    } else if (this.data.def === -2) {
      defText = '∞';
    }
    const defLeft = this.data.language === 'astral' ? 1279 : 1282;
    def.set({
      text: defText,
      fontFamily: this.data.language === 'astral' ? 'ygo-astral' : 'ygo-atk-def',
      fontSize: this.data.language === 'astral' ? 49 : 62,
      fill: 'black',
      letterSpacing: this.data.language === 'astral' ? 0 : 2,
      x: defLeft,
      y: this.data.language === 'astral' ? 1850 : 1839,
      around: { type: 'percent', x: 1, y: 0 },
      visible: (this.data.cardLayout === 'monster' && this.data.monsterFrame !== 'link') || this.data.cardLayout === 'pendulum',
    });

    const linkText = this.data.language === 'astral' ? numberToFull(linkRating) : linkRating;
    const linkLeft = this.data.language === 'astral' ? 1279 : 1280;
    link.set({
      text: linkText,
      fontFamily: this.data.language === 'astral' ? 'ygo-astral' : 'ygo-link',
      fontSize: this.data.language === 'astral' ? 49 : 44,
      fill: 'black',
      letterSpacing: this.data.language === 'astral' ? 0 : 2,
      x: linkLeft,
      y: this.data.language === 'astral' ? 1850 : 1855,
      around: { type: 'percent', x: 1, y: 0 },
      scaleX: this.data.language === 'astral' ? 1 : 1.3,
      visible: this.data.cardLayout === 'monster' && this.data.monsterFrame === 'link',
    });

    this.battleStatsNode.set({
      visible: this.showBattleStats,
      zIndex: 30,
    });
  }

  drawPassword() {
    if (!this.passwordNode) {
      this.passwordNode = new CompressText();
      this.leafer.add(this.passwordNode);
    }

    this.passwordNode.set({
      text: this.data.password,
      fontFamily: 'ygo-password',
      fontSize: 40,
      color: this.data.cardLayout === 'monster' && this.data.monsterFrame === 'xyz' ? 'white' : 'black',
      x: 66,
      y: 1932,
      zIndex: 30,
    });
  }

  drawCopyrightMark() {
    if (!this.copyrightMarkNode) {
      this.copyrightMarkNode = new Image();
      this.leafer.add(this.copyrightMarkNode);
    }

    const { copyrightLanguage } = this.data;
    const color = this.data.cardLayout === 'monster' && this.data.monsterFrame === 'xyz' ? 'white' : 'black';
    this.copyrightMarkNode.set({
      url: copyrightLanguage ? `${this.baseImage}/copyright-${copyrightLanguage}-${color}.svg` : '',
      x: copyrightLanguage === 'jp' ? 1259 : 1256,
      y: copyrightLanguage === 'en' ? 1941 : copyrightLanguage === 'jp' ? 1939 : 1938,
      around: { type: 'percent', x: 1, y: 0 },
      visible: leaferVisibility(copyrightLanguage),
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

  drawStamp() {
    const { stamp } = this.data;
    if (!stamp || typeof stamp !== 'string' || !Object.hasOwn(stampBounds, stamp)) {
      this.stampNode?.destroy();
      this.stampNode = null;
      return;
    }
    if (!this.stampNode) {
      this.stampNode = new Image({ blendMode: 'multiply', zIndex: 26 });
      this.leafer.add(this.stampNode);
    }
    this.stampNode.set({ ...stampBounds[stamp], url: `${this.baseImage}/stamp-${stamp}.svg` });
    return this.stampNode;
  }

  get baseImage() {
    return `${this.resourcePath}/yugioh/image`;
  }

  get #hasFilm() {
    return ocgFilmRarities.some(mode => mode === this.data.rarity) || !!resolveParallel(this.data);
  }

  get #languageStyle() {
    return languageStyles.get(this.data.language);
  }

  get style() {
    const { textStylePreset } = this.data;
    if (textStylePreset === 'custom1') return custom1Style;
    if (textStylePreset === 'custom2') return custom2Style;
    if (!textStylePreset) return this.#languageStyle ?? ({} as YugiohStyle);
    return {} as YugiohStyle;
  }

  get cardFrameUrl() {
    if (this.data.cardLayout === 'monster') {
      return `${this.baseImage}/card-${this.data.monsterFrame}.svg`;
    } else if (this.data.cardLayout === 'pendulum') {
      return `${this.baseImage}/card-${this.data.pendulumFrame}.svg`;
    } else {
      return `${this.baseImage}/card-${this.data.cardLayout}.svg`;
    }
  }

  get autoNameColor() {
    let color = 'black';
    // 自动颜色
    if ((this.data.cardLayout === 'monster' && ['xyz', 'link'].includes(this.data.monsterFrame)) || ['spell', 'trap'].includes(this.data.cardLayout) ||
      (this.data.cardLayout === 'pendulum' && ['xyz-pendulum', 'link-pendulum'].includes(this.data.pendulumFrame))) {
      color = 'white';
    }
    return color;
  }

  get showAttribute() {
    if (['monster', 'pendulum'].includes(this.data.cardLayout)) {
      return !!this.data.attribute;
    }
    return true;
  }

  get #attributeHalfWidth() {
    if (this.data.language === 'astral') {
      if (this.data.cardLayout === 'spell') return 67;
      if (this.data.cardLayout === 'trap') return 72;
      if (this.data.attribute === 'earth') return 66;
    }
    return 64;
  }

  get attributeUrl() {
    let suffix = '';
    if (this.data.language === 'jp') {
      suffix = '-jp';
    } else if (this.data.language === 'kr') {
      suffix = '-kr';
    } else if (this.data.language === 'en') {
      suffix = '-en';
    } else if (this.data.language === 'astral') {
      suffix = '-astral';
    }
    if (['monster', 'pendulum'].includes(this.data.cardLayout)) {
      if (!this.data.attribute) {
        return '';
      }
      return `${this.baseImage}/attribute-${this.data.attribute}${suffix}.svg`;
    } else {
      return `${this.baseImage}/attribute-${this.data.cardLayout}${suffix}.svg`;
    }
  }

  get spellTrapName() {
    let name = '';
    if (this.data.language === 'sc') {
      if (this.data.cardLayout === 'spell') {
        name = '魔法卡';
      } else if (this.data.cardLayout === 'trap') {
        name = '陷阱卡';
      }
    } else if (this.data.language === 'tc') {
      if (this.data.cardLayout === 'spell') {
        name = '魔法卡';
      } else if (this.data.cardLayout === 'trap') {
        name = '陷阱卡';
      }
    } else if (this.data.language === 'jp') {
      if (this.data.cardLayout === 'spell') {
        name = '[魔(ま)][法(ほう)]カード';
      } else if (this.data.cardLayout === 'trap') {
        name = '[罠(トラップ)]カード';
      }
    } else if (this.data.language === 'kr') {
      if (this.data.cardLayout === 'spell') {
        name = '마법 카드';
      } else if (this.data.cardLayout === 'trap') {
        name = '함정 카드';
      }
    } else if (this.data.language === 'en') {
      if (this.data.cardLayout === 'spell') {
        name = 'Spell Card';
      } else if (this.data.cardLayout === 'trap') {
        name = 'Trap Card';
      }
    } else if (this.data.language === 'astral') {
      if (this.data.cardLayout === 'spell') {
        name = 'マホウカアド';
      } else if (this.data.cardLayout === 'trap') {
        name = 'トラププカアド';
      }
    }
    return name;
  }

  get showLevel() {
    let show = false;
    if (this.data.cardLayout === 'monster') {
      show = ['normal', 'effect', 'ritual', 'fusion', 'synchro', 'token'].includes(this.data.monsterFrame);
    } else if (this.data.cardLayout === 'pendulum') {
      show = ['normal-pendulum', 'effect-pendulum', 'ritual-pendulum', 'fusion-pendulum', 'synchro-pendulum'].includes(this.data.pendulumFrame);
    }
    return show;
  }

  get showRank() {
    let show = false;
    if (this.data.cardLayout === 'monster') {
      show = this.data.monsterFrame === 'xyz';
    } else if (this.data.cardLayout === 'pendulum') {
      show = this.data.pendulumFrame === 'xyz-pendulum';
    }
    return show;
  }

  get showMonsterTypeLine() {
    return ['monster', 'pendulum'].includes(this.data.cardLayout) && this.data.monsterTypeLine;
  }

  get showBattleStats() {
    return this.data.showBattleStats && (this.data.cardLayout === 'monster' || this.data.cardLayout === 'pendulum');
  }

  get statsLineUrl() {
    if (this.data.cardLayout !== 'monster' && this.data.cardLayout !== 'pendulum') return '';
    const link = this.data.cardLayout === 'monster' && this.data.monsterFrame === 'link';
    return `${this.baseImage}/atk-${link ? 'link' : 'def'}${this.data.language === 'astral' ? '-astral' : ''}.svg`;
  }
}
