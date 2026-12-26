// 输入为已确认的本包 SVG，像素数据采用未预乘的 RGBA 排列。
// 此方法用于输出缩略图。需要高分辨率时可直接按目标尺寸渲染 SVG。
export function scaleFor(width, height) {
  const edge = Math.max(width, height);
  const pixels = width * height;
  // 细长的版权行和小上标也需要足够的垂直采样。
  if (edge <= 128 && pixels <= 4096) return 16;
  if (edge <= 320 && pixels <= 26000) return 8;
  if (edge <= 1080 && pixels <= 120000) return 4;
  if (edge <= 1800 && pixels <= 1700000) return 2;
  return 1;
}

export async function renderSmall(svg, width, height, renderRGBA, factor = scaleFor(width, height)) {
  if (![width, height, factor].every(v => Number.isSafeInteger(v) && v >= 1) || factor > 32 ||
      width * height * factor * factor > 16777216) throw new Error('请检查渲染尺寸和采样倍率');
  const w = width * factor, h = height * factor;
  const buffer = svg.replace(/^<svg[^>]+>/, outer => outer
    .replace(/width="[^"]+"/, 'width="' + w + '"')
    .replace(/height="[^"]+"/, 'height="' + h + '"')
    .replace(/\s+preserveAspectRatio="[^"]+"/, '')
    .replace(/>$/, ' preserveAspectRatio="none">'));
  const pixels = await renderRGBA(buffer, w, h);
  if (pixels?.length !== w * h * 4 || pixels.BYTES_PER_ELEMENT !== 1) {
    throw new Error('渲染器应返回非预乘的 RGBA 8 位数据');
  }
  if (factor === 1) return new Uint8ClampedArray(pixels);
  const out = new Uint8ClampedArray(width * height * 4);
  const n = factor * factor;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let a = 0, r = 0, g = 0, b = 0;
      for (let j = 0; j < factor; j++) {
        let k = ((y * factor + j) * w + x * factor) * 4;
        for (let i = 0; i < factor; i++, k += 4) {
          const alpha = pixels[k + 3];
          a += alpha;
          r += alpha * pixels[k];
          g += alpha * pixels[k + 1];
          b += alpha * pixels[k + 2];
        }
      }
      const offset = (y * width + x) * 4;
      out[offset + 3] = Math.round(a / n);
      if (out[offset + 3]) {
        out[offset] = Math.round(r / a);
        out[offset + 1] = Math.round(g / a);
        out[offset + 2] = Math.round(b / a);
      }
    }
  }
  return out;
}
