import type { GlyphMeasurements } from '../glyph-metrics.ts';
import type { RubyLayout } from './types.ts';
import { textGraphemes } from '../breaking/text-graphemes.ts';

/** 从首字原点到末字墨迹。字组内部位置已经包含留白和字偶距，组间只再计一次。 */
export function measureJpTitle(rubies: RubyLayout[], metrics: GlyphMeasurements, em: number, width: number) {
  const first = rubies[0];
  const last = rubies.at(-1);
  if (!first || !last) return;
  const a = textGraphemes(first.text)[0];
  const b = textGraphemes(last.text).at(-1);
  if (!a || !b || Array.from(a).length !== 1 || Array.from(b).length !== 1) return;
  const start = metrics.getMeasurement(a);
  const end = metrics.getMeasurement(b);
  if (!start || !end) return;
  const unit = em / metrics.units;
  const origin = first.bodyRun?.segments[0].node?.x ?? 0;
  const left = origin + (start.left >= metrics.units / 2 ? start.left * unit : 0);
  const tail = last.bodyRun?.segments.at(-1);
  // 连续原生文字（如编号）以引擎实测宽度为准，保留其内部塑形。
  const advance = tail?.metric ? end.advance * unit : tail?.nativeWidth ?? last.originalWidth;
  const right = (tail?.node?.x ?? 0) + advance - end.right * unit;
  const trimEnd = last.originalWidth - right;
  const total = rubies.reduce((sum, ruby) => sum + ruby.originalWidth + (ruby.pairGapEm ?? 0) * em, 0);
  const span = total - left - trimEnd;
  if (!(span > 0 && Number.isFinite(span))) return;
  const scale = Math.min(1, width / span);
  return { scale, left: left * scale, trimEnd: trimEnd * scale };
}
