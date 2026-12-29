import assert from 'node:assert/strict';
import test from 'node:test';
import { foilFinishes } from 'yugioh-card/src/card/foil';
import { ocgRarities, parallelFilms, rushRarities } from 'yugioh-card/src/card/rarity-light';
import { cardExamples } from '../../assets/demo/examples.js';
import { optionLabel, parallelOptions, stampOptions } from '../../config/rarity-pairings.js';
import { cardPlaygroundLabels } from '../card-playground-labels.js';
import { applyControl, finishPickers, rarityChoices, rarityPatch, rarityValue, selectedRarity, stampChoices, surfaceData } from '../card-playground-rarity.js';

test('Playground lists rarities in ascending display order and covers all supported finishes', () => {
  const ocg = rarityChoices('yugioh');
  assert.deepEqual(ocg.map(item => item.value), [
    '', 'n', 'r', 'sr', 'ur', 'gr', 'utr', 'cr', 'ser', 'gser', 'esr', 'hr', 'pser', '20th', '25th', '10000',
  ]);
  assert.deepEqual(new Set(ocg.map(item => item.data.rarity)), new Set(['', ...ocgRarities]));
  assert.deepEqual(rarityChoices('rush-duel').map(item => item.value), rushRarities);
  assert.deepEqual(parallelOptions.map(item => item.value), ['', ...parallelFilms]);
  assert.deepEqual(stampChoices, ['', '20th', '25th', '10000']);
  for (const type of ['yugioh-series-2', 'yugioh-back', 'field-center']) {
    assert.deepEqual(rarityChoices(type), []);
  }
});

test('each locale labels the rarity, film and stamp options', () => {
  const ocg = rarityChoices('yugioh');
  assert.deepEqual(ocg.slice(0, 3).map(item => optionLabel(item, 'zh-CN')), ['无罕贵度', '平卡 · N', '银字 · R']);
  assert.deepEqual(ocg.slice(0, 3).map(item => optionLabel(item, 'en')), ['No rarity', 'Common · N', 'Rare · R']);
  assert.deepEqual(ocg.slice(0, 3).map(item => optionLabel(item, 'ja')), ['レアリティなし', 'ノーマル · N', 'レア · R']);
  assert.deepEqual(ocg.slice(-3).map(item => optionLabel(item, 'zh-CN')), ['红碎 · 20th', '金碎 · 25th', '万碎 · 10000']);
  assert.deepEqual(ocg.filter(item => ['sr', 'ur', 'gser'].includes(item.value)).map(item => optionLabel(item, 'zh-CN')),
    ['面闪 · SR', '金闪 · UR', '黄金碎 · GSER']);
  assert.deepEqual(parallelOptions.map(item => optionLabel(item, 'zh-CN')),
    ['无闪膜', '十字', '圆点', '碎片', '方块', '千年']);
  assert.deepEqual(parallelOptions.map(item => optionLabel(item, 'en')),
    ['No overlay', 'Cross', 'Dots', 'Shards', 'Squares', 'Millennium']);
  assert.deepEqual(parallelOptions.map(item => optionLabel(item, 'ja')),
    ['パラレルなし', 'クロス', 'ドット', '破片', 'スクエア', 'ミレニアム']);
  for (const locale of ['zh-CN', 'en', 'ja']) {
    const labels = cardPlaygroundLabels[locale];
    assert.deepEqual(stampOptions.map(item => optionLabel(item, locale)),
      [{ 'zh-CN': '无钢印', en: 'No stamp', ja: '刻印なし' }[locale], '20th', '25th', '10000']);
    for (const item of [...ocg, ...rarityChoices('rush-duel'), ...parallelOptions]) {
      assert.ok(item.names[locale]?.trim(), `${locale}: ${item.value}`);
    }
    assert.ok(labels.effects && labels.animate.label && labels.animate.hint);
    assert.deepEqual(Object.keys(labels.finishes), foilFinishes);
    assert.ok(Object.values(labels.finishes).every(Boolean));
  }
});

test('effect pickers use localized placeholders instead of empty menu options', () => {
  for (const locale of Object.keys(cardPlaygroundLabels)) {
    const pickers = finishPickers('yugioh', locale);
    assert.deepEqual(pickers.map(item => item.key), ['rarity', 'parallel', 'nameFinish', 'stamp']);
    for (const { label, placeholder, options } of pickers) {
      assert.ok(label && placeholder && label !== placeholder);
      assert.ok(options.every(item => item.value && item.label));
    }
    const [rarity, parallel, finish, stamp] = pickers;
    assert.deepEqual(rarity.options.map(item => item.value.choice), rarityChoices('yugioh').map(item => item.value).filter(Boolean));
    assert.deepEqual(parallel.options.map(item => item.value), parallelFilms);
    assert.deepEqual(finish.options.map(item => item.value), foilFinishes);
    assert.deepEqual(stamp.options.map(item => item.value), ['20th', '25th', '10000']);
    assert.deepEqual(finishPickers('rush-duel', locale).map(item => item.key), ['rarity', 'nameFinish']);
    assert.deepEqual(finishPickers('yugioh-series-2', locale), [finish]);
    assert.deepEqual(finishPickers('field-center', locale), []);
    assert.deepEqual(finishPickers('yugioh-back', locale), []);
  }
  assert.equal(rarityValue('', { nameFinish: 'silver' }), undefined);
});

