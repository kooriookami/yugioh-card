import { noise } from './foil-math.ts';
import { clamp, cycle, front, gain, iconProfile as bell, lightAxis, lightLane, smooth } from './rarity-math.ts';
import type { Rarity } from './rarity-light.ts';

// 镜碎、黄金碎的属性和星星共用中性白光，主光和次级反射各保留一部分切面的彩色分光。
const neutral = { metal: [1, .97, .835], film: .49, dispersion: .62, facetTint: .53 } as const;

export interface IconRegion {
  kind: 'attribute' | 'star' | 'rush-attribute' | 'rush-star';
  x: number;
  y: number;
  width: number;
  height: number;
  // Rush Duel 的星面与等级数字共用一组。只在与原图一致的像素上处理星面。
  image?: Uint8ClampedArray;
}

export interface SymbolSurface {
  mode: Rarity;
  width: number;
  height: number;
  map: Uint32Array;
  coverage: Uint8ClampedArray;
  tone: Uint8ClampedArray | null;
  table: Uint8ClampedArray;
  extraOffset: number;
}

interface Surface extends SymbolSurface {
  icons: Uint8ClampedArray;
  ground: Uint8ClampedArray;
}

const tau = 2 * Math.PI;
const spot = (x: number, width: number) => bell(cycle(x) / width);
const spectrum = new Float32Array(1024 * 3);
for (let i = 0; i < spectrum.length; i++) {
  spectrum[i] = .055 + .945 * (.5 + .5 * Math.cos(tau * (Math.floor(i / 3) / 1024 - i % 3 / 3))) ** 2;
}
const tone = (phase: number) => 3 * (Math.floor(phase * 1024) & 1023);

function white(data: Uint8ClampedArray, k: number, low: number, high: number) {
  return smooth(low, high, Math.min(data[k], data[k + 1], data[k + 2]));
}

// 将五个星尖折叠到朝上的扇区，按到斜边和中脊的距离分别计算亮度。
function starFace(u: number, v: number) {
  const step = tau / 5;
  const angle = Math.atan2(u, -v), sector = Math.round(angle / step) * step;
  const radius = Math.hypot(u, v);
  const x = Math.sin(angle - sector) * radius, y = Math.cos(angle - sector) * radius;
  const distance = (.825 - y) * .328 - .945 * Math.abs(x);
  const star = smooth(-.023, .023, distance);
  const side = (x > 0 ? 1 : -1) * Math.cos(sector);
  return {
    star,
    edge: bell(distance / .028) * smooth(.14, .265, radius),
    cut: clamp(.38 + .35 * side + .27 * Math.sin(sector)),
    crest: star * (.18 + .82 * bell(x / .037)) * smooth(.07, .34, radius),
    tip: bell((y - .714) / .086) * bell(x / .039),
    offset: .021 * (Math.sin(sector) - .32 * Math.cos(sector)) + .012 * side,
  };
}

const flat = { star: 0, edge: 0, cut: 0, crest: 0, tip: 0, offset: 0 };

function reflectionCell(x: number, y: number, attribute: boolean) {
  const gy = (y + 1.5) / (attribute ? 6.05 : 4.033);
  const gx = (x + 4.5) / (attribute ? 5.90 : 3.935) + Math.floor(gy) % 2 * .125;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  const a = noise(ix, iy, 155), b = noise(ix, iy, 370), c = noise(ix, iy, 197);
  const dx = gx - ix - .5 + .10 * (a - .5), dy = gy - iy - .5 + .12 * (b - .5);
  const d = Math.max(Math.abs(dx + .10 * dy), Math.abs(dy - .024 * dx), .72 * (Math.abs(dx) + Math.abs(dy)));
  const flake = (.065 + .935 * (1 - smooth(.28, .46, d))) * (dy > .14 * dx ? 1 : .58) * (.16 + .72 * smooth(.25, .91, c));
  return { a, b, flake };
}

