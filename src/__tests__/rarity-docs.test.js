import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createMarkdownRenderer } from 'vitepress';
import config from '../../docs/.vitepress/config.js';
import { optionLabel, parallelOptions, parallelPairings, stampOptions } from '../config/rarity-pairings.js';
import { rarityChoices, rarityPatch } from '../components/card-playground-rarity.js';

const docs = new URL('../../docs/', import.meta.url);
const field = value => value || "''";

function tableRows(html, anchor) {
  const section = html.split(`id="${anchor}"`)[1].split('</table>')[0];
  return [...section.matchAll(/<tr>\s*(<td>.*?)<\/tr>/gs)].map(([, row]) =>
    [...row.matchAll(/<td>(.*?)<\/td>/gs)].map(([, cell]) => cell.replace(/<\/?code>/g, '')));
}

test('the published pairing tables match the Playground labels, order and data in each locale', async () => {
  const md = await createMarkdownRenderer(fileURLToPath(docs), config.markdown);
  for (const [localeIndex, { lang }] of Object.entries(config.locales)) {
    const render = async file => {
      const relativePath = `${localeIndex === 'root' ? '' : localeIndex + '/'}reference/${file}.md`;
      const path = fileURLToPath(new URL(relativePath, docs));
      return md.renderAsync(await readFile(path, 'utf8'), { localeIndex, relativePath, path });
    };
    const html = await render('index');
    for (const [type, anchor] of [['yugioh', 'ocg-pairings'], ['rush-duel', 'rush-pairings']]) {
      const card = await render(`cards/${type}`);
      const expected = rarityChoices(type).map(item => {
        const { rarity, nameFinish, stamp = '' } = rarityPatch(item.value);
        if (rarity && !stamp) assert.ok(card.includes(`<code>${rarity}</code> ${item.names[lang]}`));
        const cells = [optionLabel(item, lang), field(rarity), field(nameFinish)];
        if (type === 'yugioh') cells.push(`'${stamp}'`);
        return cells;
      });
      assert.deepEqual(tableRows(html, anchor), expected);
      if (type === 'yugioh') {
        for (const film of parallelOptions) assert.ok(card.includes(`<code>${field(film.value)}</code> ${film.names[lang]}`));
        for (const { value } of stampOptions) assert.ok(card.includes(`<code>'${value}'</code>`));
      }
    }
    assert.deepEqual(tableRows(html, 'parallel-pairings'), parallelPairings.map(({ base, film, data }) => [
      `${optionLabel(base, lang)} + ${optionLabel(film, lang)}`, field(data.rarity), data.parallel, field(data.nameFinish),
    ]));
  }
});
