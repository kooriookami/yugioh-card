import type { YugiohCard } from '../yugioh-card/index.ts';
import { cosine, noise, sine } from './foil-math.ts';
import type { Artwork } from './rarity-assets.ts';
import {
  ambientLight, clamp, cycle, diffractionEnergy, diffractionLoss, diffractionOrder, diffractionWhite, front, lightLane, litChannel,
  makeSpectrum, phaseIndex, rollingPalette, spectralWidth, spot, textureFill, whiteBand, type LightTable,
} from './rarity-math.ts';
import { filmSampling } from './rarity-presets.ts';
import { shardPattern } from './rarity-shards.ts';
import { artworkSubject } from './rarity-subject.ts';

export const surface = { stock: 1, edge: 2, rim: 3, effect: 4, art: 5, symbol: 6, mark: 7 } as const;

const { steps, utr, cr: crSampling } = filmSampling.relief;
const row = { film: 0, metal: 1, grain: 2, flash: 3, glass: 4, gloss: 5, grooves: 6, outline: 7, ring: 8, crGrooves: 9 } as const;
// 每行依次为分光系数（周期/微米）、绿光半宽、色峰能量、正面反射，可选半宽倍率和取色行。
const grooves = [.230, .0155, 1.36, .78] as const;
const profiles = [
  [.236, .0220, .32, 0],
  [.249, .0200, .76, .35],
  [.202, .0200, .35, .03],
  [.207, .0115, 1.37, 1.56],
  [.247, .0170, 1.57, .70, .68],
  [.190, .0140, .30, .45],
  grooves,
  [.205, .0110, 1.03, .93],
  [.176, .0130, 1.29, .93],
  [...grooves, .86, row.grooves],
];
export const reliefLightRow = profiles.length;
export const reliefMix = { scale: 127.5, ambientDepth: 1.16, ambientWhite: .25 } as const;
const index = (kind: number, phase: number) => kind * steps + phaseIndex(phase, steps);

// RGB 以 0..2 存各面反射能量。最后一行记录未偏转的光位，限制侧向反射。
function reflectionCurves() {
  const tint = makeSpectrum(2.14, .026);
  const curves = new Uint8ClampedArray(steps * (reliefLightRow + 1) * 4);
  // 叠膜时只替换末行，保留刻纹深度，环境光和白光由上层膜提供。
  const covered = new Uint8ClampedArray(steps * 4);
  for (let i = 0; i < steps; i++) {
    const d = cycle(i / steps), angle = Math.abs(d);
    const beam = whiteBand(d), fill = textureFill(d);
    const energy = (.58 + .40 * beam + .81 * fill) * (d < 0 ? 1 : .74);
    const lane = (reliefLightRow * steps + i) * 4;
    curves[lane] = 255 * (.16 + .84 * spot(d, .238) + .27 * fill);
    curves[lane + 1] = 255 * ambientLight(d);
    curves[lane + 2] = 255 * diffractionWhite(d, beam, 3.5);
    covered[i * 4] = curves[lane];
    for (let j = 0; j < profiles.length; j++) {
      const [pitch, halfWidth, peak, gloss, ratio = 1, hue = j] = profiles[j];
      // CR 只收窄切面的反射范围，底色散光按半宽倍率的平方减弱，保留峰值和刻槽色相。
      const width = halfWidth * ratio;
      const k = (i + j * steps) * 4;
      const base = j <= row.grain;
      const main = gloss * spot(angle, width * (j === row.flash ? 2 : 2.6));
      const diffuse = ((base ? .13 : .27) * beam + (base ? .32 : 1.24) * fill) * (ratio * ratio);
      for (let c = 0; c < 3; c++) {
        const order = diffractionOrder(angle + pitch * .282, pitch, c, spectralWidth(width, c));
        const colour = tint(.13 + .094 * hue + 4 * d - c / 3);
        const reflected = diffractionEnergy(diffuse * colour, peak * energy, order, diffractionLoss.relief);
        curves[k + c] = reliefMix.scale * (main + reflected);
      }
    }
  }
  return { curves: new Uint32Array(curves.buffer), coveredLastRow: new Uint32Array(covered.buffer) };
}

