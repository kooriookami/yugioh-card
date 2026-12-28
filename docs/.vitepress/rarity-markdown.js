import { optionLabel, parallelOptions, parallelPairings, rarityPairings, stampOptions } from '../../src/config/rarity-pairings.js';

const code = value => `\`${value || "''"}\``;
const stampCode = stamp => code(`'${stamp ?? ''}'`);

function pairingRows(type, locale) {
  const label = item => optionLabel(item, locale);
  if (type === 'parallel') {
    return parallelPairings.map(({ base, film, data }) => [
      `${label(base)} + ${label(film)}`, code(data.rarity), code(data.parallel), code(data.nameFinish),
    ]);
  }
  return rarityPairings[type].map(item => {
    const { rarity, nameFinish, stamp } = item.data;
    const cells = [label(item), code(rarity), code(nameFinish)];
    if (type === 'yugioh') cells.push(stampCode(stamp));
    return cells;
  });
}

function optionList(type, locale) {
  // 参数表只列实际字段值，N、R 和带钢印的快捷选项只出现在搭配表。
  const options = { parallel: parallelOptions, stamp: stampOptions }[type]
    ?? rarityPairings[type].filter(item => item.value === item.data.rarity);
  const format = type === 'stamp' ? stampCode : code;
  return options.map(({ value, names }) => names ? `${format(value)} ${names[locale]}` : format(value))
    .join(locale === 'en' ? ', ' : '、');
}

// 解析表格前展开为普通 Markdown，静态页面和站内搜索共用同一份内容。
export function rarityMarkdown(md) {
  md.core.ruler.before('block', 'rarity-pairings', state => {
    if (!state.src.includes('<!-- rarity-')) return;
    const locale = state.env.localeIndex === 'root' ? 'zh-CN' : state.env.localeIndex;
    state.src = state.src
      .replace(/^<!-- rarity-rows:(yugioh|rush-duel|parallel) -->$/gm, (_, type) =>
        pairingRows(type, locale).map(cells => `| ${cells.join(' | ')} |`).join('\n'))
      .replace(/<!-- rarity-options:(yugioh|rush-duel|parallel|stamp) -->/g, (_, type) => optionList(type, locale));
  });
}
