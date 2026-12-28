// 按菜单顺序排列。value 供选择器使用，data 是选择后写入卡片的字段。
const names = (zh, en, ja) => ({ 'zh-CN': zh, en, ja });

function standard(rarity, nameFinish, titles) {
  return { value: rarity, code: rarity.toUpperCase(), names: titles, data: { rarity, nameFinish } };
}

function commemorative(stamp, nameFinish, titles) {
  return { value: stamp, names: titles, data: { rarity: 'pser', nameFinish, stamp } };
}

const sr = standard('sr', '', names('面闪', 'Super Rare', 'スーパー'));
const pser = standard('pser', 'silver-prism', names('镜碎', 'Prismatic Secret', 'プリシク'));

export const rarityPairings = {
  yugioh: [
    { value: 'n', code: 'N', names: names('平卡', 'Common', 'ノーマル'), data: { rarity: '', nameFinish: '' } },
    { value: 'r', code: 'R', names: names('银字', 'Rare', 'レア'), data: { rarity: '', nameFinish: 'silver' } },
    sr,
    standard('ur', 'gold', names('金闪', 'Ultra Rare', 'ウルトラ')),
    standard('gr', 'gold-prism', names('黄金', 'Gold Rare', 'ゴールド')),
    standard('utr', 'gold', names('立体', 'Ultimate Rare', 'アルティメット')),
    standard('cr', 'silver', names('收藏家', 'Collector’s Rare', 'コレクターズ')),
    standard('ser', 'silver-prism', names('银碎', 'Secret Rare', 'シークレット')),
    standard('gser', 'gold-prism', names('黄金碎', 'Gold Secret', 'ゴールドシークレット')),
    standard('esr', 'silver-prism', names('斜钻', 'Extra Secret', 'エクシク')),
    standard('hr', 'silver-prism', names('全息', 'Holographic', 'ホログラフィック')),
    pser,
    commemorative('20th', 'red-prism', names('红碎 · 20th', '20th Secret Rare', '20thシークレットレア')),
    commemorative('25th', 'gold-prism', names('金碎 · 25th', 'Quarter Century Secret Rare', 'クォーターセンチュリーシークレットレア')),
    commemorative('10000', 'red-prism', names('万碎 · 10000', '10000 Secret Rare', '10000シークレットレア')),
  ],
  'rush-duel': [
    sr,
    standard('rr', 'gold-prism', names('超速', 'Rush Rare', 'ラッシュ')),
    pser,
  ],
};

export const stampOptions = [
  { value: '', names: names('无钢印', 'No stamp', '刻印なし') },
  ...rarityPairings.yugioh.filter(item => item.data.stamp).map(({ data }) => ({ value: data.stamp })),
];

export const parallelOptions = [
  { value: '', names: names('无闪膜', 'No overlay', 'パラレルなし') },
  { value: 'cross', names: names('十字', 'Cross', 'クロス') },
  { value: 'dot', names: names('圆点', 'Dots', 'ドット') },
  { value: 'shard', names: names('碎片', 'Shards', '破片') },
  { value: 'square', names: names('方块', 'Squares', 'スクエア') },
  { value: 'millennium', names: names('千年', 'Millennium', 'ミレニアム') },
];

export function optionLabel({ value, names, code }, locale) {
  if (!names) return value;
  return code ? `${names[locale]} · ${code}` : names[locale];
}