let cachedCurves: ReturnType<typeof reflectionCurves> | undefined;
function reflectionTable(): LightTable {
  const { curves, coveredLastRow } = cachedCurves ??= reflectionCurves();
  return { ...rollingPalette(steps, curves, coveredLastRow), dualReflection: true };
}

// CR 外沿的细碎晶面比底框的碎片小。最近两颗种子的距离差决定压边，刻线方向在同一晶面内保持不变。
function edgeFacet(x: number, y: number) {
  const u = (x + .36 * y) / crSampling.edgePitchX, v = (y - .33 * x) / crSampling.edgePitchY;
  let best = Infinity, next = Infinity, face = 0;
  const cx = Math.floor(u), cy = Math.floor(v);
  for (let j = cy - 1; j <= cy + 1; j++) {
    for (let i = cx - 1; i <= cx + 1; i++) {
      const dx = u - i - .91 * noise(i, j, 1), dy = v - j - .91 * noise(i, j, 6);
      const dist = dx * dx + dy * dy;
      if (dist < best) {
        next = best;
        best = dist;
        face = noise(i, j, 77);
      } else if (dist < next) next = dist;
    }
  }
  const angle = face * Math.PI;
  const line = cosine(crSampling.edgeFrequency * (x * cosine(angle) + y * sine(angle)));
  return { face, line, bevel: clamp(1 - (next - best) * 20) };
}

function luminance(data: Uint8ClampedArray, k: number) {
  return (data[k] * .25 + data[k + 1] * .60 + data[k + 2] * .15) / 255;
}

// 属性球和每颗星按实际节点定位。环的半径是局部坐标，光位仍使用整卡坐标。
function symbolCenters(card: YugiohCard) {
  const xs = new Float32Array(card.cardWidth);
  let starY = 0;
  for (const group of [card.levelNode, card.rankNode]) {
    if (!group?.visible) continue;
    for (const star of group.children) {
      if (!star.visible) continue;
      xs.fill(star.x! + star.width! / 2, star.x!, star.x! + star.width!);
      starY = star.y! + star.height! / 2;
    }
  }
  const attr = card.attributeNode!;
  return { xs, attrX: attr.x! + attr.width! / 2, attrY: attr.y! + attr.height! / 2, starY };
}

