// 校验图谱目录。可选参数为运行时资源目录，例如 src/assets/yugioh-card。
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makePlan, compose, presets, placementOf, sharedIconPlan, sharedIconReader } from './compose.mjs';
import { runtimePath } from './integration.mjs';

const base = new URL('../', import.meta.url);
function assetUrl(path) {
  if (!/^[A-Za-z0-9_./-]+$/.test(path) || path.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error('异常文件名 ' + path);
  }
  return new URL(path, base);
}
const sha256 = data => createHash('sha256').update(data).digest('hex');
const readData = name => readFile(assetUrl('data/' + name), 'utf8');
const readJson = async name => JSON.parse(await readData(name + '.json'));

async function listSvg() {
  const root = fileURLToPath(base);
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries.filter(entry => /\.svg$/i.test(entry.name)).map(entry => {
    const path = relative(root, join(entry.parentPath, entry.name)).split(sep).join('/');
    assert.ok(entry.isFile(), '需要独立的 SVG 文件 ' + path);
    return path;
  });
}

const m = await readJson('manifest');
const all = [...m.assets, ...m.additional].sort((a, b) => a.id - b.id);
const byId = new Map(all.map(v => [v.id, v]));
const fileIds = new Map(all.map(t => [t.path, t.id]));
assert.equal(all.length, 448);
assert.equal(m.assets.length, 193);
assert.deepEqual(all.map(t => t.id), all.map((_, i) => i + 1), '素材编号应从 1 开始且连续');
assert.equal(fileIds.size, all.length, '素材路径重复');
assert.deepEqual((await listSvg()).sort(), [...fileIds.keys()].sort(), '图谱目录和清单的 SVG 路径不符');
const targets = new Map();
const counts = {};
for (const asset of all) {
  const target = runtimePath(asset.path);
  if (!target) continue;
  assert.match(target, /^[\w-]+\/image\/[\w-]+\.svg$/);
  assert.ok(!targets.has(target), '运行时路径重复 ' + target);
  targets.set(target, asset.path);
  counts[asset.family] = (counts[asset.family] ?? 0) + 1;
}
assert.deepEqual(counts, { '现代 OCG': 98, '灵摆': 7, '第 2 期': 31, 'Rush Duel': 39, '可组合卡背': 9, '场地中心卡': 26 });
for (const key of ['normal', 'effect', 'ritual', 'fusion', 'spell', 'trap']) {
  assert.equal(targets.get('rush-duel/image/card-' + key + '.svg'), 'frames/rush/' + key + '.svg');
  assert.ok(!targets.has('rush-duel/image/card-mask-' + key + '.svg'));
}
console.log('资源接入', targets.size, '条独立目标路径，参考素材', all.length - targets.size, '件');
const files = new Map();
for (const { path, bytes, sha256: expected } of all) {
  const data = await readFile(assetUrl(path));
  assert.equal(data.length, bytes, '字节数不符 ' + path);
  assert.equal(sha256(data), expected, 'SHA-256 不符 ' + path);
  files.set(path, data.toString('utf8'));
}
const doc = path => {
  assert.ok(files.get(path), '未找到 ' + path);
  return files.get(path);
};
const samples = {
  ...await readJson('compositions'),
  ...await readJson('extra-plans'),
};
assert.equal(Object.keys(samples).length, 43, '整卡实例数不符');

const runtimeRoot = process.argv[2];
if (runtimeRoot) {
  const paths = [];
  for (const group of new Set([...targets.keys()].map(path => path.split('/')[0]))) {
    const dir = group + '/image/';
    for (const file of await readdir(join(runtimeRoot, dir))) paths.push(dir + file);
  }
  assert.deepEqual(paths.sort(), [...targets.keys()].sort(), '运行时目录与选材清单不一致');
  for (const [target, path] of targets) {
    const data = await readFile(join(runtimeRoot, target));
    assert.equal(sha256(data), sha256(doc(path)), '请执行 pnpm atlas:sync --write 同步 ' + target);
  }
  console.log('运行时 SVG 与图谱逐件一致', targets.size);
}

// 展示顺序随图谱调整，验证按源文件定位，不能按编号推算相邻部件。
const idOf = path => {
  assert.ok(fileIds.has(path), '缺少素材 ' + path);
  return fileIds.get(path);
};
const image = folder => key => idOf('assets/' + folder + '/image/' + key + '.svg');
const modern = image('yugioh');
const series2 = image('yugioh-series-2');
const rush = image('rush-duel');
const back = image('yugioh-back');
const field = image('field-center');
const layerId = key => idOf('layers/' + key + '.svg');
const frameIds = (family, keys) => keys.map(key => idOf('frames/' + family + '/' + key + '.svg'));
const attributes = ['dark', 'divine', 'earth', 'fire', 'light', 'spell', 'trap', 'water', 'wind'];
const level = modern('level');
const rank = modern('rank');
const secondLevel = series2('level');
const stars = [level, rank, secondLevel];

// 只向重建器提供独立源件。衍生成品仅作为逐字节核对的目标。
const dependencies = new Map();
const sourceFiles = new Map();
for (const id of Object.keys(m.reuse.rules)) assert.ok(byId.has(Number(id)), '复用规则无对应素材 ' + id);
for (const { id, path } of all) {
  const rule = m.reuse.rules[id];
  const plan = sharedIconPlan(m, id);
  assert.ok(!(rule && plan), '重复的重建方式 ' + path);
  if (rule || plan) {
    const refs = rule ? rule.refs : plan.layers.map(layer => layer.id);
    assert.ok(refs.length, '复用源为空 ' + path);
    dependencies.set(id, refs);
  } else {
    sourceFiles.set(path, doc(path));
  }
}
assert.equal(sourceFiles.size, 227);
assert.equal(dependencies.size, 221);
const rebuild = sharedIconReader(m, path => {
  assert.ok(sourceFiles.has(path), '重建器尝试直接读取衍生成品 ' + path);
  return sourceFiles.get(path);
});
const roots = new Map();
function visit(id, stack = []) {
  assert.ok(byId.has(id) && !stack.includes(id), '复用依赖无效 ' + [...stack, id].join(' → '));
  if (!roots.has(id)) {
    const refs = dependencies.get(id);
    roots.set(id, refs ? new Set(refs.flatMap(n => [...visit(n, [...stack, id])])) : new Set([id]));
  }
  return roots.get(id);
}
for (const rec of all) visit(rec.id);

