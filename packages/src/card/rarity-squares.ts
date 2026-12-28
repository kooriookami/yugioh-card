import { Canvas } from 'leafer-unified';
import { noise } from './foil-math.ts';
import { ambientLight, cycle, filmLight, filmWhite, front, gain, lightAxis, lightLane, makeSpectrum, spot, textureLight } from './rarity-math.ts';

const spectrum = makeSpectrum(2.18);
const color = (key: number, neutral: number, alpha = 1) => {
  const channel = (s: number) => Math.round(255 * (neutral + (1 - neutral) * spectrum(key + s)));
  return `rgba(${channel(0)},${channel(-1 / 3)},${channel(1 / 3)},${alpha})`;
};

// 方块边长随光位连续变化，直接绘制矢量轮廓并复用静态透明度蒙版。
export function prepareSquares(canvas: Canvas, w: number, h: number, coverage: Uint8ClampedArray) {
  const ctx = canvas.context;
  const mask = new Canvas({ width: w, height: h, pixelRatio: 1 });
  const image = mask.context.createImageData(w, h);
  for (let i = 0; i < coverage.length; i++) image.data[i * 4 + 3] = coverage[i];
  mask.context.putImageData(image, 0, 0);
  const pitch = w / 8.02;
  const axis = lightAxis(w, h);
  const cells: { x: number; y: number; lane: number; tint: number; tilt: number; strength: number }[] = [];
  for (let row = -1; row < Math.ceil(h / pitch) + 1; row++) {
    for (let col = -1; col < 9; col++) {
      const x = (col + 0.49) * pitch,
        y = (row + 0.39) * pitch;
      const u = x / w,
        v = y / h;
      const lane = lightLane(u, v);
      cells.push({
        x,
        y,
        lane,
        tint: 0.28 + 0.191 * col + 0.167 * row - 3 * lane,
        tilt: 0.5 + 0.5 * u - 0.5 * v,
        strength: 0.8 + 0.2 * noise(col, row, 54),
      });
    }
  }

  function paint(t: number) {
    const phase = (t + front) % 1;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'round';
    for (const box of cells) {
      const { x, y } = box;
      const d = cycle(box.lane - phase);
      const core = spot(d, 0.08), beam = filmLight(d);
      const key = box.tint + 3 * d + 0.125 * core;
      const f = .34 + .43 * spot(d, .095) + .21 * beam;
      const r = pitch * f * 0.5;
      // 沿整卡光轴逐段取样，光柱可以只扫亮一条边或一个角。
      const half = r * (axis.x + axis.y), span = half * axis.rate;
      const dx = axis.x * half, dy = axis.y * half;
      const edge = ctx.createLinearGradient(x - dx, y - dy, x + dx, y + dy);
      const line = ctx.createLinearGradient(x - dx, y - dy, x + dx, y + dy);
      const ambient = ctx.createLinearGradient(x - dx, y - dy, x + dx, y + dy);
      const steps = Math.ceil(2 * span * 256);
      for (let i = 0; i <= steps; i++) {
        const p = i / steps, phase = d + (2 * p - 1) * span;
        const lit = textureLight(phase);
        const intensity = .008 + .98 * lit;
        edge.addColorStop(p, color(key + (p - .5) * .27 * f, .081 + .073 * lit, intensity));
        line.addColorStop(p, `rgba(255,255,255,${intensity})`);
        ambient.addColorStop(p, `rgba(230,245,235,${ambientLight(phase)})`);
      }
      ctx.strokeStyle = edge;
      ctx.fillStyle = edge;
      const strength = gain * box.strength;
      ctx.globalAlpha = gain * (0.026 * core + 0.015 * beam);
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      ctx.globalAlpha = strength * 0.115;
      ctx.lineWidth = 10.6;
      ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
      ctx.globalAlpha = strength;
      ctx.lineWidth = 4.55;
      ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
      ctx.globalAlpha = strength * 0.5;
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = line;
      ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
      // 环境光只勾勒轮廓，角上的闪点由主光和漫反射驱动。
      ctx.strokeStyle = ambient;
      ctx.globalAlpha = box.strength;
      ctx.lineWidth = 4.8;
      ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
      for (const dir of [-1, 1]) {
        const glow = textureLight(d + dir * span);
        if (glow < 0.011) continue;
        const sx = x + dir * r,
          sy = y + dir * r,
          dx = dir * pitch * (0.083 + 0.238 * glow),
          dy = dx * (0.83 + 0.075 * box.tilt);
        const tip = ctx.createLinearGradient(sx, sy, sx - dx, sy - dy);
        tip.addColorStop(0, color(key + dir * 0.11, 0.98));
        tip.addColorStop(0.4, color(key + dir * 0.079, 0.36));
        tip.addColorStop(0.85, color(key + dir * 0.063, 0.12));
        tip.addColorStop(1, 'rgba(224,247,250,0)');
        ctx.fillStyle = tip;
        ctx.globalAlpha = glow * 0.97 * gain;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - dx * 0.76, sy - dy * 0.41);
        ctx.lineTo(sx - dx, sy - dy);
        ctx.lineTo(sx - dx * 0.54, sy - dy * 0.79);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 将主光在设计坐标中的斜率投影到渐变轴，避免逐帧读回整张画布。
    const light = ctx.createLinearGradient(0, 0, axis.x / axis.rate, axis.y / axis.rate);
    const steps = 256;
    for (let i = 0; i <= steps; i++) {
      const d = i / steps + lightLane(0, 0) - phase;
      const shine = gain * (0.038 * spot(d, 0.096) + 0.093 * filmLight(d) + filmWhite(d));
      light.addColorStop(i / steps, `rgba(239,247,254,${shine})`);
    }
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask.context.canvas, 0, 0);
    ctx.restore();
    canvas.paint();
  }
  return { paint, destroy: () => mask.destroy() };
}