test('selecting a rarity applies the matching name finish', () => {
  const expected = {
    '': ['n', 'sr'],
    silver: ['r', 'cr'],
    gold: ['ur', 'utr'],
    'silver-prism': ['ser', 'esr', 'pser', 'hr'],
    'gold-prism': ['gr', 'gser', 'rr'],
  };
  for (const [type, choices] of [['yugioh', ocgRarities], ['rush-duel', rushRarities]]) {
    for (const choice of choices) {
      const patch = rarityPatch(choice);
      assert.ok(expected[patch.nameFinish]?.includes(choice), choice);
      assert.equal(patch.rarity, choice);
      assert.equal(selectedRarity(type, patch.rarity, patch.nameFinish), choice);
    }
  }
  assert.deepEqual(rarityPatch(''), { rarity: '', nameFinish: '' });
});

const ocgChoice = data => selectedRarity('yugioh', data.rarity, data.nameFinish, data.stamp);
const choose = (data, choice) => applyControl('yugioh', data, rarityPatch(choice));

test('no rarity, N and R stay distinct when clearing the menu, editing the name or replacing JSON', () => {
  const original = cardExamples.find(item => item.type === 'yugioh').data;
  assert.equal(ocgChoice(original), '');
  const rare = choose(original, 'r');
  assert.deepEqual(rare, { ...original, rarity: 'r', nameFinish: 'silver' });
  const common = choose(rare, 'n');
  assert.deepEqual(common, { ...original, rarity: 'n', nameFinish: '' });
  assert.deepEqual(choose(common, undefined), choose(common, ''));
  assert.deepEqual(choose(common, ''), { ...original, rarity: '', nameFinish: '' });
  for (const rarity of ['', 'n', 'r']) {
    for (const nameFinish of ['', 'silver', 'blue-prism']) {
      assert.equal(ocgChoice({ rarity, nameFinish }), rarity);
    }
  }
  const preview = { ...rare, animateLight: true };
  Object.assign(preview, surfaceData('yugioh', { rarity: 'n' }));
  assert.equal(ocgChoice(preview), 'n');
  assert.equal(preview.nameFinish, '');
  assert.equal(preview.animateLight, false);
  Object.assign(preview, surfaceData('yugioh', { nameFinish: 'silver' }));
  assert.equal(preview.rarity, '');
  assert.equal(ocgChoice(preview), '');
  assert.equal(surfaceData('rush-duel', {}).rarity, '');
});

test('switching and clearing any film preserves every OCG rarity and shortcut', () => {
  for (const { value: choice } of rarityChoices('yugioh')) {
    const base = choose({ stamp: '', animateLight: true }, choice);
    let card = base;
    for (const parallel of [...parallelFilms, '']) {
      card = applyControl('yugioh', card, { parallel });
      assert.deepEqual(card, { ...base, parallel });
      assert.deepEqual(surfaceData('yugioh', card), card);
      assert.equal(ocgChoice(card), choice);
    }
  }
});

test('OCG shortcuts round-trip through PSER data, clear the film and preserve the light', () => {
  for (const parallel of ['', ...parallelFilms]) {
    const original = { rarity: 'ur', nameFinish: 'gold', stamp: '', parallel, animateLight: true, nameColor: '#123456' };
    let data = original;
    for (const [stamp, nameFinish] of [['20th', 'red-prism'], ['25th', 'gold-prism'], ['10000', 'red-prism']]) {
      data = choose({ ...data, parallel }, stamp);
      assert.deepEqual(data, { ...original, parallel: '', rarity: 'pser', nameFinish, stamp });
      assert.equal(ocgChoice(surfaceData('yugioh', JSON.parse(JSON.stringify(data)))), stamp);
      for (const choice of ['pser', 'ur', 'n', 'r', '']) {
        assert.deepEqual(choose({ ...data, parallel }, choice), { ...original, ...rarityPatch(choice), parallel: '', stamp: '' });
      }
    }
  }
});

