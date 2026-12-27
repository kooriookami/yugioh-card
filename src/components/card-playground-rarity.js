import { ocgRarities, rushRarities } from 'yugioh-card/src/card/rarity-light';

// N 和 R 只在选择器中区分。两者写入 JSON 时都使用空卡面。
const ocgChoices = ['n', 'r', ...ocgRarities];
const finishes = {
  n: '', r: 'silver', npr: '', sr: '',
  'dt-dot': '', 'dt-shard': '', 'dt-square': '',
  ur: 'gold', utr: 'gold', cr: 'silver',
  ser: 'silver-prism', esr: 'silver-prism', pser: 'silver-prism', hr: 'silver-prism',
  gr: 'gold-prism', gser: 'gold-prism', rr: 'gold-prism',
};

export function rarityChoices(type) {
  if (type === 'yugioh') return ocgChoices;
  if (type === 'rush-duel') return rushRarities;
  return [];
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
