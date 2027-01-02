/** 日文效果正文的横向度量。字宽、字偶距和每隙附加量均按 1000u/em 表示。 */
export const jpParagraph = {
  shrink: 55,
  overflowShrink: 75, // 多段省行或整栏无解时的收紧上限。
  expand: 68,
  maxExpand: 90, // 灵摆上栏以及常规选行无解时，允许更短的行在效果编号前结束。
  clearance: 32,
  rubyGap: 0.5,
  rubyOverhang: 0.75, // 正文行边可借用的注音字身数，左右分别计算。
  center: 5, // 需要撑满的行共用这一字隙偏好，不预先加到字宽上。
  spread: 32,
  endingShrink: 3, // 原宽段落自然收尾时，每隙收紧的目标量。
  lineCost: 2,
  minScale: 0.70,
  scaleStep: 0.005,
  scaleThreshold: 0.98,
};

export interface JpParagraphOptions {
  /** 灵摆下栏的素材首段只保留间距，选行仍和其他正文段相同。 */
  material?: boolean | 'pendulum';
  pendulum?: boolean;
  shrink?: number;
}

export interface JpGlyph {
  char: string;
  width: number;
  pair: number;
  /** 同行时与前一字之间可再收紧的距离，已扣笔画的保护量。 */
  room: number;
  /** 与前一字之间的长音符修正，不计入候选行的宽度和收紧额度。 */
  longMark: number;
  fixed: boolean;
  trimStart: number;
  trimEnd: number;
}

interface Boundary {
  index: number;
  cost: number;
  section: boolean;
}

interface Candidate {
  to: number;
  gaps: number;
  fixed: number;
  flexible: number;
  room: number;
}

interface Step {
  from: number;
  adjustment: number;
}

const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });
const kana = /^[ァ-ヺー]$/u;
const han = /^\p{Script=Han}$/u;
const particle = /^[をはにのがとへでも]$/u;
const numbered = /^[①-⑳]$/u;
const epsilon = 1e-6;

// 只给禁则和注音允许的断点打分。分词结果从 UTF-16 坐标转换到可见字素边界。
function scoreBreaks(glyphs: JpGlyph[], cuts: number[], tightening: boolean): Boundary[] {
  const text = glyphs.map(g => g.char);
  const words = new Set(Array.from(segmenter.segment(text.join('')), part => part.index));
  let offset = 0;
  let index = 0;
  let inQuote = false;
  return cuts.map(j => {
    while (index < j) {
      const char = text[index++];
      offset += char.length;
      if (char === '「') inQuote = true;
      if (char === '」') inQuote = false;
    }
    if (!j || j === text.length) return { index: j, cost: 0, section: false };
    const a = text[j - 1];
    const b = text[j];
    const section = numbered.test(b) && text[j + 1] === '：';
    const suffix = text.slice(Math.max(0, j - 3), j).join('');
    let cost = 0;
    if (numbered.test(b)) cost = section ? -3 : 0;
    else if ('。、'.includes(a)) cost = -1.5;
    else if ('「『（：'.includes(a) || (/[０-９]/u.test(a) && '０１２３４５６７８９体枚種個度タ以下回つ倍年'.includes(b))) {
      cost = 12;
    } else if (!words.has(offset)) {
      // 较长片假名词可在长音、拨音附近换行。
      const long = 'ンー'.includes(a) && kana.test(text[j - 2]) && kana.test(b) && kana.test(text[j + 1]);
      const middle = /^[ァ-ヺー][ンー][ァ-ヺー]$/u.test(suffix) && kana.test(b) && kana.test(text[j + 1]);
      cost = long ? 0.6 : middle ? 1.2 : 11;
    } else if (tightening && /[にでと]/u.test(a) && /[はも]/u.test(b)) {
      // 为省行移动断点时，尽量保留「には」「でも」「とは」等连续助词。
      cost = 1.5;
    } else if (particle.test(a) || /(?:から|して|または|まで|その|この|場合|だけ|のみ|時に)$/u.test(suffix)) cost = -0.6;
    else if (particle.test(b)) cost = 0.6;
    else if (han.test(a) && han.test(b)) cost = 0.3;
    if (han.test(a) && kana.test(b)) cost -= 0.8;
    if (a === '」' || b === '「') cost -= 1.2;
    if (inQuote) cost += 0.8;
    if (/[そこ]の$/u.test(suffix)) cost += 0.6;
    return { index: j, cost, section };
  });
}

