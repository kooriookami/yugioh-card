import { resolveParallel } from 'yugioh-card/src/card/rarity-light';
import { rarityPairings, stampOptions } from '../config/rarity-pairings.js';

const patches = new Map(Object.values(rarityPairings).flat().map(({ value, data }) => [value, data]));
export const stampChoices = stampOptions.map(option => option.value);

export function rarityChoices(type) {
  return rarityPairings[type] ?? [];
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
  // 先选罕贵度，再叠加全卡闪膜。直接编辑 JSON 时不经过这里。
  if (type === 'yugioh' && 'rarity' in patch) return { ...data, parallel: '', ...patch };
  const base = type === 'yugioh' && 'parallel' in patch ? splitParallel(data) : data;
  return { ...base, ...patch };
}

export function selectedRarity(type, rarity = '', nameFinish = '', stamp) {
  const choices = rarityChoices(type);
  // 钢印搭配优先。自定义卡名后仍显示基础罕贵度，空卡面则靠卡名区分 N 和 R。
  const stamped = stamp && choices.find(({ data }) =>
    data.stamp === stamp && data.rarity === rarity && data.nameFinish === nameFinish);
  if (stamped) return stamped.value;
  return choices.find(({ data }) =>
    !data.stamp && data.rarity === rarity && (rarity || data.nameFinish === nameFinish))?.value ?? '';
}

export function rarityPatch(choice, currentChoice) {
  const data = patches.get(choice);
  const patch = data ? { ...data } : { rarity: '', nameFinish: '' };
  // 只有从完整的纪念搭配切回常规罕贵度时，才一起移除钢印。
  if (patches.get(currentChoice)?.stamp && !patch.stamp) patch.stamp = '';
  return patch;
}
