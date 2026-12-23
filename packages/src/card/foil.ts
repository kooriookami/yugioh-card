export const foilFinishes = ['silver', 'gold', 'silver-prism', 'gold-prism', 'red-prism'] as const;
export type Foil = typeof foilFinishes[number];

const tau = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ramp = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};

// 固定在卡面坐标上的切面。方向只影响反射，不移动纹理或重新随机取样。
function noise(x: number, y: number, seed: number) {
  let h = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495) ^ seed;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tile(x: number, y: number, seed: number, feather: number) {
  const u = Math.floor(x), v = Math.floor(y);
  const fx = ramp((x - u - 0.5) / feather + 0.5);
  const fy = ramp((y - v - 0.5) / feather + 0.5);
  return mix(
    mix(noise(u, v, seed), noise(u + 1, v, seed), fx),
    mix(noise(u, v + 1, seed), noise(u + 1, v + 1, seed), fx),
    fy,
  );
}

function outline(alpha: Uint8Array, width: number, scale: number, radius: number) {
  const rim = new Float32Array(alpha.length);
  const reach = Math.ceil(radius * scale + 0.5);
  const offsets: [number, number][] = [];
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      const weight = clamp(0.5 + radius * scale - Math.hypot(x, y));
      if (weight) offsets.push([x + y * width, weight]);
    }
  }
  // 字形四周已留出压边宽度。半透明边缘内侧的实心像素也必须向外扩张。
  for (let i = 0; i < alpha.length; i++) {
    if (!alpha[i]) continue;
    const a = alpha[i] / 255;
    for (const [delta, weight] of offsets) {
      if (a * weight > rim[i + delta]) rim[i + delta] = a * weight;
    }
  }
  return rim;
}

interface FoilMask {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** 将母字蒙版原位转换成透明箔层。预计算压边和微表面，只在有笔画的像素上重新着色。 */
export function prepareFoil(mask: FoilMask, scale: number, left: number, top: number, pale: boolean) {
  const { width, height, data } = mask;
  const alpha = new Uint8Array(width * height);
  let count = 0;
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = data[i * 4 + 3];
    if (alpha[i]) count++;
  }
  const rim = outline(alpha, width, scale, 2.18);
  const bevel = Math.max(1, Math.round(scale * 0.86));
  const under = Math.round(0.57 * scale) * width;
  const positions = new Uint32Array(count);
  const stride = 12;
  const fields = new Float32Array(count * stride);
  for (let i = 0, p = 0; i < alpha.length; i++) {
    const lip = rim[i], shadow = rim[i - under] || 0;
    if (!alpha[i] && !lip && !shadow) continue;
    const k = i * 4;
    const depth = lip * 0.62 + (1 - 0.62 * lip) * shadow * 0.50;
    // 母字盖在深色压边之上。保留合成后的 alpha，卡框、插画均交给 Leafer 混合。
    const a = alpha[i] / 255;
    const opacity = a + (1 - a) * depth;
    data[k] = 13;
    data[k + 1] = 16;
    data[k + 2] = 19;
    data[k + 3] = opacity * 255;
    if (!a) continue;

    const slope = (offset: number) => ((alpha[i + offset] - alpha[i - offset]) * 0.78
      + (alpha[i + 2 * offset] - alpha[i - 2 * offset]) * 0.22) / 255;
    const x = left + ((i % width) + 0.5) / scale;
    const y = top + (Math.floor(i / width) + 0.5) / scale;
    const u = (x + 0.024 * y) / 5.1 + 0.48 * tile(x / 13, y / 6.8, 5, 1);
    const v = (y - 0.014 * x) / 4.35 + 0.39 * tile(x / 8.6, y / 20, 8, 1);
    const bigX = (x + 0.07 * y) / 8.9;
    const bigY = (y - 0.029 * x) / 6.3 + 0.22 * tile(x / 14, y / 20, 153, 1);
    const fine = tile(x / 2.23, y / 1.5, 72, 0.79);
    const chip = tile(x / 3.6 + y * 0.036, y / 2.75, 102, 0.72);
    const j = p * stride;
    positions[p++] = k;
    fields[j] = (x - 0.94 * y) * 0.0097;
    fields[j + 1] = (y - 24) * 0.065 - 0.42;
    fields[j + 2] = slope(bevel);
    fields[j + 3] = slope(bevel * width);
    fields[j + 4] = tile(u, v, 13, 0.66);
    fields[j + 5] = ramp((0.95 - tile(u, v, 789, 0.64) + 0.38 * (chip - 0.5)) * 1.34);
    fields[j + 6] = (tile(u - 0.05, v + 0.1, 159, 0.52) + 0.1) * tau;
    fields[j + 7] = tile(bigX, bigY, 7331, 0.19);
    fields[j + 8] = fine - 0.5;
    fields[j + 9] = noise(Math.floor(x * 1.5), Math.floor(y * 1.5), 807) - 0.5;
    fields[j + 10] = chip;
    fields[j + 11] = a / opacity;
  }