test('only complete OCG combinations select a shortcut, and applying a regular rarity always clears the stamp', () => {
  const red = choose({ rarity: '', parallel: 'dot' }, '20th');
  assert.deepEqual(red, { rarity: 'pser', nameFinish: 'red-prism', stamp: '20th', parallel: '' });
  for (const patch of [{ nameFinish: 'blue-prism' }, { stamp: '25th' }, { stamp: '' }]) {
    const custom = applyControl('yugioh', red, patch);
    assert.equal(ocgChoice(custom), 'pser');
    assert.deepEqual(choose(custom, 'sr'), { ...custom, rarity: 'sr', nameFinish: '', stamp: '' });
    assert.deepEqual(choose(custom, 'pser'), { ...custom, nameFinish: 'silver-prism', stamp: '' });
  }
  assert.equal(ocgChoice(applyControl('yugioh', red, { stamp: '10000' })), '10000');
  assert.equal(ocgChoice({ ...red, stamp: 10000 }), 'pser');
  assert.equal(ocgChoice({ ...red, rarity: 'ser' }), 'ser');
  assert.equal(selectedRarity('rush-duel', 'pser', 'red-prism', '20th'), 'pser');
  for (const rarity of ['20th', '25th', '10000']) assert.equal(ocgChoice({ ...red, rarity }), '');
});

test('selecting or clearing any regular OCG rarity resets both the film and a manually selected stamp', () => {
  const custom = { name: '青眼白龙', nameColor: '#123456', rarity: 'ur', nameFinish: 'blue-prism', stamp: '25th', animateLight: true };
  let card = custom;
  for (const parallel of [...parallelFilms, '']) {
    card = applyControl('yugioh', card, { parallel });
    assert.deepEqual(card, { ...custom, parallel });
    for (const choice of [...ocgRarities, '', undefined]) {
      assert.deepEqual(choose(card, choice), { ...custom, ...rarityPatch(choice), parallel: '', stamp: '' });
    }
  }
});

test('only the modern OCG example has a stamp and it can be changed independently', () => {
  for (const { type, data } of cardExamples) {
    assert.equal(data.stamp, type === 'yugioh' ? '' : undefined);
  }
  const base = { rarity: 'pser', parallel: 'cross', nameFinish: 'silver-prism', animateLight: true };
  let stamped = base;
  for (const stamp of stampChoices.filter(Boolean)) {
    stamped = applyControl('yugioh', stamped, { stamp });
    assert.deepEqual(stamped, { ...base, stamp });
    assert.deepEqual(surfaceData('yugioh', stamped), stamped);
    assert.deepEqual(choose(stamped, 'n'), { ...stamped, rarity: 'n', nameFinish: '', parallel: '', stamp: '' });
    for (const patch of [{ parallel: 'dot' }, { nameFinish: 'gold' }, { animateLight: false }]) {
      assert.deepEqual(applyControl('yugioh', stamped, patch), { ...stamped, ...patch });
    }
  }
  assert.deepEqual(applyControl('yugioh', stamped, { stamp: '' }), { ...base, stamp: '' });
  const preview = surfaceData('yugioh', stamped);
  Object.assign(preview, surfaceData('yugioh', base));
  assert.deepEqual(preview, { ...base, stamp: '' });
});

test('pasting JSON replaces the previous film, including explicit empty or invalid selections', () => {
  const preview = { rarity: 'sr', parallel: 'cross' };
  for (const [input, expected] of [
    [{ rarity: 'sr' }, ''],
    [{ rarity: 'ur', parallel: 'shard' }, 'shard'],
    [{ rarity: 'ur', parallel: 'millennium' }, 'millennium'],
    [{ rarity: 'ur', parallel: '' }, ''],
    [{ rarity: 'npr' }, ''],
    [{ rarity: 'dt-dot' }, ''],
    [{ rarity: 'sr', parallel: 'pr' }, ''],
    [{ rarity: 'sr', parallel: 'dt-shard' }, ''],
    [{ rarity: 'sr', parallel: 'unknown' }, ''],
    [{ rarity: 'sr', parallel: null }, ''],
  ]) {
    Object.assign(preview, surfaceData('yugioh', input));
    assert.equal(preview.parallel, expected);
  }
  for (const type of ['rush-duel', 'yugioh-series-2', 'yugioh-back', 'field-center']) {
    assert.deepEqual(surfaceData(type, { rarity: 'sr' }), { rarity: 'sr' });
    assert.deepEqual(applyControl(type, {}, rarityPatch('sr')), rarityPatch('sr'));
  }
});

test('manual finishes keep the selected surface and unsupported values stay unselected', () => {
  assert.equal(selectedRarity('yugioh', 'utr', 'silver'), 'utr');
  for (const finish of foilFinishes) {
    assert.equal(selectedRarity('yugioh', 'esr', finish), 'esr');
    assert.equal(selectedRarity('rush-duel', 'rr', finish), 'rr');
  }
  assert.equal(selectedRarity('rush-duel', 'rr', ''), 'rr');
  assert.equal(selectedRarity('yugioh', '', 'gold'), '');
  assert.equal(selectedRarity('rush-duel', 'n', ''), '');
  assert.equal(selectedRarity('rush-duel', 'r', 'silver'), '');
  assert.equal(selectedRarity('rush-duel', '', 'silver'), '');
  assert.equal(selectedRarity('rush-duel', 'utr', 'gold'), '');
  assert.equal(selectedRarity('rush-duel', 'esr', 'silver-prism'), '');
  assert.equal(selectedRarity('yugioh-series-2', 'sr', 'silver'), '');
});
