import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import manifest from '../../packages/package.json' with { type: 'json' };

const [cache, commit] = process.argv.includes('--refactor')
  ? ['text-refactor', 'd7f362f5184ac3da1e3ae0ac71f50ac4f53f58d1']
  : process.argv.includes('--breaking')
    ? ['text-breaking', 'dd15fac9a8a956ad535c3f8293f78fe640093b02']
    : ['layout-perf', '3cc42ebb2f75836ef66b67caeefcea4164516f03'];
const directory = path.resolve('node_modules/.cache', cache, `baseline-${commit.slice(0, 7)}`);
const marker = path.join(directory, '.baseline-commit');
await fs.mkdir(directory, { recursive: true });
let prepared = false;
try { prepared = (await fs.readFile(marker, 'utf8')).trim() === commit; } catch { /* 首次准备。 */ }
if (!prepared) {
  if ((await fs.readdir(directory)).length) throw new Error(`Baseline directory is not empty: ${directory}`);
  const archive = path.join(path.dirname(directory), 'baseline.tar');
  execFileSync('git', ['archive', '--format=tar', `--output=${archive}`, commit, 'packages', 'package.json', 'pnpm-lock.yaml']);
  execFileSync('tar', ['-xf', archive, '-C', directory]);
  await fs.writeFile(marker, `${commit}\n`);
}

// 只在测试缓存中替换历史快照的引擎入口，使其和当前库共用同一份 Leafer。
const legacyEntry = 'leafer-unified';
const pkg = path.join(directory, 'packages');
const file = path.join(pkg, 'package.json');
const snapshot = JSON.parse(await fs.readFile(file, 'utf8'));
snapshot.imports = manifest.imports;
delete snapshot.dependencies[legacyEntry];
await fs.writeFile(file, JSON.stringify(snapshot, null, 2) + '\n');
for (const name of await fs.readdir(path.join(pkg, 'src'), { recursive: true })) {
  if (!name.endsWith('.js')) continue;
  const modulePath = path.join(pkg, 'src', name);
  const source = await fs.readFile(modulePath, 'utf8');
  const updated = source.replaceAll(`from '${legacyEntry}'`, "from '#leafer'");
  if (updated !== source) await fs.writeFile(modulePath, updated);
}
await fs.writeFile(path.join(directory, 'runtime.js'), `export { Leafer } from 'leafer';
export * from './packages/index.js';
export { CompressText } from './packages/src/compress-text/compress-text.js';
export { getBrowserFontResource } from './packages/src/utils/font-loader.js';
`);
process.stdout.write(`Prepared baseline ${commit}: ${directory}\n`);
