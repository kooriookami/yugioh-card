// 默认只列出变化。显式指定 --write 后才重建衍生成品、更新字节数和文件摘要。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { sharedIconPlan, sharedIconReader } from './compose.mjs';
import { runtimePath } from './integration.mjs';

const { values: { write } } = parseArgs({ options: { write: { type: 'boolean' } } });
const base = realpathSync(new URL('../', import.meta.url));
const digest = text => createHash('sha256').update(text).digest('hex');
const runtime = realpathSync(new URL('../../../src/assets/yugioh-card/', import.meta.url));
const copies = new Map();
const targets = new Set();
const originals = new Map();
const changes = new Map();

// 清单只能指向图谱内已有的独立文件，禁止经链接写到其他目录。
function read(path) {
  const file = join(base, path);
  const stat = lstatSync(file);
  assert.ok(stat.isFile() && stat.nlink === 1 && realpathSync(file) === file, '文件路径异常 ' + path);
  return readFileSync(file, 'utf8');
}

function load(path) {
  const text = read(path);
  originals.set(path, text);
  return text;
}

const manifestPath = 'data/manifest.json';
const manifest = JSON.parse(load(manifestPath));
const assets = [...manifest.assets, ...manifest.additional].sort((a, b) => a.id - b.id);
const dependencies = new Map();
const sources = new Map();
for (const [index, asset] of assets.entries()) {
  const { id, path } = asset;
  assert.equal(id, index + 1, '编号重复或不连续 ' + path);
  assert.match(path, /^(?:assets|frames|layers|extras)\/(?:[\w-]+\/)*[\w-]+\.svg$/);
  assert.ok(!originals.has(path), '重复路径 ' + path);
  const text = load(path);
  const refs = manifest.reuse.rules[id]?.refs ?? sharedIconPlan(manifest, id)?.layers.map(layer => layer.id);
  if (refs) dependencies.set(id, refs);
  else sources.set(path, text);
}

// 避免缺失或循环依赖让重建器陷入递归。
const visited = new Set();
function visit(id, stack = []) {
  if (visited.has(id)) return;
  assert.ok(assets[id - 1]?.id === id && !stack.includes(id), '复用依赖无效 ' + [...stack, id].join(' → '));
  for (const ref of dependencies.get(id) ?? []) visit(ref, [...stack, id]);
  visited.add(id);
}
for (const id of dependencies.keys()) visit(id);

const rebuild = sharedIconReader(manifest, path => {
  assert.ok(sources.has(path), '缺少源件 ' + path);
  return sources.get(path);
});
let updated = 0;
for (const asset of assets) {
  const { id, path } = asset;
  const svg = await rebuild(path);
  const current = originals.get(path);
  const target = runtimePath(path);
  if (target) {
    assert.match(target, /^[\w-]+\/image\/[\w-]+\.svg$/);
    const file = join(runtime, target);
    assert.ok(!targets.has(target) && realpathSync(dirname(file)) === dirname(file), '运行时路径异常 ' + target);
    targets.add(target);
    if (existsSync(file)) {
      const stat = lstatSync(file);
      assert.ok(stat.isFile() && stat.nlink === 1 && realpathSync(file) === file, '需要独立文件 ' + target);
    }
    if (!existsSync(file) || readFileSync(file, 'utf8') !== svg) copies.set(file, svg);
  }
  if (current !== svg) {
    assert.ok(dependencies.has(id) && digest(current) === asset.sha256,
      '衍生成品存在独立修改，未写入任何文件。请先确认修改并更新源件或配方 ' + path);
    changes.set(path, svg);
  }
  const tag = svg.match(/^<svg\b[^>]*>/)?.[0];
  assert.ok(tag && svg.trimEnd().endsWith('</svg>'), 'SVG 根结点异常 ' + path);
  const size = ['width', 'height'].map(key => Number(tag.match(new RegExp(key + '="([^"]+)"'))?.[1]));
  assert.deepEqual(size, asset.new.slice(2), '请先核对尺寸 ' + path);
  assert.deepEqual(tag.match(/\sviewBox="([^"]+)"/)?.[1].split(/[ ,]+/).map(Number), asset.viewBox, '请先核对视口 ' + path);
  const bytes = Buffer.byteLength(svg);
  const sha256 = digest(svg);
  if (sha256 !== asset.sha256 || bytes !== asset.bytes) {
    Object.assign(asset, { bytes, sha256 });
    if (sources.has(path)) console.log('源件变化', path);
    updated++;
  }
}
if (updated) changes.set(manifestPath, JSON.stringify(manifest, null, 1) + '\n');

// 只替换文件摘要和字节数。各表原有的引用、测量结果和带引号的文字保持原样。
function syncTable(name, pathColumn, hashColumn, bytesColumn) {
  const path = 'data/' + name + '.csv';
  const text = load(path);
  let index = 0;
  const next = text.replace(/^\d+,.*$/gm, line => {
    const fields = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    const asset = assets[index++];
    assert.ok(asset && +fields[0] === asset.id && fields[pathColumn] === asset.path, '编号或路径不符 ' + path + ' 行 ' + (index + 1));
    assert.match(fields[hashColumn], /^[a-f0-9]{64}$/, path);
    fields[hashColumn] = asset.sha256;
    if (bytesColumn !== undefined) {
      assert.match(fields[bytesColumn], /^\d+$/, path);
      fields[bytesColumn] = asset.bytes;
    }
    return fields.join(',');
  });
  assert.equal(index, assets.length, '记录数量不符 ' + path);
  if (next !== text) changes.set(path, next);
}
syncTable('grid-index', 2, 11, 5);
syncTable('reuse', 12, 13);
syncTable('render-checks', 1, 17, 5);
syncTable('surface-audit', 3, 8);
syncTable('svg-audit', 3, 9);

console.log('源件', sources.size, '衍生成品', dependencies.size, '待更新文件', changes.size);
for (const path of changes.keys()) console.log(path);
console.log('运行时 SVG', targets.size, '待同步', copies.size);
if ((changes.size || copies.size) && write) {
  for (const [path, initial] of originals) assert.ok(read(path) === initial, '检查期间文件已修改 ' + path);
  for (const [path, text] of changes) writeFileSync(join(base, path), text);
  for (const [file, text] of copies) writeFileSync(file, text, 'utf8');
  console.log('已同步。请执行 pnpm atlas:check 并复核受影响的测量数据。');
} else if (changes.size || copies.size) {
  console.log('仅预览。确认后加 --write 写入。');
}
