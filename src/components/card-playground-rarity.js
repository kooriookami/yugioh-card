import { nameDefaults } from 'yugioh-card/src/card/name-finish';
import { resolveParallel } from 'yugioh-card/src/card/rarity-light';
import { optionLabel, parallelOptions, rarityPairings, stampOptions } from '../config/rarity-pairings.js';
import { cardPlaygroundLabels } from './card-playground-labels.js';

const patches = new Map(Object.values(rarityPairings).flat().map(({ value, data }) => [value, data]));
export const stampChoices = stampOptions.map(option => option.value);

export function rarityChoices(type) {
  return rarityPairings[type] ?? [];
}

// 空值交给选择器显示占位提示。按 choice 回显，按完整搭配比较，重选同一项可恢复推荐搭配。
export function rarityValue(choice, { nameFinish = '', parallel = '', stamp = '' }) {
  return choice ? { choice, nameFinish, parallel, stamp } : undefined;
}

export function finishPickers(type, locale) {
  const rarities = rarityChoices(type);
  if (!rarities.length && type !== 'yugioh-series-2') return [];
  const labels = cardPlaygroundLabels[locale];
  // 参数表和清除操作仍需空值配置，下拉菜单只列可选的加工。
  const options = items => items.filter(item => item.value).map(item => ({
    value: item.data ? rarityValue(item.value, item.data) : item.value,
    label: optionLabel(item, locale),
  }));
  const pickers = [];
  if (rarities.length) pickers.push({ key: 'rarity', ...labels.rarity, options: options(rarities) });
  if (type === 'yugioh') pickers.push({ key: 'parallel', ...labels.parallel, options: options(parallelOptions) });
  pickers.push({
    key: 'nameFinish', ...labels.nameFinish,
    options: Object.entries(labels.finishes).map(([value, label]) => ({ value, label })),
  });
  if (type === 'yugioh') pickers.push({ key: 'stamp', ...labels.stamp, options: options(stampOptions) });
  return pickers;
}

// 编辑器接收整份 JSON，删除罕贵度后不应保留上次预览的静态反光。
export function surfaceData(type, data) {
  if (type === 'rush-duel') return { rarity: '', ...data };
  if (type !== 'yugioh') return data;
  return { rarity: '', ...nameDefaults, ...data, parallel: resolveParallel(data), stamp: data.stamp ?? '' };
}

export function applyControl(type, data, patch) {
  // 选择罕贵度时先清空闪膜和钢印，再应用新搭配中的钢印。直接编辑 JSON 时不经过这里。
  if (type === 'yugioh' && 'rarity' in patch) return { ...data, parallel: '', stamp: '', ...patch };
  return { ...data, ...patch };
}

export function selectedRarity(type, rarity = '', nameFinish = '', stamp) {
  const choices = rarityChoices(type);
  // 钢印搭配优先。自定义卡名后仍显示基础罕贵度。
  const stamped = stamp && choices.find(({ data }) =>
    data.stamp === stamp && data.rarity === rarity && data.nameFinish === nameFinish);
  if (stamped) return stamped.value;
  return choices.find(({ data }) => !data.stamp && data.rarity === rarity)?.value ?? '';
}

export function rarityPatch(choice) {
  return { ...(patches.get(choice) ?? patches.get('')) };
}