// 将字宽拆成原宽部分和随正文缩放的部分。每个候选行只量一次，之后所有倍率复用。
function measure(glyphs: JpGlyph[], cuts: number[], box: number, maxLines: number, expand: number, tightening = false) {
  const width = [0];
  const fixed = [0];
  const capacity = [0];
  let maxTrim = 0;
  let maxEnd = 0;
  for (const [i, g] of glyphs.entries()) {
    const pinned = g.fixed && glyphs[i - 1]?.fixed;
    width.push(width[i] + g.width + g.pair);
    fixed.push(fixed[i] + (g.fixed ? g.width : 0) + (pinned ? g.pair : 0));
    capacity.push(capacity[i] + g.room);
    maxEnd = Math.max(maxEnd, g.trimEnd);
    maxTrim = Math.max(maxTrim, g.pair + g.trimStart);
  }
  const n = glyphs.length;
  // 即使每行都用尽收紧额度和行边挤量仍然溢出，直接交回通用压缩。
  const maxWidth = tightening ? box : box / jpParagraph.minScale;
  if (width[n] - capacity[n] > maxLines * (maxWidth + maxTrim + maxEnd) + epsilon) return;
  const edges = scoreBreaks(glyphs, cuts, tightening);
  const minimum = width.map((value, i) => value - capacity[i]);
  const monotone = minimum.every((v, i) => i === 0 || v >= minimum[i - 1]);
  // 单独成行的半角空格同时处在两端，可扣的空白最多为它本身的宽度。
  const total = Math.max(0, width[n] - glyphs[0].trimStart - glyphs[n - 1].trimEnd);
  const rows = cuts.map((i, from) => {
    const options: Candidate[] = [];
    const first = glyphs[i];
    for (let to = from + 1; to < cuts.length; to++) {
      const j = cuts[to];
      const last = glyphs[j - 1];
      const gaps = j - i - 1;
      const natural = Math.max(0, width[j] - width[i] - first.pair - first.trimStart - last.trimEnd);
      const room = capacity[j] - capacity[i + 1];
      if (j !== n && natural + gaps * expand < box - epsilon) continue;
      if (natural - room > maxWidth + epsilon) {
        if (monotone && natural - room + last.trimEnd - maxEnd > maxWidth + epsilon) break;
        continue;
      }
      const pinned = fixed[j] - fixed[i]
        - (first.fixed && glyphs[i - 1]?.fixed ? first.pair : 0)
        - (first.fixed ? first.trimStart : 0) - (last.fixed ? last.trimEnd : 0);
      options.push({ to, gaps, room, fixed: pinned, flexible: natural - pinned });
    }
    return options;
  });
  return { edges, total, fixed: fixed[n], rows, box, expand };
}

type Measurement = NonNullable<ReturnType<typeof measure>>;

// 用行数和段内断点作为状态，先数值试排，最后一次回溯才写入行结果。
function search(m: Measurement, limit: number, scale: number, compact = false) {
  const dense = scale < 1;
  const end = m.edges.length - 1;
  let prev = new Float64Array(end + 1).fill(Infinity);
  prev[0] = 0;
  const back: Step[][] = [];
  let best = Infinity;
  let depth = 0;
  for (let line = 1; line <= limit; line++) {
    const next = new Float64Array(end + 1).fill(Infinity);
    const chosen: Step[] = [];
    for (let from = 0; from < end; from++) {
      if (!Number.isFinite(prev[from])) continue;
      for (const row of m.rows[from]) {
        const last = row.to === end;
        if (last && (dense || compact) && line !== limit) continue;
        if (!last && line === limit) continue;
        const diff = m.box - row.flexible * scale - row.fixed;
        const fill = !last || dense;
        if (diff < -row.room * scale - epsilon) continue;
        if (fill && diff > m.expand * row.gaps * scale + epsilon) continue;
        const adjustment = fill ? diff : Math.min(0, diff);
        const delta = adjustment / Math.max(1, row.gaps) / scale;
        const edge = m.edges[row.to];
        const section = edge.section ? (compact ? 1.5 : dense || from === 0 ? -1 : 0) : 0;
        const penalty = (edge.cost + section) * (dense ? 0.65 : 1);
        const target = fill ? jpParagraph.center : 0;
        const cost = prev[from] + jpParagraph.lineCost + penalty + ((delta - target) / jpParagraph.spread) ** 2;
        if (cost >= next[row.to]) continue;
        next[row.to] = cost;
        // 末行微调只用于回溯落字，不改变断点评分。已有更大的收紧量时沿用原值。
        const ending = fill ? adjustment : Math.min(adjustment, -Math.min(row.room, row.gaps * jpParagraph.endingShrink));
        chosen[row.to] = { from, adjustment: ending };
      }
    }
    if (!chosen.length) break;
    back.push(chosen);
    if (next[end] < best) {
      best = next[end];
      depth = line;
    }
    prev = next;
  }
  if (!depth) return;
  const lines = [];
  let to = end;
  for (let i = depth - 1; i >= 0; i--) {
    const { from, adjustment } = back[i][to];
    const edge = m.edges[to];
    lines.push({ start: m.edges[from].index, end: edge.index, adjustment });
    to = from;
  }
  return { lines: lines.reverse(), scale, score: best };
}

