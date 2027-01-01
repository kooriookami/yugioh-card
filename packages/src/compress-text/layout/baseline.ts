import type { GlyphMeasurements } from '../glyph-metrics.ts';
import type { TextItem } from './types.ts';

export const defaultLineHeightRatio = 1.15;

// Leafer Text 的字母基线位于行框中心下方 0.35 em。
export const baseline = (size: number, pitch = size * defaultLineHeightRatio) => pitch / 2 + size * 0.35;

function descentEm(metrics: GlyphMeasurements, text: string) {
  let depth = -Infinity;
  for (const character of text) {
    const box = metrics.getMeasurement(character)?.glyph.bbox;
    if (box && Number.isFinite(box.minY)) depth = Math.max(depth, -box.minY);
  }
  return Number.isFinite(depth) ? Math.max(0, depth) / metrics.units : undefined;
}

export function measureBaselines(metrics: GlyphMeasurements, clearance: number) {
  // 用各字体覆盖的下伸字母、数字和标点估算常规行。整套字体的最低点可能来自制表线。
  const descent = descentEm(metrics, 'Qy0123456789()（）①。');
  if (descent === undefined) return null;
  return {
    // 将末基线的约束等价换成完整行框的高度预算，换小字号时沿用同一份 em 度量。
    heightLimit(height: number, size: number, pitch: number, allowTightening = false) {
      const limit = height - clearance - baseline(size, pitch) - descent * size + pitch;
      if (!allowTightening || pitch <= size || limit < pitch) return limit;
      // 再排一行会有 n 个行间隙。最多临时借用能由 fitLastLine 收回的底部净空。
      const gaps = Math.floor(limit / pitch);
      return limit + Math.min(clearance, gaps * (pitch - size));
    },
    // 排完只核对末行。若有深下伸字形，保留首基线和断点，母字和注音一起均摊偏差。
    fitLastLine(items: TextItem[], line: number, height: number, size: number, pitch: number, strokeWidth: number) {
      if (line < 1) return;
      const room = height - clearance - baseline(size, pitch) - line * pitch;
      const stroke = Math.max(0, strokeWidth) / 2;
      if (room >= size + stroke) return;
      let depth = 0;
      for (const { ruby } of items) {
        if (ruby.line === line) depth = Math.max(depth, descentEm(metrics, ruby.text) ?? 0);
      }
      // 只动行间余白，不能为了异常字形或大描边让相邻字身叠在一起。
      const step = Math.min(pitch - size, (depth * size + stroke - room) / line);
      if (step <= 0) return;
      for (const { ruby, rt } of items) {
        if (ruby.line <= 0) continue;
        const delta = ruby.line * step;
        ruby.rubyNode.y = ruby.rubyNode.y! - delta;
        if (rt.rtNode) rt.rtNode.y = rt.rtNode.y! - delta;
      }
    },
  };
}