// 主索引临时保存 碎片的几何切面，随后原位写入两组 16 位反射索引。tone 和 detail.a 分别保存两组强度。
export function prepareRelief(card: YugiohCard, mode: 'utr' | 'cr', image: Artwork | undefined,
  map: Uint32Array, coverage: Uint8ClampedArray, tone: Uint8ClampedArray, detail: Uint8ClampedArray) {
  const { cardWidth: w, cardHeight: h, artworkNode: art } = card;
  const left = art!.x!, top = art!.y!, width = art!.width!, height = art!.height!;
  const subject = image && artworkSubject(image.pixels, image.width, left - image.x, top - image.y, width, height);
  const { xs, attrX, attrY, starY } = symbolCenters(card);
  const cr = mode === 'cr';
  const pattern = cr ? shardPattern(w, h, map) : null;
  const slopes = [38, 255, 120, 131, 142, 153, 164, 175];
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (!coverage[i]) continue;
      const k = 4 * i, kind = tone[i];
      const src = kind === surface.art ? image!.pixels : detail;
      const at = kind === surface.art ? 4 * ((y - image!.y) * image!.width + x - image!.x) : k;
      const lane = lightLane((x + .5) / w, (y + .5) / h) - front;
      const u = noise(x, y, 328), v = noise(x >> 1, y >> 1, 56), z = noise(x >> 2, y >> 2, 176);
      const cut = pattern ? map[i] - pattern.lutStart : -1;
      // 相邻碎片的朝向和色散按切面编号确定，边沿和内部渐变共用这两个值。
      const face = pattern ? Math.floor(cut / pattern.stride) : 0;
      const plane = (1 + ((Math.imul(face + 7, 0x856a9175) >>> 24) % 254)) / 255;
      const tint = (Math.imul(face + 137, 0x154873f1) >>> 24) / 255;
      const reflect = cut < 0 ? 0 : slopes[cut % slopes.length] / 153;
      let under: number = row.film, over: number = row.glass;
      let shade = 1, ambient = 0, tilt = 0, a = 0, b = 0;
      if (kind === surface.edge) {
        under = row.metal;
        if (cr) {
          const facet = edgeFacet(x, y);
          const grain = (.68 + .36 * u + .20 * v) * (1 + .38 * facet.line);
          shade = .36 + .60 * facet.face + .32 * facet.bevel + .14 * u + .10 * facet.line;
          ambient = 2 + facet.bevel * 8;
          a = .43 * grain;
          over = row.flash;
          tilt = .69 * (facet.face - .5) + .021 * (z - .5) + .012 * facet.line;
          b = (.40 + 1.25 * facet.face + facet.bevel) * grain;
        } else {
          shade = .80 + .08 * u;
          a = .68;
          over = row.gloss;
          b = .61 + .14 * v;
          tilt = .012 * (v - .5) + .003 * Math.min(8, x, y, w - 1 - x, h - 1 - y);
        }
      } else if (kind === surface.art) {
        const ax = x + .5 - left - width / 2, ay = y + .5 - top - height / 2;
        const p = (y - top) * width + x - left, m = subject![p] / 255;
        const lum = luminance(src, at);
        const dl = luminance(src, at - 4) - luminance(src, at + 4);
        const dt = luminance(src, at - 4 * image!.width) - luminance(src, at + 4 * image!.width);
        const inside = x > left && x + 1 < left + width && y > top && y + 1 < top + height;
        const outline = inside ? (subject![p - 1] + subject![p - width] - subject![p + 1] - subject![p + width]) / 510 : 0;
        const contour = .85 * Math.max(-.95, Math.min(.95, dt * .85 + dl * .55)) + outline;
        const exposure = (.60 + .4 * clamp(lum * 4)) * (1 - .8 * clamp((lum - .2) * 1.65));
        let rule = .5;
        a = (.94 - .60 * m) * exposure;
        if (m > .55) {
          over = row.gloss;
          tilt = .096 * contour + .02 * (lum - .5);
          b = .16 + Math.abs(contour) * 1.36 + .14 * lum;
        } else {
          over = cr ? row.crGrooves : row.grooves;
          if (cr) {
            const slope = (.21 + .69 * tint) * ax + (.83 - .93 * plane) * ay;
            rule = .5 + .5 * cosine(crSampling.grooveFrequency * slope + 19 * plane);
            b = (reflect ? (.47 + .58 * rule + .17 * u) * reflect : .065) * (.62 + .72 * tint);
            tilt = .48 * (plane - .5) + .035 * (reflect - .92) + .023 * (rule - .5);
          } else {
            const angle = Math.atan2(ay, ax);
            const vx = ax + 49 + 57 * sine(ay * .009), vy = ay - 56 + 46 * cosine(ax * .01);
            const ring = Math.sqrt(vx * vx + .89 * vy * vy);
            const wave = ring + 16 * sine(angle * 4 + ring * .009) + 3 * cosine(ay * .019 + ax * .028);
            rule = .5 + .5 * cosine(wave * utr.grooveFrequency);
            b = (.17 + rule * .95 + .16 * u) * (.73 + .26 * cosine(angle * 3 + ring * .018) + .17 * sine(wave * .134));
            tilt = .126 * sine(angle * 2 + ring * .009) + .035 * (rule - .5) + .018 * cosine(wave * .112);
          }
          b *= (.77 + .23 * clamp((src[at] - src[at + 2]) * .035)) * (.52 + .45 * exposure);
        }
        shade = 1 + (.085 * (rule - .5) - .105) * (1 - m) + contour * (cr ? .11 : .2);
        ambient = (cr ? 14 : 25) * contour;
        if (Math.abs(outline) > .25) {
          over = row.outline;
          tilt = .084 * outline;
          b += .52 * Math.abs(outline);
        }
      } else if (kind === surface.rim) {
        under = row.metal;
        a = cr ? .63 : .8;
        over = cr ? row.glass : row.gloss;
        b = cr ? .35 * reflect : .58 + .09 * z;
        tilt = cr ? .32 * (plane - .5) : .0018 * Math.min(x - left, y - top, left + width - x, top + height - y);
        shade = .83 + .085 * u;
      } else if (kind === surface.symbol || kind === surface.mark) {
        a = .98 - .54 * clamp((luminance(src, at) - .63) * 2.8);
        if (cr) {
          tilt = .34 * (plane - .5);
          b = .32 * reflect;
        } else if (kind === surface.symbol) {
          const star = xs[x] > 0 && y > (starY + attrY) / 2;
          const dx = x + .5 - (star ? xs[x] : attrX), dy = y + .5 - (star ? starY : attrY);
          const radial = Math.sqrt(dx * dx + dy * dy) / (star ? 43 : 63);
          const angle = Math.atan2(dy, dx), ring = cosine(radial * utr.ringFrequency);
          over = row.ring;
          tilt = angle / Math.PI - .19 + .007 * ring;
          b = .75 + .06 * cosine(2 * angle + radial * .42) + .26 * ring;
          shade = .945 + .066 * ring;
        }
      } else if (cr) {
        const frame = kind === surface.effect;
        a = frame ? .4 : .12;
        shade = reflect ? 1 - .061 * tint : 1;
        over = frame ? row.flash : row.glass;
        b = frame ? .21 + .29 * v : (.21 + .45 * tint) * reflect;
        tilt = frame ? .32 * (z - .5) : .435 * (plane - .5) + .03 * (reflect - .88);
      } else {
        const pit = noise(Math.floor((x + 2.13) / utr.grainPitch), Math.floor((y + 1.7) / utr.grainPitch), 88);
        const score = clamp(.59 * v + .41 * pit + .37 * (u - .5));
        shade = .742 + .25 * score + .135 * (u - .5) + .09 * (z - .5);
        ambient = 3 * (score - .5);
        under = row.grain;
        a = .16 + .37 * score;
        over = row.flash;
        tilt = .34 * (pit - .5) + .11 * (v - .5);
        b = (.045 + 1.55 * score ** 3.85) * (.58 + .67 * u);
        if (kind === surface.effect) {
          a *= 1.2;
          b *= .65;
        }
      }
      map[i] = index(under, lane) | (index(over, lane + tilt) << 16);
      tone[i] = 255 * a;
      detail[k] = src[at] * shade + ambient;
      detail[k + 1] = src[at + 1] * shade + ambient;
      detail[k + 2] = src[at + 2] * shade + ambient;
      detail[k + 3] = reliefMix.scale * b;
    }
  }
  return reflectionTable();
}

export function reflectPixels(rgba: Uint8ClampedArray, map: Uint32Array, coverage: Uint8ClampedArray,
  tone: Uint8ClampedArray, detail: Uint8ClampedArray, table: Uint8ClampedArray) {
  for (let i = 0; i < map.length; i++) {
    if (!coverage[i]) continue;
    const k = i * 4, p = (map[i] & 65535) * 4, q = (map[i] >>> 16) * 4;
    const lane = (reliefLightRow * steps + (map[i] & (steps - 1))) * 4;
    const a = tone[i] / 255, depth = detail[k + 3] / reliefMix.scale;
    const b = depth * table[lane] / 255;
    const room = table[lane + 1] / 255 * Math.min(1, depth * reliefMix.ambientDepth);
    const white = a * table[lane + 2] / 255 + reliefMix.ambientWhite * room;
    for (let c = 0; c < 3; c++) {
      const energy = (a * table[p + c] + b * table[q + c]) / reliefMix.scale + room;
      rgba[k + c] = litChannel(detail[k + c], white, energy);
    }
    rgba[k + 3] = coverage[i];
  }
}