export function planJpParagraph(
  glyphs: JpGlyph[], cuts: number[], box: number, maxLines: number, expand = jpParagraph.expand,
) {
  if (!glyphs.length || maxLines < 1) return;
  const m = measure(glyphs, cuts, box, maxLines, expand);
  if (!m) return;
  const capacity = (maxLines * box - m.fixed) / Math.max(epsilon, m.total - m.fixed);
  const normal = search(m, maxLines, 1);
  if (normal && capacity >= jpParagraph.scaleThreshold) return normal;
  let best: ReturnType<typeof search>;
  const steps = Math.round((1 - jpParagraph.minScale) / jpParagraph.scaleStep);
  for (let step = 1; step <= steps; step++) {
    const scale = Number((1 - step * jpParagraph.scaleStep).toFixed(6));
    const plan = search(m, maxLines, scale);
    if (plan && (!best || plan.score < best.score)) best = plan;
  }
  return best ?? normal;
}

// 保持字形原宽，只比较指定行数的断点。复用同一份测量结果试排不同的行数。
export function* tightJpParagraphs(glyphs: JpGlyph[], cuts: number[], box: number, min: number, max: number, expand: number) {
  const m = measure(glyphs, cuts, box, max, expand, true);
  for (let n = max; n >= min; n--) {
    yield { count: n, plan: m && search(m, n, 1, true) };
  }
}

// 先给长音符两侧留出各自的间距，再分摊剩余宽差。收紧额度始终以原始字距为准。
function shareGaps(glyphs: JpGlyph[], start: number, end: number, adjustment: number, scale: number, marks: boolean) {
  const count = end - start - 1;
  const gaps = new Array<number>(count).fill(0);
  if (marks) {
    for (let i = 0; i < count; i++) {
      const g = glyphs[start + i + 1];
      if (!g.longMark) continue;
      gaps[i] = Math.max(-g.room, g.longMark) * scale;
      adjustment -= gaps[i];
    }
  }
  if (adjustment >= 0) {
    for (let i = 0; i < count; i++) gaps[i] += adjustment / count;
    return gaps;
  }
  let left = -adjustment;
  let remaining = count;
  const limits = glyphs.slice(start + 1, end).map((g, index) => ({ index, room: g.room * scale + gaps[index] }));
  limits.sort((a, b) => a.room - b.room);
  for (const { index, room } of limits) {
    const amount = Math.min(room, left / remaining);
    gaps[index] -= amount;
    left -= amount;
    remaining--;
  }
  return gaps;
}

/** 行首尾的空格保留原有分配，避免调整长音符时移动首末可见字。 */
export function distributeJpGaps(glyphs: JpGlyph[], start: number, end: number, adjustment: number, scale: number) {
  if (end - start < 2) return [];
  let first = start;
  let last = end;
  while (first < last && /^\s+$/u.test(glyphs[first].char)) first++;
  while (last > first && /^\s+$/u.test(glyphs[last - 1].char)) last--;
  if (first === start && last === end) return shareGaps(glyphs, start, end, adjustment, scale, true);
  const gaps = shareGaps(glyphs, start, end, adjustment, scale, false);
  const count = last - first - 1;
  if (count > 1 && glyphs.slice(first + 1, last).some(g => g.longMark)) {
    const offset = first - start;
    const inner = gaps.slice(offset, offset + count).reduce((sum, gap) => sum + gap, 0);
    gaps.splice(offset, count, ...shareGaps(glyphs, first, last, inner, scale, true));
  }
  return gaps;
}
