import { smooth } from './rarity-math.ts';

// 原画不带压纹版。用高反差轮廓的局部密度估计主体，再由同色像素投票，
// 让无纹理的亮面也能跟随相邻的线稿。仅在准备卡图时计算一次。
export function artworkSubject(pixels: Uint8ClampedArray, stride: number, x: number, y: number,
  width: number, height: number): Uint8Array {
  const radius = Math.max(1, Math.round(Math.min(width, height) * .011));
  const dx = radius * 4, dy = dx * stride;
  const light = (k: number) => (pixels[k] + pixels[k + 1] * 2 + pixels[k + 2]) / 4;
  const pitch = width + 1;
  const integral = new Float32Array(pitch * (height + 1));
  let edges = 0;
  for (let j = 0; j < height; j++) {
    let row = 0;
    for (let i = 0, k = 4 * ((y + j) * stride + x); i < width; i++, k += 4) {
      const l = light(k);
      const a = i + radius < width && pixels[k + dx + 3] ? Math.abs(light(k + dx) - l) : 0;
      const b = j + radius < height && pixels[k + dy + 3] ? Math.abs(light(k + dy) - l) : 0;
      const contrast = Math.max(a, b) - 78;
      if (pixels[k + 3] && contrast > 0) {
        row += contrast;
        edges++;
      }
      integral[(j + 1) * pitch + i + 1] = integral[j * pitch + i + 1] + row;
    }
  }

  // 按 RGB 各三位统计。平涂或低对比的插画改用边缘色分布，单色图保留整幅底纹。
  const bin = (k: number) => (pixels[k] >> 5) * 64 + (pixels[k + 1] >> 5) * 8 + (pixels[k + 2] >> 5);
  const score = new Float32Array(512), count = new Uint32Array(512);
  const mask = new Uint8Array(width * height);
  const mean = integral[integral.length - 1] / mask.length;
  const flat = mean < 2 || edges < .06 * mask.length;
  const span = radius * 3;
  const rim = 1 - Math.max(0, width - 2 * span) * Math.max(0, height - 2 * span) / mask.length;
  for (let j = 0; j < height; j++) {
    const top = Math.max(0, j - span), bottom = Math.min(height, j + span + 1);
    for (let i = 0, k = 4 * ((y + j) * stride + x); i < width; i++, k += 4) {
      if (!pixels[k + 3]) continue;
      const id = bin(k);
      count[id]++;
      if (flat) {
        if (Math.min(i, j, width - 1 - i, height - 1 - j) < span) score[id]++;
        continue;
      }
      const left = Math.max(0, i - span), right = Math.min(width, i + span + 1);
      const contrast = integral[bottom * pitch + right] - integral[bottom * pitch + left]
        - integral[top * pitch + right] + integral[top * pitch + left];
      const density = smooth(.4, 1.2, contrast / ((bottom - top) * (right - left) * mean));
      score[id] += density;
      mask[j * width + i] = Math.round(255 * density);
    }
  }

  for (let j = 0; j < height; j++) {
    for (let i = 0, k = 4 * ((y + j) * stride + x); i < width; i++, k += 4) {
      if (!pixels[k + 3]) continue;
      const id = bin(k), p = j * width + i;
      const share = score[id] / count[id];
      const coverage = flat ? 1 - smooth(.1, .95, share / rim)
        : smooth(.32, .64, .84 * share + .16 * mask[p] / 255);
      mask[p] = Math.round(255 * coverage);
    }
  }
  if (flat) return mask;
  // 去掉单像素的孤立高光，保留轮廓的抗锯齿边缘和透明孔洞。
  const result = mask.slice();
  for (let j = 1; j < height - 1; j++) {
    for (let i = 1, p = j * width + 1; i < width - 1; i++, p++) {
      if (!pixels[((y + j) * stride + x + i) * 4 + 3]) continue;
      let sum = 0;
      for (let k = p - width; k <= p + width; k += width) sum += mask[k - 1] + mask[k] + mask[k + 1];
      result[p] = Math.round(255 * smooth(.25, .75, sum / (9 * 255)));
    }
  }
  return result;
}