  return function illuminate(mode: Foil, progress: number, strength = 1) {
    // 空间频率决定光带的形状。时间相位只减去整圈的整数倍，让光带单向移动并无缝衔接。
    const angle = progress * tau;
    const plain = mode === 'silver' || mode === 'gold';
    const gold = mode === 'gold' || mode === 'gold-prism';
    const red = mode === 'red-prism';
    // 红、金底色会压低反射亮度，保留更多暗部细节，并给闪点更高的峰值。
    const shadowDepth = red ? 12 : gold ? 18 : 24;
    const flashGain = red ? 92 : gold ? 72 : 32;
    for (let p = 0, j = 0; p < positions.length; p++, j += stride) {
      const k = positions[p];
      const nx = fields[j + 2], ny = fields[j + 3];
      const fine = fields[j + 8], grain = fields[j + 9];
      const edge = nx * 0.36 + ny * 0.84;
      const rise = Math.min(1, Math.abs(nx) + Math.abs(ny));
      const phase = fields[j];
      const reflection = Math.cos(phase - angle);
      const shine = (1 + reflection) * 0.5;
      const env = fields[j + 1] - 0.43 * reflection;
      const high = Math.sin(env * 0.97 - 0.65 - angle);
      const band = env - 1.74 - angle;
      const focus = Math.max(0, Math.cos(band));
      const narrow = focus ** 8;
      const low = Math.max(0, Math.cos(env - 3.92 - angle)) ** 3;
      let lum, hue, amp;
      if (plain) {
        // 连续的银箔或金箔反光。
        lum = 173 + 41 * high + 44 * narrow - 67 * low + 44 * (shine - 0.32)
          + 28 * Math.cos(phase * 2.35 - 2 * angle) + 86 * edge + 9 * rise + 9 * grain + 6 * fine;
        hue = 3.72 + 3.25 * shine * shine;
        amp = gold ? 0 : 6.5 + 5 * (1 - shine);
      } else {
        const t = fields[j + 4], colored = fields[j + 5], d = fields[j + 7], chip = fields[j + 10];
        // 宽光带跨字连续移动。暗部压低零散反光，让亮带和后方的阴影连成一片。
        const lit = focus * focus;
        const scatter = mix(1, 0.22 + 0.48 * lit, strength);
        const sweep = 24 * high - 34 * low + 22 * (shine - 0.5) - shadowDepth;
        // 切面朝向决定闪光的先后，只有主光带扫到时才出现短促的彩色高光。
        const offset = (t - 0.5) * 1.6 + (d - 0.5) * 0.65;
        const flash = strength && lit ? lit * Math.max(0, Math.cos(band + offset)) ** 20 : 0;
        const spec = Math.cos(t * tau + phase * 0.33 - angle);
        const glint = Math.cos(d * tau + phase * 1.19 - angle);
        const bright = Math.max(0, spec) ** 9;
        const spectrum = fields[j + 6] - angle + 0.29 * Math.sin(phase * 1.6 - 2 * angle);
        hue = spectrum - 0.61 * Math.sin(2 * (spectrum - 0.61)) + 0.55 * fine;
        amp = 3 + colored * (20 + 34 * t) * (0.8 + 0.4 * spec) + 35 * chip ** 8;
        const speckle = 16 * (d - 0.5) + 19 * fine + 9 * grain + 19 * (chip - 0.5)
          + (16 * spec + 24 * bright) * scatter;
        lum = 217 + 12 * high + 18 * narrow - 36 * low + 13 * (shine - 0.5)
          + 1.13 * speckle + 10 * glint * scatter - 0.34 * amp + edge * 39 + 4 * rise;
        if (red || gold) {
          amp *= red ? 0.22 : 0.45;
          lum += -36 + (21 * glint + Math.max(0, glint) ** 12 * 32) * scatter + speckle * 0.59 + 18 * edge;
        }
        lum += strength * (sweep + flashGain * flash);
        amp *= mix(1, 0.8 + 0.58 * lit + flash, strength);
      }
      if (pale) lum -= 19 * (1 - rise);
      const hot = clamp((lum - 207) / 91);
      let r = lum, g = lum, b = lum;
      if (gold) {
        const warm = plain ? 0 : 0.28;
        r = lum * 1.19 + 9;
        g = lum * (0.88 + 0.09 * hot + warm * 0.12);
        b = lum * (0.28 + 0.53 * hot * hot + warm * 0.58);
      } else if (red) {
        r = lum * 1.03 + 11;
        g = lum * (0.075 + 0.32 * hot * hot);
        b = lum * (0.14 + 0.42 * hot * hot);
      }
      const h1 = amp * Math.cos(hue), h2 = 0.8660254 * amp * Math.sin(hue);
      const coverage = fields[j + 11];
      data[k] = mix(13, Math.min(255, Math.max(0, r + h1)), coverage);
      data[k + 1] = mix(16, Math.min(255, Math.max(0, g - 0.5 * h1 + h2)), coverage);
      data[k + 2] = mix(19, Math.min(255, Math.max(0, b - 0.5 * h1 - h2)), coverage);
    }
  };
}
