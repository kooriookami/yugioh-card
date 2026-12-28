import { optionLabel, parallelOptions, rarityPairings, stampOptions } from '../../src/config/rarity-pairings.js';

const code = value => `\`${value || "''"}\``;
const stampCode = stamp => code(`'${stamp ?? ''}'`);

function pairingRows(type, locale) {
  return rarityPairings[type].filter(item => item.value).map(item => {
    const { rarity, nameFinish, stamp } = item.data;
    const cells = [optionLabel(item, locale), code(rarity), code(nameFinish)];
    if (type === 'yugioh') cells.push(stampCode(stamp));
    return cells;
  });
}

function optionList(type, locale) {
  // 参数表只列实际字段值，带钢印的快捷选项只出现在搭配表。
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
      .replace(/^<!-- rarity-rows:(yugioh|rush-duel) -->$/gm, (_, type) =>
        pairingRows(type, locale).map(cells => `| ${cells.join(' | ')} |`).join('\n'))
      .replace(/<!-- rarity-options:(yugioh|rush-duel|parallel|stamp) -->/g, (_, type) => optionList(type, locale));
  });
}
