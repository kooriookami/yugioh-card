// 在原尺寸纸面上同时检查局部亮度和相邻像素的变化，避免预览缩放掩盖噪点。
export function samplePaper(canvas, x, y) {
  const size = 40, stride = size * 4;
  const pixels = canvas.context.getImageData(x - size / 2, y - size / 2, size, size).data;
  let sum = 0, low = 255, peak = 0, step = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    const value = pixels[i];
    sum += value;
    low = Math.min(low, value);
    peak = Math.max(peak, value);
    if (i % stride > 3) step = Math.max(step, Math.abs(value - pixels[i - 4]));
    if (i >= stride) step = Math.max(step, Math.abs(value - pixels[i - stride]));
  }
  return { mean: sum / (size * size), low, peak, step };
}

// 峰值 13.5%，整块样区应接近同一亮度，仅容许渐变与 8 位量化带来的微小变化。
export function hasSmoothPeak({ mean, low, peak, step }) {
  return Math.abs(mean - 255 * .135) <= 1 && low >= 33 && peak <= 35 && step <= 1;
}