// 索引每行一条记录。坐标、文字等字段可能含逗号或双引号。
async function readCsv(name) {
  const [header, ...lines] = (await readData(name + '.csv')).trimEnd().split(/\r?\n/);
  const columns = header.split(',').length;
  return lines.map((line, i) => {
    const field = /(?:"((?:[^"]|"")*)"|([^",]*)),/y;
    const row = [];
    while (field.lastIndex <= line.length) {
      const match = field.exec(line + ',');
      assert.ok(match, name + '.csv 引号错误，行 ' + (i + 2));
      row.push(match[1]?.replaceAll('""', '"') ?? match[2]);
    }
    assert.equal(row.length, columns, name + '.csv 列数错误，行 ' + (i + 2));
    return row;
  });
}

async function checkIndex(name, records, check) {
  const rows = await readCsv(name);
  assert.equal(rows.length, records.length, name + '.csv 行数不符');
  rows.forEach((row, i) => {
    const label = name + '.csv 行 ' + (i + 2);
    const expect = (start, ...values) => {
      assert.deepEqual(row.slice(start, start + values.length), values.map(v => String(v ?? '')), label);
    };
    check(records[i], expect, row, label);
  });
}

await checkIndex('grid-index', all, (t, expect) => {
  const font = t.faces.join(' / ') || (t.state === 'PSD 形状' ? t.fit : '');
  expect(0, t.id, t.name, t.path, t.family, t.category, t.bytes, t.new.join(', '),
    t.newBox?.join(', '), t.aa.join(', '), t.texts.join(' ｜ '), font, t.sha256);
});
await checkIndex('positions', m.assets, (t, expect) => {
  expect(0, t.id, t.family, t.name, t.category, t.original, t.path, t.variant, ...t.old, ...t.new, ...t.delta);
  expect(22, t.instances);
});
await checkIndex('additional', m.additional, (t, expect, row, label) => {
  expect(0, t.id, t.category, t.family, t.name, ...t.new);
  assert.deepEqual(row[8].split(',').map(Number), t.viewBox, label);
  expect(9, t.path);
});
await checkIndex('variants', m.variants, (t, expect) => {
  const { family, name } = byId.get(t.id);
  expect(0, t.id, family, name, t.variant, t.lang, t.layout, t.slot, ...t.old, ...t.new, ...t.delta);
});
const componentRows = Object.entries(m.components).flatMap(([id, plan]) =>
  plan.layers.map((layer, index) => ({ owner: byId.get(Number(id)), plan, layer, index })));
await checkIndex('components', componentRows, ({ owner, plan, layer, index }, expect, row, label) => {
  expect(0, owner.id, owner.name, owner.path, plan.w, plan.h);
  assert.deepEqual(row[5].split(',').map(Number), plan.outerView ?? [0, 0, plan.w, plan.h], label);
  assert.deepEqual(row[6].split(',').map(Number), plan.contentMatrix ?? [1, 0, 0, 1, 0, 0], label);
  expect(7, index + 1, layer.role, layer.id, layer.path, layer.x, layer.y, layer.w, layer.h);
  assert.deepEqual(row[15].split(',').map(Number), layer.view, label);
});
await checkIndex('reuse', all, (t, expect, row, label) => {
  const refs = dependencies.get(t.id);
  const op = m.reuse.rules[t.id]?.op ?? (refs ? 'icon' : 'source');
  expect(0, t.id, t.family, t.name, m.reuse.labels[op], refs?.join(' / '));
  assert.deepEqual(new Set(row[5].split(' / ').map(Number)), roots.get(t.id), label);
  expect(8, t.new[2], t.new[3]);
  expect(12, t.path, t.sha256);
});
await checkIndex('render-checks', all, (t, expect) => {
  expect(0, t.id, t.path, t.name, t.new[2], t.new[3], t.bytes);
  expect(17, t.sha256);
});
await checkIndex('surface-audit', all, (t, expect) => {
  expect(0, t.id, t.family, t.name, t.path);
  expect(8, t.sha256);
});
await checkIndex('svg-audit', all, (t, expect) => {
  expect(0, t.id, t.name, t.family, t.path);
  expect(9, t.sha256);
});
console.log('已核对网格、位置、变体、分层、复用和渲染索引。');

for (const key of ['continuous', 'counter', 'equip', 'field', 'quick-play', 'ritual']) {
  const [a, b, r] = [modern, series2, rush].map(get => byId.get(get('icon-' + key)));
  assert.equal(new Set([a.path, b.path, r.path]).size, 3);
  assert.equal(b.instances, 0);
  assert.deepEqual(b.new, [...m.standard.anchors.series2.symbol, 88, 88]);
  for (const row of [b, r]) assert.deepEqual(m.reuse.rules[row.id].refs, [a.id]);
  assert.deepEqual([a.new[2], b.new[2], r.new[2]], [72, 88, 60]);
  assert.deepEqual(a.viewBox, b.viewBox);
  assert.deepEqual(r.viewBox, [-1, -1, 74, 74]);
}

function checkSvg(body, name) {
  const first = body.match(/^<svg\b[^>]*>/)?.[0];
  assert.ok(first && body.trimEnd().endsWith('</svg>'), '根结点 ' + name);
  assert.ok(!/<(?:image|feImage|text|script|foreignObject|style|iframe|font)\b|data:|@import|<!ENTITY|(?:\s|:)href="(?!#)|url\((?!#)/i.test(body), '外部资源或非路径字形 ' + name);
  const ids = Array.from(body.matchAll(/\sid="([^"]+)"/g), m => m[1]);
  const known = new Set(ids);
  assert.equal(known.size, ids.length, '重复 ID ' + name);
  for (const match of body.matchAll(/(?:href="#|url\(#)([^")]+)/g)) {
    assert.ok(known.has(match[1]), '引用缺失 ' + match[1] + ' / ' + name);
  }
  return first;
}

