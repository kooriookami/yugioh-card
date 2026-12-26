import type { IImage, ILeafer, IRect } from '@leafer-ui/interface';
import { Group, Image, Path, Rect } from 'leafer-unified';
import { setArtwork } from '../card/frame-layout.ts';
import { Card, type CardOptions } from '../card/index.ts';

export const fieldCenterBackgrounds = [
  'silver',
  'egypt-blue', 'egypt-purple', 'egypt-pink', 'egypt-red', 'egypt-yellow', 'egypt-orange', 'egypt-black',
  'line-purple', 'line-lime', 'line-emerald', 'line-lake-blue', 'line-royal-blue',
  'line-yellow', 'line-red', 'line-fuchsia', 'line-watermelon', 'line-black',
] as const;
export type FieldCenterBackground = typeof fieldCenterBackgrounds[number];

export interface FieldCenterCardData {
  language: 'sc' | 'tc' | 'jp' | 'en';
  background: FieldCenterBackground;
  artwork: string;
  roundCorners: boolean;
  renderBackSide: boolean;
  centerBackground: Exclude<FieldCenterBackground, 'silver'>;
  backLogo: 'normal' | '20th';
  renderScale: number;
}

// 和金框共用 PSD 中的开口。背面底纹按整卡定位，正面插画另按取景框缩放。
const opening = 'M1399.9206161 465.7966978L1399.9206161 89.683215L949.8943491 89.718036' +
  'L898.1564827 141.4793517L743.9686031 141.4787321L589.780901 141.4793517' +
  'L538.0430346 89.718036L88.0167675 89.683215L88.0167675 465.7966978' +
  'L151.2043791 529.0126269L151.2043791 1552.1321468L88.0167675 1615.3480759' +
  'L88.0167675 1993.6064563L538.0430346 1993.5716354L589.780901 1941.8104436' +
  'L743.9686031 1941.8110632L898.1564827 1941.8104436L949.8943491 1993.5716354' +
  'L1399.9206161 1993.6064563L1399.9206161 1615.3480759L1336.7330046 1552.1321468' +
  'L1336.7330046 529.0126269L1399.9206161 465.7966978Z';

export class FieldCenterCard extends Card<FieldCenterCardData> {
  declare leafer: ILeafer;
  backgroundNode: IImage;
  artworkNode: IRect;
  centerNode: IImage;
  medallionNode: IImage;
  crestNode: IImage;
  artworkMaskNode: IImage;
  cardWidth = 1488;
  cardHeight = 2079;

  data: FieldCenterCardData = {
    language: 'sc',
    background: 'silver',
    artwork: '',
    roundCorners: true,
    renderBackSide: false,
    centerBackground: 'egypt-orange',
    backLogo: 'normal',
    renderScale: 1,
  };

  constructor(data: CardOptions<FieldCenterCardData> = {}) {
    super(data);
    this.initLeafer();

    this.backgroundNode = new Image();
    this.leafer.add(this.backgroundNode);
    const center = new Group();
    center.add(new Path({ path: opening, mask: 'path' }));
    this.artworkNode = new Rect();
    this.centerNode = new Image();
    center.add(this.artworkNode);
    center.add(this.centerNode);
    this.leafer.add(center);
    this.medallionNode = new Image();
    this.crestNode = new Image();
    this.artworkMaskNode = new Image();
    this.leafer.add(this.medallionNode);
    this.leafer.add(this.crestNode);
    this.leafer.add(this.artworkMaskNode);
    this.setData(data.data);
  }

  get tag() {
    return 'FieldCenterCard';
  }

  draw() {
    this.drawBackground();
    this.drawArtwork();
    this.drawArtworkMask();
    this.applyCardScale();
  }

  drawBackground() {
    this.backgroundNode.set({ url: this.backgroundUrl, cornerRadius: this.data.roundCorners ? 24 : 0 });
  }

  drawArtwork() {
    const { renderBackSide: back, artwork, centerBackground } = this.data;
    setArtwork(this.artworkNode, 'fieldCenter', back ? '' : artwork);
    this.centerNode.set({ url: back ? `${this.baseImage}/card-background-${centerBackground}.svg` : '', visible: back });
  }

  drawArtworkMask() {
    const { renderBackSide: back, language, backLogo } = this.data;
    this.medallionNode.set({ url: back ? `${this.baseImage}/medallion.svg` : '', visible: back });
    const crest = backLogo === '20th' ? 'crest-20th' : 'crest';
    this.crestNode.set({ url: back ? `${this.baseImage}/${crest}.svg` : '', visible: back });
    this.artworkMaskNode.set({ url: `${this.baseImage}/${back ? 'frame-edge' : 'card-mask-' + language}.svg` });
  }

  get baseImage() {
    return `${this.resourcePath}/field-center/image`;
  }

  get backgroundUrl() {
    const suffix = this.data.background === 'silver' ? '' : '-' + this.data.background;
    return `${this.baseImage}/card-background${suffix}.svg`;
  }
}
