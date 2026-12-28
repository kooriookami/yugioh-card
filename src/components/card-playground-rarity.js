import { ocgRarities, resolveParallel, rushRarities } from 'yugioh-card/src/card/rarity-light';

// N 和 R 只在选择器中区分。两者写入 JSON 时都使用空卡面。
const ocgChoices = ['n', 'r', ...ocgRarities];
// 对象枚举会把纯数字键排在最前面，钢印选择器始终从“无钢印”开始。
export const stampChoices = ['', '20th', '25th', '10000'];
const finishes = {
  n: '', r: 'silver', sr: '',
  ur: 'gold', utr: 'gold', cr: 'silver',
  ser: 'silver-prism', esr: 'silver-prism', pser: 'silver-prism', hr: 'silver-prism',
  gr: 'gold-prism', gser: 'gold-prism', rr: 'gold-prism',
};

export function rarityChoices(type) {
  if (type === 'yugioh') return ocgChoices;
  if (type === 'rush-duel') return rushRarities;
  return [];
}

function splitParallel(data) {
  if (resolveParallel({ rarity: data.rarity })) {
    return { ...data, rarity: '', parallel: resolveParallel(data) };
  }
  return data.parallel === undefined ? { ...data, parallel: '' } : data;
}

// 编辑器接收整份 JSON。省略闪膜或钢印时清除上一次预览的对应效果。
export function surfaceData(type, data) {
  if (type !== 'yugioh') return data;
  return { ...splitParallel(data), stamp: data.stamp ?? '' };
}

export function applyControl(type, data, patch) {
  const base = type === 'yugioh' && ('rarity' in patch || 'parallel' in patch) ? splitParallel(data) : data;
  return { ...base, ...patch };
}

export function selectedRarity(type, rarity, nameFinish) {
  if (type === 'yugioh' && !rarity) {
    if (nameFinish === 'silver') return 'r';
    if (!nameFinish) return 'n';
  }
  if (rarity === 'n' || rarity === 'r') return '';
  return rarityChoices(type).includes(rarity) ? rarity : '';
}

export function rarityPatch(choice) {
  const rarity = choice === 'n' || choice === 'r' ? '' : choice;
  return { rarity: rarity || '', nameFinish: finishes[choice] ?? '' };
}