for (const t of all) {
  const s = doc(t.path);
  if (dependencies.has(t.id)) assert.equal(sha256(await rebuild(t.path)), t.sha256, '重建内容与独立成品不符 ' + t.path);
  const tag = checkSvg(s, t.path);
  assert.equal(Buffer.byteLength(s), t.bytes, t.path);
  assert.equal(Number(tag.match(/\swidth="([^"]+)"/)[1]), t.new[2], t.path);
  assert.equal(Number(tag.match(/\sheight="([^"]+)"/)[1]), t.new[3], t.path);
  assert.deepEqual(tag.match(/\sviewBox="([^"]+)"/)[1].split(/[ ,]+/).map(Number), t.viewBox, t.path);
}
console.log('已从', sourceFiles.size, '份源件还原', dependencies.size, '份成品，逐件比对通过。');
console.log('已核对', all.length, '件 SVG 的路径、字节数、SHA-256、尺寸、视口和内部引用。');

const keys = new Set();
for (const v of [...m.assets, ...m.variants]) {
  assert.ok(byId.has(v.id));
  const key = v.id + '-' + v.variant;
  if (!v.path) {
    assert.ok(!keys.has(key), '重复条件 ' + key);
    keys.add(key);
  }
  for (let i = 0; i < 4; i++) {
    if (v.old[i] == null) {
      assert.ok(i < 2 && v.delta[i] == null && v.new[i] == null && v.path, key);
    } else {
      assert.ok(Number.isInteger(v.new[i]) && Math.abs(v.new[i] - v.old[i] - v.delta[i]) < 1e-5, key);
    }
  }
}
console.log('已核对', m.assets.length, '件主素材和', keys.size, '条条件坐标');

for (const key of Object.keys(presets)) assert.deepEqual(makePlan(m, key), samples[key], key);
const components = Object.entries(m.components);
for (const [id, plan] of components) {
  const record = byId.get(Number(id));
  assert.deepEqual([plan.w, plan.h], record.new.slice(2), '组合外框 ' + id);
}
for (const [name, plan] of [...components, ...Object.entries(samples)]) {
  assert.ok(plan.layers.length, name);
  for (const layer of plan.layers) {
    const rec = byId.get(layer.id);
    assert.equal(rec.path, layer.path, name);
    assert.deepEqual(rec.viewBox, layer.view, name);
    assert.ok([layer.x, layer.y, layer.w, layer.h].every(Number.isFinite), name);
  }
  checkSvg(await compose(plan, doc), name);
}
console.log('已复合', components.length, '件分层图标和', Object.keys(samples).length, '套样例，通过。');

// 同一位置只按统一锚点换算。灵摆与现代 OCG 共用各语种版权行的位置。
const anchor = m.standard.anchors;
const position = a => [a.x, a.y, a.w, a.h];
const center = a => [a.x + a.w / 2, a.y + a.h / 2];
for (const r of all) {
  assert.deepEqual(placementOf(m, r), r.new, '主表锚点 ' + r.id);
  if (r.original) assert.equal(r.instances, m.variants.filter(v => v.id === r.id).length);
}
for (const v of m.variants) {
  assert.deepEqual(placementOf(m, byId.get(v.id), v), v.new, v.id + ' ' + v.variant);
  assert.ok(!v.variant.includes('pendulum'), '不按灵摆划分落点');
}
const [px, py, pw, ph] = m.standard.paper;
assert.deepEqual(anchor.sealBottomRight, [px + pw, py + ph]);
for (const r of all.filter(a => a.category === '防伪贴')) {
  assert.deepEqual(r.new, [px + pw - 70, py + ph - 70, 70, 70]);
}
for (const name of ['stars12', 'stars13']) {
  const row = anchor.modern[name];
  assert.equal(row.length, Number(name.slice(5)));
  for (const [i, x] of row.entries()) {
    assert.ok(Number.isInteger(x) && (!i || x > row[i - 1]));
    assert.equal(x + row.at(-1 - i), m.standard.card[0]);
  }
}
const byPath = new Map(all.map(r => [r.path, r]));
assert.deepEqual(makePlan(m, { ...presets.spell, stamp: '25th' }), samples['stamp-25th']);
assert.deepEqual(makePlan(m, {
  family: 'modern', frame: 'effect', att: 'dark', lang: 'jp', count: 10, copy: 'jp', seal: 3, stamp: '10000',
}), samples['stamp-10000']);
for (const stamp of ['20th', '25th', '10000']) {
  const rec = byId.get(modern('stamp-' + stamp));
  const sample = samples[stamp === '20th' ? 'all-arrows' : 'stamp-' + stamp];
  for (const preset of [presets.normal, presets.pendulum]) {
    const plan = makePlan(m, { ...preset, stamp });
    assert.equal(plan.layers[1].id, rec.id);
    assert.equal(plan.layers[1].blend, 'multiply');
    assert.deepEqual(plan.layers[1], sample.layers[1]);
    assert.match(await compose(plan, doc), /mix-blend-mode:multiply/);
  }
}
for (const [name, plan] of Object.entries(samples)) {
  for (const l of plan.layers) {
    const r = byPath.get(l.path);
    const v = l.key && m.variants.find(t => t.id === r.id && t.variant === l.key);
    if (l.key) assert.ok(v, '失效条件 ' + name + ' ' + l.key);
    assert.deepEqual(position(l), placementOf(m, r, v), '落点 ' + name + ' ' + l.path);
  }
}
for (const lang of ['sc', 'tc', 'jp', 'en', 'kr', 'astral', 'de']) {
  for (const att of lang === 'de' ? ['dark'] : ['dark', 'light', 'earth', 'wind', 'divine', 'fire', 'water']) {
    for (const frame of ['effect', 'xyz']) {
      const baseSpec = { frame, lang, att, copy: 'jp', seal: 1, count: 12 };
      const a = makePlan(m, { ...baseSpec, family: 'modern' }).layers.slice(1);
      const b = makePlan(m, { ...baseSpec, family: 'pendulum' }).layers.slice(1);
      assert.deepEqual(a.map(position), b.map(position), lang + ' / ' + att + ' / ' + frame);
      assert.deepEqual(center(b[0]), anchor.modern.attributeCenter);
    }
  }
}
for (const family of ['modern', 'pendulum']) {
  for (let count = 1; count <= 13; count++) {
    const a = makePlan(m, { family, frame: 'normal', count }).layers.filter(l => l.id === level);
    const b = makePlan(m, { family, frame: 'xyz', count }).layers.filter(l => l.id === rank);
    assert.equal(a.length, count);
    assert.equal(b.length, count);
    for (let i = 0; i < count; i++) {
      assert.equal(center(a[i])[0] + center(b[i])[0], m.standard.card[0]);
      assert.equal(a[i].y, b[i].y);
    }
  }
}
for (const lang of ['sc', 'tc', 'jp', 'en', 'kr', 'astral']) {
  const symbolBox = frame => makePlan(m, { family: 'modern', lang, frame, symbol: 'continuous' }).layers.at(-1);
  assert.deepEqual(position(symbolBox('spell')), position(symbolBox('trap')));
}
for (const [copy, right] of [['jp', 1259], ['sc', 1256], ['en', 1256]]) {
  for (const copyColour of ['white', 'black']) {
    const item = makePlan(m, { family: 'modern', frame: 'normal', copy, copyColour }).layers.at(-1);
    assert.equal(item.x + item.w, right);
    assert.equal(item.y + Math.floor(item.h / 2), 1955);
  }
}
const rdCredits = rush('copyright-jp-white');
for (const frame of ['normal', 'effect', 'ritual', 'fusion', 'spell', 'trap']) {
  for (const lang of ['jp', 'sc']) {
    const spec = { family: 'rush', frame, lang };
    const credits = options => makePlan(m, options).layers.filter(l => l.id === rdCredits).map(position);
    assert.deepEqual(credits(spec), []);
    assert.deepEqual(credits({ ...spec, copy: '' }), []);
    assert.deepEqual(credits({ ...spec, copy: 'jp' }), [[76, 1915, 449, 32]]);
  }
}
assert.deepEqual(makePlan(m, { family: 'rush', frame: 'spell', lang: 'jp', symbol: 'field', copy: 'jp' }), samples.rdtest);
// TM 作为一个字组排版，字形沿用字体原始坐标，字间距只由水平位移决定。
for (const [key, font, box] of [
  ['logo-ocg', '47', [427, 212, 25, 15]],
  ['logo-tcg', '48', [403, 128, 30, 16]],
]) {
  const logo = byId.get(back(key));
  assert.deepEqual(logo.inner.now, box, key + ' TM 字框');
  const group = doc(logo.path).match(/<g [^>]*aria-label="TM"[^>]*>(.*?)<\/g>/s);
  assert.ok(group, key + ' TM 字组');
  const glyphs = [...group[1].matchAll(/<path data-font="(\d+)" aria-label="([TM])"[^>]*>/g)];
  assert.deepEqual(glyphs.map(([, face, letter]) => [face, letter]), [[font, 'T'], [font, 'M']]);
  assert.doesNotMatch(group[1], /\sstroke(?:-|=)/, key + ' 不单独描边');
  assert.doesNotMatch(glyphs[0][0], /transform=/);
  assert.match(glyphs[1][0], /transform="translate\(\d+ 0\)"/);
}
const backMarks = new Map([
  [modern('card-back'), ['konami', 'logo-ocg']],
  [rush('card-back'), ['konami', 'register', 'logo-rd']],
]);
for (const [n, marks] of backMarks) {
  const src = doc(byId.get(n).path);
  for (const id of marks.map(back)) {
    const [x, y] = byId.get(id).new;
    assert.ok(src.includes('transform="translate(' + x + ' ' + y + ')"'), '卡背字标错位 ' + n + '/' + id);
  }
}
console.log('已核对共用锚点、所有整卡配方、7 种文字版本和 1–13 星位。');

// 用路径和坐标校验结构，扫描偏移与抗锯齿像素均不参与定位。
const [width, height] = m.standard.card;
const geometry = m.standard.symmetry;
const svgOf = id => doc(byId.get(id).path);
const outlines = await readCsv('rush-glyphs');
assert.equal(outlines.length, 9);
for (const row of outlines) {
  const [part, letter, file, , em, w, h, x, y, expected, jp, sc] = row;
  assert.equal(file, 'FOT-キアロ Std B.ttf');
  assert.deepEqual([em, w, h, x], ['1000', '113', '105', '37']);
  for (const id of [part, jp, sc].map(Number)) {
    const xml = svgOf(id);
    assert.ok(xml.includes('stop-opacity="0.'), '主字透明渐变 ' + id);
    assert.equal(byId.get(id).faces[0], 'FOT-キアロ Std B');
    const curve = xml.match(/<path id="rd-face" data-font="3" aria-label="([^"]+)" d="([^"]+)"/);
    assert.equal(curve?.[1], letter, '主字 ' + id);
    assert.equal(sha256(curve[2]), expected, '主字轮廓 ' + id);
    assert.ok(xml.includes('translate(' + x + ' ' + y + ') scale(' + w / em + ' ' + -h / em + ')'));
    assert.ok(!xml.includes('rd-trim') && !xml.includes('<mask'), '主字蒙版 ' + id);
  }
}
console.log('已核对 Rush Duel 的 9 个字体轮廓及 18 个属性球。');
assert.equal(all.filter(r => r.category === '属性球').length, 82);
for (const key of attributes) {
  const texture = key === 'divine' || key === 'light' ? 'gold' : key;
  const core = layerId('modern/faces/' + texture);
  const faceId = layerId('rush/faces/' + key);
  const main = layerId('rush/letters/' + key);
  const label = layerId('rush/labels/' + key);
  const symbol = 'attribute-' + key;
  const rule = m.reuse.rules[faceId];
  const origin = rule.op === 'same' ? m.reuse.rules[rule.refs[0]] : rule;
  assert.equal(origin.op, 'rim');
  assert.deepEqual(origin.refs, [core], '球面配方有误 ' + faceId);
  assert.deepEqual(m.reuse.rules[rush(symbol + '-jp')].refs, [faceId, main, label]);
  assert.deepEqual(m.reuse.rules[rush(symbol)].refs, [faceId, main]);
  const layer = svgOf(main);
  // 把卡面像素换回字形坐标，补偿横纵缩放，保持各方向的柔影等宽。
  const size = ['fire', 'light', 'divine'].includes(key) ? 4 : 3;
  const sigma = [0.113, 0.105].map(scale => (size * 0.43 / scale).toFixed(3)).join(' ');
  const opacity = key === 'wind' ? '0.3' : '0.35';
  assert.equal(layer.match(/<filter\b/g)?.length, 1, '主字单层柔影 ' + key);
  assert.equal(layer.match(/filter="url\(#rd-letter-shadow\)"/g)?.length, 1);
  assert.doesNotMatch(layer, /<feOffset\b|\sstroke(?:-|=)/, '主字不加偏移和描边 ' + key);
  assert.ok(layer.includes('<feGaussianBlur in="SourceAlpha" stdDeviation="' + sigma + '"/>'));
  assert.ok(layer.includes('<feFuncA type="linear" slope="1.25"/>'));
  assert.ok(layer.includes('<feComposite in2="SourceAlpha" operator="out"'));
  assert.ok(layer.includes('<feFlood flood-color="#0b0105" flood-opacity="' + opacity + '"/>'));
  assert.ok(layer.includes('<use xlink:href="#rd-face" fill="url(#rb-foil)"/>'));
  assert.ok(!svgOf(faceId).includes('feTurbulence'));
}
console.log('已核对 8 件底纹、9 件 RD 球面和双语属性球配方。');
const fc = m.standard.fieldCenterPSD;
const fcMasks = Object.fromEntries(['sc', 'tc', 'jp', 'en'].map(lang => [lang, field('card-mask-' + lang)]));
assert.deepEqual(fc.masks, fcMasks);
assert.deepEqual(fc.logos, { normal: layerId('field-center/crest'), '20th': layerId('field-center/crest-20th') });
const medallion = layerId('field-center/medallion');
const frameEdge = layerId('field-center/frame-edge');
assert.equal(fc.backgrounds.length, 18);
assert.equal(new Set(fc.backgrounds.map(v => v.title)).size, 18);
for (const swatch of fc.backgrounds) {
  assert.ok(!/\d/.test(swatch.key + swatch.title), swatch.title);
  const item = byId.get(swatch.id);
  assert.equal(item.name, swatch.title);
  assert.equal(item.key, swatch.key === 'silver' ? 'card-background' : 'card-background-' + swatch.key);
  assert.ok(svgOf(swatch.id).includes('<title>' + swatch.title + '</title>'));
}
assert.equal(new Set(fc.backgrounds.map(v => v.key)).size, 18);
assert.equal(new Set(fc.backgrounds.map(v => byId.get(v.id).path)).size, 18);
assert.equal(all.filter(r => r.fieldCenterPSD).length, 31);
assert.ok(!all.some(r => r.path.endsWith('/field-center/image/card-mask.svg')));
assert.deepEqual(makePlan(m, { family: 'field-center', frame: 'standard' }), samples.fc);
assert.deepEqual(makePlan(m, { family: 'field-center', frame: 'back' }), samples['fc-back']);
assert.deepEqual(makePlan(m, { ...presets.fc, frame: 'back', logo: '20th' }), samples['fc-back-20th']);
assert.throws(() => makePlan(m, { ...presets.fc, background: 'unknown' }), /底纹无效/);
assert.throws(() => makePlan(m, { ...presets.fc, frame: 'back', center: 'unknown' }), /底纹无效/);
let fronts = 0, backs = 0;
for (const { id, key: background } of fc.backgrounds) {
  for (const [lang, mask] of Object.entries(fc.masks)) {
    const p = makePlan(m, { ...presets.fc, background, lang });
    assert.deepEqual(p.layers.map(t => t.id), [id, mask]);
    assert.equal(p.layers[1].path, 'assets/field-center/image/card-mask-' + lang + '.svg');
    assert.equal(p.layers[0].clip, 'M0 0H1488V2079H0Z' + fc.opening);
    fronts++;
  }
  for (const center of fc.backgrounds.slice(1)) {
    for (const [logo, crest] of Object.entries(fc.logos)) {
      const p = makePlan(m, { ...presets.fc, frame: 'back', logo, background, center: center.key });
      assert.deepEqual(p.layers.map(t => t.id), [id, center.id, medallion, crest, frameEdge]);
      assert.equal(p.layers[1].clip, fc.opening);
      if (center.id === id && background === 'egypt-purple') checkSvg(await compose(p, doc), '双色层重复引用');
      backs++;
    }
  }
}
assert.deepEqual([fronts, backs], [72, 612]);
console.log('经典中心卡', fronts, '个正面配方', backs, '个背面配方');
const expectPart = (id, part) => assert.ok(svgOf(id).includes(part), '几何变动 ' + id + ' / ' + part);
const checkMargin = (box, inset, w = width, h = height) => {
  const [x, y, a, b] = box;
  assert.deepEqual([x, y, w - x - a, h - y - b], [inset, inset, inset, inset]);
};
const close = (left, right) => assert.ok(Math.abs(left - right) < 1e-6, left + ' ≠ ' + right);
const groupIds = fragment => all.filter(a => doc(a.path).includes(fragment)).map(a => a.id);
const pendulumKinds = ['effect', 'fusion', 'normal', 'ritual', 'synchro', 'xyz'];
const modernKinds = [...pendulumKinds, 'link', 'spell', 'token', 'trap'];
const rushKinds = ['effect', 'fusion', 'normal', 'ritual', 'spell', 'trap'];
const egyptian = ['sky-dragon', 'tormentor', 'winged-dragon'];
const rushMasks = new Set(rushKinds.map(key => rush('card-mask-' + key)));
const rushFrames = frameIds('rush', rushKinds);
assert.deepEqual(m.standard.mm.map(mm => Math.round(mm * m.standard.dpi / 25.4)), [width, height]);
assert.deepEqual([width, height], [1394, 2031]);
for (const { new: box, id } of [...all, ...m.variants, ...m.artwork]) {
  assert.ok(box.every((value, i) => Number.isInteger(value) || (i < 2 && value === null)), '整数位置 ' + id);
}
checkMargin(m.standard.paper, 48);
const masks = groupIds('id="body-stock"');
assert.equal(masks.length, 68);
for (const id of masks) {
  const rect = svgOf(id).match(/<clipPath id="body-stock"><rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/);
  assert.deepEqual(rect?.slice(1).map(Number), m.standard.paper, '底纸 ' + id);
}
for (const id of [...masks.filter(i => !rushMasks.has(i)), layerId('modern/border')]) {
  expectPart(id, '<rect x="47" y="47" width="1300" height="1937" fill="black"');
}
const titles = groupIds('id="title"');
assert.equal(titles.length, 33);
assert.deepEqual(geometry.modernTitle, [76, 82, width - 152, 155]);
for (const id of titles) {
  expectPart(id, 'M76 237V82H1318L1305 95H89V224Z');
  expectPart(id, 'M76 237H1318V82L1305 95V224H89Z');
}
const bands = groupIds('id="rules"');
assert.equal(bands.length, 41);
for (const id of bands) {
  const s = svgOf(id);
  const [x, y, w, h] = s.match(/id="rules" transform="translate\((\d+) (\d+)\)">.*?M0 0h(\d+)v(\d+)h-\d+Z M14 14h/s).slice(1).map(Number);
  const expected = h === 260 ? (w < 900 ? geometry.series2Panel : geometry.series2Wide) : geometry.modernRules;
  assert.deepEqual([x, y, w, h], expected, '说明栏 ' + id);
  assert.equal(w === 780 ? geometry.series2Stats[0] + geometry.series2Stats[2] : x + w, width - x);
  expectPart(id, 'M14 14h' + (w - 28) + 'v' + (h - 28) + 'h-' + (w - 28) + 'Z');
  const strips = [...s.matchAll(/<g transform="translate\((\d+) (\d+)\) (rotate\(90\) )?scale\(([\d.]+) ([-\d.]+)\)"><g clip-path="url\(#vein-\w+-clip\)"><rect x="0" y="0" width="(\d+)" height="(\d+)" fill="url\(#vein-(\w+)\)"/g)];
  assert.equal(strips.length, 4, '斜纹条数 ' + id);
  const places = { top: [7, 1], left: [1, 7], bottom: [7, h - 13], right: [w - 13, 7] };
  for (const [, u, v, rot, a, b, sw, sh, side] of strips) {
    assert.deepEqual([Number(u), Number(v)], places[side]);
    assert.equal(Boolean(rot), side === 'left' || side === 'right');
    close(a * sw, (rot ? h : w) - 14);
    close(b * sh, rot ? -12 : 12);
    delete places[side];
  }
  const corners = [...s.matchAll(/href="#boss" x="(-?\d+)" y="(-?\d+)"/g)].map(a => a.slice(1).map(Number));
  assert.deepEqual(corners, [[-2, -2], [w - 28, -2], [w - 28, h - 28], [-2, h - 28]]);
  const scale = s.match(/id="boss" transform="scale\(([\d.]+) ([\d.]+)\)"/);
  close(scale[1] * 30.3, 30);
  close(scale[2] * 29, 30);
}
for (const id of ['atk-def-astral', 'atk-def', 'atk-link-astral', 'atk-link'].map(modern)) {
  expectPart(id, 'd="M0 0H1174V3.437H0Z"');
  const [x, , w] = byId.get(id).new;
  assert.equal(2 * x + w, width);
}
for (const r of m.artwork.filter(row => ['插画底图', '遮罩通光截线', '区域', '铭牌'].includes(row.name))) {
  if (r.layout === '场地中心卡' && r.basis === 'PSD 图层') {
    assert.deepEqual(r.new, r.name === '区域' ? [555, 1394, 375, 257] : [228, 1668, 1033, 128]);
    continue;
  }
  assert.equal(2 * r.new[0] + r.new[2], r.layout === '场地中心卡' ? 1488 : width, r.layout + r.name);
}
for (const id of [modern('card-mask'), ...frameIds('modern', modernKinds)]) {
  expectPart(id, 'translate(606 606) scale(0.9962121212121212) translate(-606 -606)');
  expectPart(id, 'M78 78h1056v1056h-1056Z');
}
assert.deepEqual(geometry.modernWindow, [171, 376, 1052, 1052]);
// 蓝、红刻度以同一条水平轴切分。反光中心在轴线上方 1 px。
const pendulumMask = modern('card-mask-pendulum');
const gemIds = [layerId('pendulum/blue'), layerId('pendulum/red')];
const pendulumFaces = gemIds.map(id => {
  const [x, y, w, h] = byId.get(id).new;
  assert.deepEqual([w, h], [90, 70]);
  assert.equal(y + h / 2, 1355);
  expectPart(id, 'M.55 35Q');
  expectPart(id, '89.45 35Q');
  expectPart(id, 'd="M-1 35H59V71H-1Z"');
  expectPart(id, 'd="M58 35H91V71H58Z"');
  expectPart(id, 'cx="58" cy="34" r="1.14"');
  return { x, y, body: svgOf(id).split('</title>')[1].split('</svg>')[0] };
});
expectPart(gemIds[1], 'transform="translate(90 0) scale(-1 1)"');
for (const id of [pendulumMask, ...frameIds('pendulum', pendulumKinds)]) {
  expectPart(id, 'M88 358H1306V1918H88Z');
  expectPart(id, 'M200 1271V1511M1194 1271V1511');
  for (const [j, [x, y, w]] of geometry.pendulumGems.entries()) {
    assert.equal(2 * x + w, j ? 1194 + 1306 : 88 + 200);
    assert.deepEqual(byId.get(gemIds[j]).new, geometry.pendulumGems[j]);
    const gem = pendulumFaces[j];
    const body = id === pendulumMask ? gem.body : gem.body.replaceAll('sapphire-', 'overlay-sapphire-').replaceAll('crimson-', 'overlay-crimson-');
    assert.ok(svgOf(id).includes('<g transform="translate(' + x + ' ' + y + ')">' + body + '</g>'), '刻度与源件不符 ' + id);
  }
}
for (const id of [series2('card-mask'), ...frameIds('series2', [...rushKinds, ...egyptian])]) expectPart(id, 'M203 474H1191V1562H203Z');
for (const id of [...rushMasks, ...rushFrames]) expectPart(id, 'M74 201H1098L1172 284H1320V1459H74Z');

// 图标按图形轴线校正。字形与高光保留自身轮廓。
for (const a of all.filter(item => item.category === '属性球')) {
  if (a.family === '现代 OCG') {
    const face = m.components[a.id].layers[0];
    assert.deepEqual([a.new[0] + face.x + face.w / 2, a.new[1] + face.y + face.h / 2], anchor.modern.attributeCenter);
  } else if (a.family === '第 2 期') {
    assert.deepEqual(a.new, [1121, 128, 137, 137]);
    expectPart(a.id, 'translate(0 0) scale(1.0703125)');
  } else {
    assert.deepEqual(a.new, [1138, 69, 186, 186]);
    expectPart(a.id, 'circle cx="93" cy="93"');
  }
}
for (const a of all.filter(item => item.category === '魔陷图标')) {
  const [u, v, w, h] = a.viewBox;
  assert.deepEqual([u + w / 2, v + h / 2], [36, 36]);
  assert.equal(a.new[2], a.new[3]);
}
for (const row of [anchor.series2.stars11, anchor.series2.stars12]) {
  row.forEach((x, i) => assert.equal(x, width / 2 + (i - (row.length - 1) / 2) * 96));
}
for (const row of [anchor.modern.stars12, anchor.modern.stars13]) {
  row.forEach((x, i) => {
    const d = 2 * i - row.length + 1;
    assert.equal(x, width / 2 + Math.sign(d) * Math.round(Math.abs(d) * 369 / 8));
  });
}
for (const id of stars) expectPart(id, 'circle cx="44" cy="44"');
const rushLevels = Array.from({ length: 13 }, (_, i) => idOf('extras/levels/' + (i + 1) + '.svg'));
for (const id of [rush('level'), ...rushLevels]) {
  expectPart(id, 'circle cx="105" cy="142" r="92.4"');
  expectPart(id, 'M105 36 129 110.5 205.35 110.5 143 155.5 167.4 228.4 105 183.1 42.6 228.4 67 155.5 4.65 110.5 81 110.5Z');
  assert.deepEqual(byId.get(id).new, geometry.rushShield);
}
const rotations = {
  down: 'translate(282 98) rotate(180)',
  'left-down': 'translate(0 168) scale(1 -1)',
  left: 'translate(0 282) rotate(-90)',
  'left-up': '',
  'right-down': 'translate(168 168) scale(-1 -1)',
  right: 'translate(98 0) rotate(90)',
  'right-up': 'translate(168 0) scale(-1 1)',
  up: '',
};
for (const [key, rotation] of Object.entries(rotations)) {
  const off = modern('arrow-' + key + '-off');
  const on = modern('arrow-' + key + '-on');
  assert.deepEqual(byId.get(off).new, byId.get(on).new);
  for (const id of [off, on]) {
    const [x, y, w, h] = byId.get(id).new;
    assert.equal(svgOf(id).match(/<g transform="([^"]+)"/)?.[1] ?? '', rotation);
    expectPart(id, w === h ? 'M24 24H145L24 145Z' : 'M19.9 97.5 141 24.56 262.1 97.5" fill="url(#silver)"');
    if (w !== h) expectPart(id, '<path d="M19.9 97.5H262.1" stroke="#0a0d14"/>');
    expectPart(id, w === h ? 'M36.05 36.05H116.15L36.05 116.15Z' : 'M63.5 85.46 141 39.12 218.5 85.46Z');
    const [left, top, side] = geometry.modernWindow;
    const dx = x + w / 2 - left - side / 2;
    const dy = y + h / 2 - top - side / 2;
    if (w === h) assert.deepEqual([Math.abs(dx), Math.abs(dy)], [517, 517]);
    else if (w > h) assert.deepEqual([dx, Math.abs(dy) - h / 2], [0, side / 2]);
    else assert.deepEqual([Math.abs(dx) - w / 2, dy], [side / 2, 0]);
    assert.equal(dx, key.includes('left') ? -Math.abs(dx) : key.includes('right') ? Math.abs(dx) : 0);
    assert.equal(dy, key.includes('up') ? -Math.abs(dy) : key.includes('down') ? Math.abs(dy) : 0);
  }
}
const wordmark = layerId('rush/wordmark');
assert.deepEqual(byId.get(wordmark).new, [544, 1937, 312, 38]);
const markPath = svgOf(wordmark).match(/<path d="[^"]+"/)[0];
for (const id of [...rushKinds.map(key => rush('card-' + key)), ...rushFrames]) {
  expectPart(id, 'M503 1983 548 1929H846L891 1983Z');
  expectPart(id, 'M70 1902H1324V1959H876L847 1925H547L518 1959H70Z');
  expectPart(id, '<g>' + markPath);
}
const backPatterns = ['normal', ...egyptian].map(key => back('card-' + key));
for (const id of [...backMarks.keys(), ...backPatterns]) {
  expectPart(id, 'translate(-47 -47)');
  expectPart(id, 'M103 103H1385V2022H103Z');
}
const artwork = id => svgOf(id).split('</title>')[1].split('</svg>')[0];
for (const id of backMarks.keys()) {
  expectPart(id, artwork(back('card-normal')));
}
for (const id of backPatterns) {
  for (const prefix of ['M12336 704c6 13-16 21-27 30', 'M6222 2616c1-3 5-2 8-2 11-2']) {
    assert.equal(svgOf(id).includes('<path d="' + prefix), false, '断续的高光路径 ' + id);
  }
}

// 预制 SVG 和命令行导出都必须能从当前母版单独重建。
const sharedAttributes = attributes.map(key => {
  const name = 'attribute-' + key + '-jp';
  return {
    whole: series2(name), reference: modern(name),
    main: layerId('series2/letters/' + key), label: layerId('series2/labels/' + key),
  };
});
const derived = new Set([...stars, ...sharedAttributes.flatMap(({ whole, main, label }) => [whole, main, label])]);
const sources = new Set();
const fromMaster = sharedIconReader(m, path => {
  assert.ok(!derived.has(all.find(item => item.path === path)?.id), '读取了衍生文件 ' + path);
  sources.add(path);
  return doc(path);
});
for (const id of derived) {
  const plan = sharedIconPlan(m, id);
  assert.deepEqual(plan, m.components[id], '母版配方 ' + id);
  const asset = byId.get(id);
  assert.equal((await fromMaster(asset.path)) === svgOf(id), true, '母版与预制图不一致 ' + id);
}
assert.equal(m.components[secondLevel].layers[0].id, level);
assert.equal(sources.size, 30);
for (const id of stars) {
  expectPart(id, '<feGaussianBlur stdDeviation="0.45"/>');
  assert.ok(!svgOf(id).includes('M8.5 61.6Q21 88 52 83.5'), '旧短弧 ' + id);
}
const iconSpec = m.standard.sharedIcons;
for (const { whole, reference, main, label } of sharedAttributes) {
  const group = m.components[whole];
  assert.deepEqual(group.layers.map(l => l.id), m.components[reference].layers.map(l => l.id));
  const target = iconSpec.centers[whole];
  assert.equal(target.estimateLabel, false);
  assert.equal(group.layers[0].w, 137);
  for (const [i, origin] of [target.main, target.label].entries()) {
    const part = group.layers[1 + i];
    assert.deepEqual(part, m.components[i === 0 ? main : label].layers[0]);
    const mid = iconSpec.glyphCenters[part.id];
    assert.equal(part.w, i === 0 ? iconSpec.mainSize : iconSpec.labelSize);
    assert.equal(part.w, part.h);
    assert.ok(Number.isInteger(part.x) && Number.isInteger(part.y));
    for (let axis = 0; axis < 2; axis++) {
      const center = [part.x, part.y][axis] + part.w / part.view[2] * mid[axis];
      assert.ok(Math.abs(center - origin[axis]) <= 0.50001, '字框锚点不符 ' + part.id);
    }
  }
}
console.log('已从', sources.size, '份共用部件重建', derived.size, '份图标及文字，内容完全相符。');

expectPart(secondLevel, artwork(level));
expectPart(secondLevel, 'translate(46 46) scale(1.0611364) translate(-44 -44)');
for (const { whole, reference } of sharedAttributes) {
  const face = m.components[whole].layers[0].id;
  assert.equal(face, m.components[reference].layers[0].id);
  expectPart(whole, artwork(face));
}
const [bx, by, bw, bh] = m.standard.bleedTrim2x;
assert.deepEqual([bw, bh], [width * 2, height * 2]);
assert.deepEqual([2 * bx + bw, 2 * by + bh], m.standard.bleed.map(d => d * 2));
expectPart(modern('card-back-bleed'), 'M97 97H1391V2029H97Z');
expectPart(modern('card-bleed'), 'M79 79H1409V2047H79Z');
const expectedShapes = await readJson('field-center');
for (const r of expectedShapes.assets) {
  const current = svgOf(r.id);
  const ds = [...current.matchAll(/\sd="([^"]+)"/g)].map(z => sha256(z[1]));
  for (const key of r.shapes) {
    const row = expectedShapes.shapes[key];
    assert.ok(ds.includes(row.sha256), 'PSD 形状缺失 ' + r.id + ' / ' + key);
  }
}
for (const id of [...Object.values(fcMasks), idOf('frames/field-center/standard.svg')]) {
  expectPart(id, 'data-psd="fc/69"');
  expectPart(id, 'data-psd="fc/86"');
  expectPart(id, 'data-psd="fc/87"');
}
for (const [id, fan] of [[fc.logos.normal, 130], [fc.logos['20th'], 133]]) {
  const s = svgOf(id);
  const key = 'fan' + fan;
  assert.equal(s.split('xlink:href="#' + key + 'tex"').length - 1, 3);
  assert.ok(s.includes('mask="url(#' + key + 'soft)"'));
  assert.ok(s.includes('filter="url(#' + key + 'silk)"'));
}
for (const id of [field('card-back'), field('card-back-20th')]) {
  for (const layer of [125, 126, 127, 137]) expectPart(id, 'data-psd="bc/' + layer + '"');
}
console.log('已检查底纸、标题框、说明栏、插画开口、球心、星位、箭头、灵摆刻度、盾牌、卡背和场地中心卡的几何。');
