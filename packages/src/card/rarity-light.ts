import { cosine, noise } from './foil-math.ts';

/** 镭射膜的固定切面与入射光。距离以卡面设计坐标表示，时间以一次单向循环表示。 */
export const ocgRarities = ['dt', 'ur', 'gr', 'hr', 'ser', 'gser', 'pser'] as const;
export const rushRarities = ['sr', 'rr', 'pser'] as const;
export type Rarity = typeof ocgRarities[number] | typeof rushRarities[number];

export const gain = 0.85;
export const front = 0.387;
const tau = 2 * Math.PI;
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const cycle = (x: number) => x - Math.floor(x + .5);
// 归一化距离超过 4 后光强低于 1/65536。
const profile = new Float32Array(16385);
for (let i = 0; i < profile.length; i++) profile[i] = 2 ** -((i / 4096) ** 2);
const spot = (x: number, width: number) => profile[Math.min(16384, Math.floor(Math.abs(cycle(x)) * 4096 / width + .5))];
// 图标在同一张强度表中按 1/1024 采样。
export const iconProfile = (x: number) => profile[4 * Math.min(4096, Math.floor(Math.abs(x) * 1024 + .5))];

export function lightLane(u: number, v: number) {
  return .525 * u + .32 * v + .06 + .012 * (v - .56) ** 2;
}