function prepareRegion(box: IconRegion, order: number, start: number, surface: Surface) {
  const { width: w, height: h, icons, ground, map, coverage, table } = surface;
  const { mode } = surface;
  const golden = mode === 'gr', fine = mode === 'ser';
  const plain = mode === 'ur' || golden || mode === 'hr';
  const strength = golden || fine ? .76 : mode === 'hr' ? .62 : plain ? .65 : 1;
  const dispersion = golden ? .025 : plain ? .40 : 1;
  const metalTone = golden ? [1, .80, .26] : neutral.metal;
  const highlightTint = golden ? [1, .90, .42] : [1, 1, 1];
  const rushAttribute = box.kind === 'rush-attribute', rushStar = box.kind === 'rush-star';
  const attribute = box.kind === 'attribute' || rushAttribute;
  const cx = box.x + box.width / 2;
  // 超速决斗的星尖伸出底珠，上方留有 LEVEL 字样。
  const cy = box.y + (rushStar ? box.height * (141 / 245) : box.height / 2);
  const radius = rushStar ? box.width * .4 : rushAttribute ? box.width * .46 : box.width / 2 - 2;
  const mid = lightLane(cx / w, cy / h) - front;
  const center = mid - .006;
  const axis = lightAxis(w, h);
  const span = radius * axis.rate + .017;
  const neighbors = [-3 * w, -2 * w - 2, -2 * w + 2, -3, 3, 2 * w - 2, 2 * w + 2, 3 * w];
  const size = box.width * box.height;
  const source = new Uint32Array(size);
  const base = new Uint8ClampedArray(size * 4);
  // 初始化时缓存每个像素的相位和反射系数。帧循环只遍历有覆盖的像素，不创建逐像素对象。
  const field = () => new Float32Array(size);
  const ray = field(), echo = field(), beam = field();
  const hit = field(), hue = field(), tint = field(), flake = field(), fleckTint = field();
  const keep = field(), response = field(), intensity = field(), shine = field(), wet = field();
  const ring = field(), crown = field(), cheek = field(), edge = field(), tip = field();
  const warm = field(), facet = field(), scatter = field(), ghost = field(), colour = field();
  let count = 0;

  for (let y = box.y; y < box.y + box.height; y++) {
    for (let x = box.x; x < box.x + box.width; x++) {
      const pixel = y * w + x, k = 4 * pixel, alpha = icons[k + 3] / 255;
      if (!alpha || ((rushStar || rushAttribute) && alpha < 1)) continue;
      const u = (x + .5 - cx) / radius, v = (y + .5 - cy) / radius;
      const r = Math.hypot(u, v);
      if (rushAttribute && r > 1) continue;
      const face = attribute ? flat : rushStar ? starFace(u * .66, v * .66) : starFace(u + .004, v - .006);
      const { star, cut, crest, offset } = face;
      if (rushStar && box.image) {
        const j = ((y - box.y) * box.width + x - box.x) * 4;
        if (r > 1 && !star) continue;
        if (icons[k] !== box.image[j] || icons[k + 1] !== box.image[j + 1] || icons[k + 2] !== box.image[j + 2]) continue;
      }
      const p = count++;
      // 保留原膜层的切面索引和覆盖率，再把图标像素指向独立的表项。
      source[p] = map[pixel] * 4;
      base[4 * p] = ground[k];
      base[4 * p + 1] = ground[k + 1];
      base[4 * p + 2] = ground[k + 2];
      base[4 * p + 3] = coverage[pixel];
      map[pixel] = start + p;
      coverage[pixel] = 255;
      table[4 * (start + p) + 3] = 255;

      // 向白色笔画两侧留出柔和的过渡，避免高光吞掉属性字形。
      const letter = attribute ? white(icons, k, 162, 245) : 0;
      let guard = 0;
      if (attribute && r < .92) {
        for (const delta of neighbors) guard += white(icons, k + 4 * delta, 185, 246) / 8;
      }
      const band = bell((r - (attribute ? .908 : .919)) / (attribute ? .082 : .061));
      const rim = bell((r - (attribute ? .969 : .953)) / (attribute ? .022 : .023));
      const shoulder = bell((r - (attribute ? .812 : .871)) / (attribute ? .027 : .037));
      const lip = .84 * rim + .33 * band + .47 * shoulder;
      const film = clamp((fine ? .84 : plain ? .55 : neutral.film) * (1 - (fine ? .24 : .63) * star) - .08 * lip);
      keep[p] = alpha * clamp(1 - film + letter * (film - .018));
      response[p] = alpha * (1 - .96 * letter) * (1 - .52 * smooth(0, .45, guard)) * smooth(.05, .825, alpha);

      // 在光线方向和垂直方向上投影，球面弯曲光带，五角星斜面错开峰值。
      const along = axis.x * u + axis.y * v, across = axis.x * v - axis.y * u;
      const depth = Math.sqrt(Math.max(0, 1 - r * r));
      const bend = along * (.86 + .20 * r * r) + .115 * across * across + .038 * (1 - depth);
      const glow = bell((across + .22) / (attribute ? .59 : .68));
      const cell = reflectionCell(x, y, attribute);
      const grain = noise(x, y, 505) - .5;
      ray[p] = center + span * bend * (1 - .38 * star) + offset * star + .005 * (cell.a - .5);
      echo[p] = ray[p] + .139 + .022 * across - .044 * offset;
      beam[p] = center + .047 * along + .009 * across - .041 * depth;
      hit[p] = mid + (cell.a - .5) * .29 + .045 * along + .014 * across;
      hue[p] = .44 + along * .44 + .30 * across + .28 * cell.a + .24 * cell.b + .085 * order + .01 * grain;
      tint[p] = .56 + .13 * across + .035 * order + .07 * grain;
      flake[p] = plain ? 0 : cell.flake;
      fleckTint[p] = .92 + .13 * lip;
      intensity[p] = strength * gain * response[p] * (1 + .11 * grain) * (attribute ? .87 : .93);
      wet[p] = .52 + .38 * glow - .21 * clamp((r - .76) / .25);
      shine[p] = .245 + .38 * lip + .43 * crest + .56 * face.edge + star * (.52 + .35 * cut) + .17 * glow;
      ring[p] = lip + .16 * band;
      crown[p] = bell((r - (attribute ? .928 : .944)) / (attribute ? .039 : .027));
      cheek[p] = bell((across + .37 + .27 * along * along) / .22) * bell((r - .64) / .31);
      edge[p] = face.edge;
      tip[p] = face.tip;
      const slope = star * (.42 + .58 * cut);
      warm[p] = .85 * face.edge + .70 * crest + .25 * slope + .35 * lip;
      facet[p] = .34 * star * (.40 + .85 * cut);
      scatter[p] = .50 * (.49 + .28 * slope + .3 * lip);
      ghost[p] = (.26 + .15 * star) * wet[p];
      colour[p] = .73 + .27 * star;
    }
  }

  function illuminate(progress: number) {
    const wave = cycle(progress - mid);
    const slow = spot(wave, .169);
    const exposure = 1 - smooth(.05, .22, Math.abs(wave));
    for (let p = 0; p < count; p++) {
      // 主光单向扫过球面，星尖、边缘与细切面按各自的朝向受光。
      const a = cycle(ray[p] - progress);
      const big = bell(a / .052), line = bell(a / .0124), pin = bell(a / .0048);
      const bounce = spot(echo[p] - progress, .018);
      const split = bell((a - .020) / .012) + .72 * bell((a + .019) / .009);
      // 球面光带扫到外圈时与圆环相交，形成局部弧光。
      const lip = (.067 + .27 * big + 1.24 * line) * ring[p];
      const rim = (.18 + 1.12 * line + 1.49 * pin) * crown[p];
      const flecks = flake[p] * (.045 + .18 * slow + .125 * big + 1.30 * spot(hit[p] - progress, .034));
      const bevel = (.105 + .19 * slow) * warm[p];
      const sheen = (.128 * big + .52 * line + .63 * pin + .27 * bounce) * wet[p];
      const side = spot(beam[p] - progress, .009);
      const fringe = bell((a - .019) / .012) + .59 * bell((a + .023) / .009);
      const core = (.57 * line + .42 * bell(a / .0044) + .24 * bounce) * (attribute ? .86 : .66)
        + .93 * side * cheek[p];
      const highlight = (.10 + .71 * shine[p]) * sheen + .37 * lip + .31 * bevel + flecks * scatter[p]
        + .85 * tip[p] * big + .56 * rim + core * (attribute ? .36 : .18) + facet[p] * line;
      const polish = bevel + .057 * big + .07 * bounce + .24 * lip + .26 * edge[p] * line;
      const prism = (.12 * big + .34 * split) * (.30 + .61 * shine[p])
        + fleckTint[p] * flecks + .14 * lip + .17 * rim + core * .14;
      const spectrumIndex = tone(hue[p] + .15 * big - wave + .15 * line + .07 * split);
      const facetIndex = tone(tint[p] + a * 5);
      const flash = response[p] * (.15 * rim + .165 * core + .115 * tip[p] * line);
      const saturation = Math.min(.41, .62 * gain * response[p] * (prism + .29 * fringe) * neutral.dispersion)
        * colour[p] * dispersion * exposure;
      // 先还原原膜层覆盖后的颜色，再混入图标底色、金属高光和分色反射。
      const src = source[p], dest = 4 * (start + p);
      const opacity = Math.floor(table[src + 3] * base[4 * p + 3] / 255 + .5);
      for (let c = 0; c < 3; c++) {
        const pigment = base[4 * p + c];
        const coated = Math.floor((pigment * (255 - opacity) + table[src + c] * opacity) / 255 + .5);
        const background = coated + (pigment - coated) * keep[p];
        const metal = metalTone[c], facetColour = spectrum[facetIndex + c];
        const dye = .68 * spectrum[spectrumIndex + c] + .32 * facetColour;
        const primary = (.16 + .84 * dye) * neutral.dispersion + (1 - neutral.dispersion) * metal;
        const secondary = neutral.facetTint * facetColour + (1 - neutral.facetTint) * metal;
        const shape = highlight * (.66 + .34 * metal) + polish * metal
          + .76 * prism * primary + ghost[p] * fringe * secondary;
        const light = intensity[p] * shape;
        const gleam = exposure * clamp(1.09 * light / (1 + .76 * light) + flash);
        const reflected = background + (255 - background) * gleam * highlightTint[c];
        table[dest + c] = reflected * (1 - saturation * (1 - dye) * (1 - .87 * gleam));
      }
    }
  }

  return { count, illuminate };
}

/** 每个可见图标独立采样。播放时只写预留的颜色表，不读取画布，也不重建蒙版。 */
export function prepareIconLight(regions: IconRegion[], surface: Surface) {
  let start = surface.extraOffset;
  const lights = regions.map((region, i) => {
    const light = prepareRegion(region, i, start, surface);
    start += light.count;
    return light;
  });
  return (progress: number) => {
    for (const light of lights) light.illuminate(progress);
  };
}
