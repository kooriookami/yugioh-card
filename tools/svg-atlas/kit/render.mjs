// 命令行示例，只读取本包已登记的素材。用 Node.js 即可。
import { readFile, writeFile } from 'node:fs/promises';
import { makePlan, compose, presets, sharedIconReader } from './compose.mjs';

const [choice, target] = process.argv.slice(2);
if (!choice || !target) {
  console.log('node kit/render.mjs <预设名或配方.json或asset-编号或part-编号或example-示例名> <输出.svg>');
  console.log(Object.keys(presets).join('  '));
  process.exitCode = choice || target ? 1 : 0;
} else {
  const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
  const manifest = JSON.parse(await read('data/manifest.json'));
  const asset = /^asset-(\d+)$/.exec(choice);
  if (asset) {
    const entry = manifest.assets.concat(manifest.additional).find(item => item.id === Number(asset[1]));
    if (!entry) throw new Error('没有该编号的成品，请核对 data/reuse.csv');
    const svg = await sharedIconReader(manifest, read)(entry.path);
    await writeFile(target, svg, { encoding: 'utf8', flag: 'wx' });
    console.log(target, entry.new.slice(2).join(' × '), entry.path);
  } else {
    const part = /^part-(\d+)$/.exec(choice);
    const example = /^example-([a-z0-9-]+)$/.exec(choice);
    let plan;
    if (part) {
      plan = manifest.components[Number(part[1])];
      if (!plan) throw new Error('没有该编号的拆分图层，请核对 data/components.csv');
    } else if (example) {
      const samples = {
        ...JSON.parse(await read('data/compositions.json')),
        ...JSON.parse(await read('data/extra-plans.json')),
      };
      if (!Object.hasOwn(samples, example[1])) throw new Error('没有该示例，请核对 data/compositions.json');
      plan = samples[example[1]];
    } else {
      const spec = Object.hasOwn(presets, choice) ? presets[choice] : JSON.parse(await readFile(choice, 'utf8'));
      plan = makePlan(manifest, spec);
    }
    const svg = await compose(plan, sharedIconReader(manifest, read));
    await writeFile(target, svg, { encoding: 'utf8', flag: 'wx' });
    console.log(target, plan.w + ' × ' + plan.h, plan.layers.length + ' 层');
  }
}