export function smooth(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function spectrum(t: number) {
  const c = .5 + .5 * cosine(tau * t);
  return .035 + .965 * c * c;
}

// 每个切面按凹槽、斜面和亮面分档。逐帧只重算各档的颜色，不再扫描原画或计算切面形状。
const facet = [0, .36, .76, 1, 1, 1];
const ridge = [0, .28, .14, .34, 1, 1];
const grain = facet.map((f, j) => (.18 + .82 * f) * (.28 + .72 * ridge[j]));
const relief = facet.map((f, j) => (.45 + .55 * f) * (.44 + .56 * ridge[j]));
const shades = 12;

// 金属边始终有底色。纵横切面只改变反射色和亮度，背光处也不会露出深蓝卡边。
function illuminateRim(table: Uint8ClampedArray, offset: number, mode: Rarity, phase: number,
  hue: number, cut: number, shine: number) {
  const silver = mode === 'pser';
  const angle = hue + phase;
  const shineLine = spot(angle + .36, .085);
  const r = spectrum(angle), g = spectrum(angle - 1 / 3), b = spectrum(angle + 1 / 3);
  const flash = spot(phase + .39 * (cut - .5), .053);
  for (let j = 0; j < shades; j++) {
    const k = offset + j * 4;
    const face = j / (shades - 1) - .5;
    if (mode === 'gr') {
      const value = .5 + shine + .5 * face;
      const base = clamp(1.18 * value), hot = .62 * smooth(.68, 1, value);
      table[k] = 255 * ((.36 + .78 * base) * (1 - hot) + hot);
      table[k + 1] = 255 * ((.17 + .68 * base) * (1 - hot) + .99 * hot);
      table[k + 2] = 255 * ((.023 + .107 * base) * (1 - hot) + .79 * hot);
    } else {
      const light = 118 * shine + gain * (34 * (cut - .5) + 36 * shineLine + 54 * flash) + 115 * face;
      const tint = gain * (silver ? 1 : .75) * (42 + 24 * cut + 65 * flash) * (1 - .6 * Math.abs(face));
      table[k] = (silver ? 177 : 219) + .92 * light + tint * (r - .41);
      table[k + 1] = (silver ? 185 : 158) + light + tint * (g - .41);
      table[k + 2] = (silver ? 196 : 56) + (silver ? .86 : 1.32) * light + tint * (b - .41);
    }
    table[k + 3] = 255;
  }
}

export function makeFilm(mode: Rarity, width: number, height: number, extraEntries = 0) {
  const full = mode === 'pser', dots = mode === 'dt';
  const secret = full || mode === 'ser' || mode === 'gser';
  const gold = mode === 'gr' || mode === 'gser';
  const pitchX = dots ? 20.7 : secret ? 11.8 : 8;
  const pitchY = dots ? 22.2 : secret ? 12.1 : 8;
  const cols = Math.ceil((width + 4) / pitchX) + 2;
  const rows = Math.ceil((height + 1) / pitchY);
  const count = secret || dots ? facet.length : mode === 'rr' ? 9 : mode === 'hr' ? 2 : 1;
  const stride = count + (gold || full ? shades : 0);
  // 图标的独立高光放在表尾，仍由同一次 CPU 或 WebGL 查色合成。
  const columns = cols * stride;
  const extraOffset = columns * rows;
  const table = new Uint8ClampedArray(columns * (rows + Math.ceil(extraEntries / columns)) * 4);
  const cells = Array.from({ length: cols * rows }, (_, i) => {
    const x = i % cols - 1, y = Math.floor(i / cols);
    const u = (x + .5) * pitchX / width, v = (y + .5) * pitchY / height;
    const a = noise(x, y, 13), b = noise(x, y, 31), c = noise(x, y, 97);
    const block = noise(x >> 2, Math.floor(y / 3), 73);
    const vx = cycle(2.84 * u + .228), vy = cycle(3.86 * v + .265);
    const vertical = spot(vx - .047, .030) + .79 * spot(vx + .047, .020) + .38 * spot(vx, .098);
    const horizontal = spot(vy - .042, .029) + .80 * spot(vy + .039, .019) + .36 * spot(vy, .086);
    const hue = .072 * (c - .5) + .067 * (block - .5);
    return {
      u, v, a, b, c, block, vertical, horizontal,
      rimHue: 7.1 * u + 10.4 * v + .11 * cosine(tau * (2.8 * u + 3.4 * v)) + .18 * c + .13 * block,
      lane: lightLane(u, v),
      across: .42 + 1.13 * u + .33 * v - 1.42 * vy + hue,
      down: .08 + .37 * u + 1.22 * v + 1.54 * vx + hue,
      glint: .76 + 1.12 * u + .57 * v + hue + .42 * (a - .5),
      mix: smooth(-.45, .45, vertical - horizontal),
      fleck: smooth(.32, .94, b),
      dot: smooth(.45, .62, a * .59 + .41 * block),
      used: false,
      rim: false,
    };
  });

  function index(x: number, y: number, rim: boolean, slope: number) {
    const qy = (y + 1) / pitchY;
    const row = Math.floor(qy);
    const qx = (x + 4) / pitchX + ((row % 2) - .5) * (dots ? .36 : .125);
    const col = Math.floor(qx);
    const i = row * cols + col + 1;
    const cell = cells[i];
    const base = i * stride;
    if (rim && (gold || full)) {
      cell.rim = true;
      // 长短两组细槽交错，避免整条边框呈现等大的棋盘块。
      const lines = secret ? .13 * cosine(tau * x / 11.8) + .09 * cosine(tau * y / 12.1)
        + .10 * cosine(tau * (x / 5.9 + .26 * cell.b)) + .065 * cosine(tau * (y / 6.05 + .32 * cell.a)) : 0;
      const tooth = noise(x >> 1, y >> 1, 225) - .5;
      return base + count + Math.round(clamp(.5 + slope + lines + .24 * tooth) * (shades - 1));
    }
    cell.used = true;
    if (mode === 'rr') return base + Math.round(8 * clamp(.5 + .85 * slope));
    if (!secret && !dots) return base;
    const dx = qx - col - .5 + (cell.b - .5) * .118;
    const dy = qy - row - .5 + (cell.c - .5) * .118;
    const rx = Math.abs(dx + .087 * dy), ry = Math.abs(dy - .066 * dx);
    const d = dots ? Math.sqrt(rx * rx + ry * ry) * 1.31 : Math.max(rx, ry, .68 * (rx + ry));
    if (d > .377) return base;
    if (d > .339) return base + 1;
    if (d > .292) return base + 2;
    if ((full ? ry : rx) > .198) return base + 3;
    return base + (dy > .24 * dx ? 5 : 4);
  }

  const pearl = new Float64Array(3), ray = new Float64Array(3), glint = new Float64Array(3);
  const cross = new Float64Array(3), film = new Float64Array(3);
  // 在各个切面的中心采样同一束光。光斑只向右下方推进，跨周期无需重新生成随机数。
  function illuminate(progress: number) {
    const t = (progress + front) % 1;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (!cell.used && !cell.rim) continue;
      const { u, v, a, c, block } = cell;
      const phase = cell.lane - t;
      const body = spot(phase, .153), strip = spot(phase - .008, .048);
      const echo = spot(phase + .117, .063), fall = spot(phase + .198, .124);
      const sheen = .104 * strip + .032 * body + .041 * echo;
      const offset = i * stride * 4;
      if (cell.rim) {
        const shine = gain * (.22 * body + .15 * strip - .11 * fall);
        illuminateRim(table, offset + count * 4, mode, phase, cell.rimHue, c, shine);
        if (!cell.used) continue;
      }
      if (mode === 'hr') {
        // 第一档给卡框镀薄光，第二档的蓝银色乘以各像素的全息底版明度。
        table[offset] = 223;
        table[offset + 1] = 239;
        table[offset + 2] = 255;
        table[offset + 3] = 255 * gain * (.086 * body + .11 * strip + sheen);
        const glow = .55 + gain * (.32 * body + .07 * echo + .09 * strip);
        table[offset + 4] = 255 * glow * (.43 + .32 * body);
        table[offset + 5] = 255 * glow * (.65 + .25 * body);
        table[offset + 6] = 255 * glow * (.90 + .08 * body);
        continue;
      }

      const hit = spot(phase + .48 * (a - .5) + .18 * (block - .5), .043);
      const extra = spot(phase + .125 + .27 * (c - .5), .026);
      const grid = full ? Math.min(1.8,
        cell.vertical * (.095 + .905 * spot(phase + .035, .184))
        + cell.horizontal * (.071 + .929 * spot(phase - .026, .172))) : 0;
      const flash = cell.fleck * (.026 + .11 * body + 1.24 * hit + .58 * extra);
      const smoothFoil = .71 * (.40 * body + .27 * strip + .09 * echo);
      const hue = .34 + 1.24 * u + .43 * v - t + .17 * body;
      const tint = .18 + 1.13 * u + 1.53 * v - t;
      for (let channel = 0; channel < 3; channel++) {
        const shift = channel === 0 ? 0 : channel === 1 ? -1 / 3 : 1 / 3;
        pearl[channel] = channel === 0 ? 1 - .17 * u : channel === 1 ? .965 - .015 * u : .89 + .11 * u;
        ray[channel] = spectrum(hue + shift);
        if (secret || dots) glint[channel] = spectrum(cell.glint - t + shift);
        if (full) cross[channel] = spectrum(cell.down - t + shift) * cell.mix + spectrum(cell.across - t + shift) * (1 - cell.mix);
        if (!full && !dots) film[channel] = spectrum(tint + shift) * (.87 - .25 * strip) + pearl[channel] * (.13 + .25 * strip);
      }
      // 同一切面的反射系数由三个色道共用。一次求出各光源的权重，再混合成透明膜。
      for (let j = 0; j < count; j++) {
        let alpha = sheen, soft = sheen * .83, light = sheen * .17;
        let lattice = 0, sparkle = 0, white = 0, rainbow = 0;
        if (dots) {
          const patch = cell.dot * facet[j] * (.045 + .38 * body + .33 * hit + .28 * extra);
          sparkle = patch * .73;
          soft += patch * .27;
          alpha += patch;
        } else if (secret) {
          lattice = grid * relief[j] * 1.10 * (.80 + .40 * block);
          const spark = flash * facet[j] * (j === 5 ? 1.15 : .73);
          const silk = (.016 + .39 * body + .15 * strip) * grain[j] * (.19 + 1.1 * block) * (full ? 1 : 1.66);
          const base = .117 * body + silk;
          white = spark * (.12 + .20 * hit);
          sparkle = spark - white;
          soft += base * .32;
          light += base * .68;
          alpha += .055 + .10 * fall + .048 * (1 - grain[j]) + .71 * base + .86 * (lattice + spark);
          if (mode === 'gser') {
            rainbow = .42 * smoothFoil;
            alpha += .36 * smoothFoil;
          }
        } else {
          const amount = mode === 'rr' ? .53 : 1;
          alpha += amount * (.10 * fall + .052 * (1 - body) + .83 * smoothFoil);
          rainbow = amount * smoothFoil;
          if (mode === 'rr') {
            const glaze = (.24 + .74 * body + .18 * strip) * ((j - 4) / 6.8);
            soft += Math.max(0, glaze) * .63;
            alpha += Math.abs(glaze) * .68;
          }
        }
        const k = offset + j * 4, scale = 255 / Math.max(.0001, alpha);
        for (let n = 0; n < 3; n++) {
          table[k + n] = scale * (soft * pearl[n] + light * ray[n] + lattice * cross[n]
            + sparkle * glint[n] + rainbow * film[n] + white);
        }
        table[k + 3] = 255 * gain * alpha;
      }
    }
  }

  return { index, illuminate, table, columns, extraOffset };
}
