// 在同一小块纸面上取样，避免把某颗磨砂微粒的亮度当作整条光柱的强度。
export function samplePaper(canvas, x, y) {
  const pixels = canvas.context.getImageData(x - 20, y - 20, 40, 40).data;
  const alpha = pixels.filter((_, i) => i % 4 === 3).sort();
  const mean = alpha.reduce((total, value) => total + value, 0) / alpha.length;
  const contrast = alpha[alpha.length * .9] - alpha[alpha.length * .1];
  return { mean, contrast, peak: alpha.at(-1) };
}

// 主光处平均反射约 13.5%，颗粒的局部峰值约 20%，且亮暗两端都有足够多的采样点。
export function hasMattePeak({ mean, contrast, peak }) {
  return Math.abs(mean - 255 * .135) <= 1.5 && contrast >= 14 && contrast <= 22 && peak >= 50 && peak <= 51;
}
