// file: 页面不能直接 fetch 相邻文件。将浏览器入口和制图源件打包到忽略提交的 output。
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { atlasGuide } from './guide.mjs';
import { sharedIconPlan } from './compose.mjs';

const base = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, base), 'utf8');
const manifest = JSON.parse(await read('data/manifest.json'));
const sources = {};
for (const { id, path } of [...manifest.assets, ...manifest.additional]) {
  if (manifest.reuse.rules[id] || sharedIconPlan(manifest, id)) continue;
  sources[path] = await read(path);
}

const result = await build({
  configFile: false,
  plugins: [atlasGuide()],
  root: fileURLToPath(base),
  publicDir: false,
  build: {
    write: false,
    lib: { entry: 'viewer/book.js', name: 'SvgAtlas', formats: ['iife'] },
  },
});
const [{ output }] = Array.isArray(result) ? result : [result];
const entry = output.find(chunk => chunk.isEntry);
const target = new URL('../../output/svg-atlas.js', base);
await mkdir(new URL('.', target), { recursive: true });
await writeFile(target, entry.code + '\nSvgAtlas.startOffline(' + JSON.stringify(manifest) + ',' + JSON.stringify(sources) + ');\n');
console.log('双击打开', fileURLToPath(new URL('index.html', base)));
