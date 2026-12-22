/** 日文效果正文的横向度量。字宽、字偶距和每隙附加量均按 1024u/em 表示。 */
export const jpParagraph = {
  // 在 1172px 的框内，标称 38px 的正文约能排 32140u。纵向行高仍按原字号计算。
  emRatio: 1172 * 1024 / (32140 * 38),
  shrink: 55,
  overflowShrink: 75, // 多段正文合计超高时，只给需要省行的段落更多收紧空间。
  expand: 68,
  pendulumExpand: 90, // 灵摆栏较窄，允许短行在效果编号前结束。
  clearance: 32,
  rubyGap: 0.5,
  rubyOverhang: 0.75, // 正文行边可借用的注音字身数，左右分别计算。
  normalCenter: 10,
  shortCenter: 12,
  denseCenter: 5,
  afterMaterialCenter: -8,
  spread: 32,
  denseSpread: 30,
  lineCost: 2,
  minScale: 0.70,
  scaleStep: 0.005,
  scaleThreshold: 0.98,
  compactOverflow: 0.025, // 自然宽度超出整行容量不超过 2.5% 时，尝试收回短末行。
};

export interface JpParagraphOptions {
  material?: boolean;
  pendulum?: boolean;
  shrink?: number;
}

export interface JpGlyph {
  char: string;
  width: number;
  pair: number;
  /** 同行时与前一字之间可再收紧的距离，已扣笔画和注音的保护量。 */
  room: number;
  fixed: boolean;
  trimStart: number;
  trimEnd: number;
}

interface Boundary {
  index: number;
  cost: number;
  section: boolean;
  inside: boolean;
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
    if (!j || j === text.length) return { index: j, cost: 0, section: false, inside: false };
    const a = text[j - 1];
    const b = text[j];
    const section = numbered.test(b) && text[j + 1] === '：';
    const suffix = text.slice(Math.max(0, j - 3), j).join('');
    let cost = 0;
    let inside = false;
    if (numbered.test(b)) cost = section ? -3 : 0;
    else if ('。、'.includes(a)) cost = -1.5;
    else if ('「『（：'.includes(a) || (/[０-９]/u.test(a) && '０１２３４５６７８９体枚種個度タ以下回つ倍年'.includes(b))) {
      cost = 12;
      inside = true;
    } else if (!words.has(offset)) {
      inside = true;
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
    return { index: j, cost, inside, section };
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
  const total = width[n] - glyphs[0].trimStart - glyphs[n - 1].trimEnd;
  const rows = cuts.map((i, from) => {
    const options: Candidate[] = [];
    const first = glyphs[i];
    for (let to = from + 1; to < cuts.length; to++) {
      const j = cuts[to];
      const last = glyphs[j - 1];
      const gaps = j - i - 1;
      const natural = width[j] - width[i] - first.pair - first.trimStart - last.trimEnd;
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
function search(m: Measurement, limit: number, scale: number, center: number, compact = false) {
  const dense = scale < 1;
  const end = m.edges.length - 1;
  const spread = dense ? jpParagraph.denseSpread : jpParagraph.spread;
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
        const prefer = !dense && !compact && (from === 0 || m.total < 4 * m.box) ? jpParagraph.shortCenter : center;
        const cost = prev[from] + jpParagraph.lineCost + penalty + ((delta - (fill ? prefer : 0)) / spread) ** 2;
        if (cost >= next[row.to]) continue;
        next[row.to] = cost;
        chosen[row.to] = { from, adjustment };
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
    lines.push({ start: m.edges[from].index, end: edge.index, adjustment, inside: edge.inside });
    to = from;
  }
  return { lines: lines.reverse(), scale, score: best };
}

export function planJpParagraph(
  glyphs: JpGlyph[], cuts: number[], box: number, maxLines: number, afterMaterial: boolean, expand = jpParagraph.expand,
) {
  if (!glyphs.length || maxLines < 1) return;
  const m = measure(glyphs, cuts, box, maxLines, expand);
  if (!m) return;
  const capacity = (maxLines * box - m.fixed) / Math.max(epsilon, m.total - m.fixed);
  const normal = search(m, maxLines, 1, jpParagraph.normalCenter);
  if (normal && capacity >= jpParagraph.scaleThreshold) {
    const whole = Math.floor(m.total / box);
    if (whole >= 1 && whole < normal.lines.length && m.total <= whole * box * (1 + jpParagraph.compactOverflow)) {
      const shorter = search(m, whole, 1, jpParagraph.normalCenter, true);
      if (shorter && !shorter.lines.some(line => line.inside)) return shorter;
    }
    return normal;
  }
  const center = afterMaterial ? jpParagraph.afterMaterialCenter : jpParagraph.denseCenter;
  let best: ReturnType<typeof search>;
  const steps = Math.round((1 - jpParagraph.minScale) / jpParagraph.scaleStep);
  for (let step = 1; step <= steps; step++) {
    const scale = Number((1 - step * jpParagraph.scaleStep).toFixed(6));
    const plan = search(m, maxLines, scale, center);
    if (plan && (!best || plan.score < best.score)) best = plan;
  }
  return best ?? normal;
}

// 保持字形原宽，只比较指定行数的断点。复用同一份测量结果试排不同的行数。
export function* tightJpParagraphs(glyphs: JpGlyph[], cuts: number[], box: number, min: number, max: number) {
  const m = measure(glyphs, cuts, box, max, jpParagraph.expand, true);
  for (let n = max; n >= min; n--) {
    yield { count: n, plan: m && search(m, n, 1, jpParagraph.normalCenter, true) };
  }
}

/** 个别字缝先达到下限时，把剩余宽差分给其他字缝。 */
export function distributeJpGaps(glyphs: JpGlyph[], start: number, end: number, adjustment: number, scale: number) {
  const count = end - start - 1;
  if (!count) return [];
  const gaps = new Array<number>(count).fill(0);
  if (adjustment >= 0) return gaps.fill(adjustment / count);
  let left = -adjustment;
  let remaining = count;
  const limits = glyphs.slice(start + 1, end).map((g, index) => ({ index, room: g.room * scale }));
  limits.sort((a, b) => a.room - b.room);
  for (const { index, room } of limits) {
    const amount = Math.min(room, left / remaining);
    gaps[index] = -amount;
    left -= amount;
    remaining--;
  }
  return gaps;
}
