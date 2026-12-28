import assert from 'node:assert/strict';
import test from 'node:test';
import { foilFinishes } from 'yugioh-card/src/card/foil';
import { ocgRarities, parallelFilms, resolveParallel, rushRarities } from 'yugioh-card/src/card/rarity-light';
import { cardExamples } from '../../assets/demo/examples.js';
import { optionLabel, parallelOptions, stampOptions } from '../../config/rarity-pairings.js';
import { cardPlaygroundLabels } from '../card-playground-labels.js';
import { applyControl, rarityChoices, rarityPatch, selectedRarity, stampChoices, surfaceData } from '../card-playground-rarity.js';

test('Playground lists rarities in ascending display order and covers all supported finishes', () => {
  const ocg = rarityChoices('yugioh');
  assert.deepEqual(ocg.map(item => item.value), [
    'n', 'r', 'sr', 'ur', 'gr', 'utr', 'cr', 'ser', 'gser', 'esr', 'hr', 'pser', '20th', '25th', '10000',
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
  assert.deepEqual(ocg.slice(-3).map(item => optionLabel(item, 'zh-CN')), ['红碎 · 20th', '金碎 · 25th', '万碎 · 10000']);
  assert.deepEqual(ocg.filter(item => ['sr', 'ur', 'gser'].includes(item.value)).map(item => optionLabel(item, 'zh-CN')),
    ['面闪 · SR', '金闪 · UR', '黄金碎 · GSER']);
  assert.deepEqual(parallelOptions.map(item => optionLabel(item, 'zh-CN')),
    ['无闪膜', '十字 · PR', '圆点 · DT', '碎片 · DT', '方块 · DT']);
  for (const locale of ['zh-CN', 'en', 'ja']) {
    const labels = cardPlaygroundLabels[locale];
    assert.deepEqual(stampOptions.map(item => optionLabel(item, locale)),
      [{ 'zh-CN': '无钢印', en: 'No stamp', ja: '刻印なし' }[locale], '20th', '25th', '10000']);
    for (const item of [...ocg, ...rarityChoices('rush-duel'), ...parallelOptions]) {
      assert.ok(item.names[locale]?.trim(), `${locale}: ${item.value}`);
    }
    assert.ok(labels.effects && labels.parallel && labels.stamp);
    assert.deepEqual(Object.keys(labels.finishes), ['', ...foilFinishes]);
    assert.ok(Object.values(labels.finishes).every(Boolean));
  }
});

test('selecting a rarity applies the matching name finish', () => {
  const expected = {
    '': ['n', 'sr'],
    silver: ['r', 'cr'],
    gold: ['ur', 'utr'],
    'silver-prism': ['ser', 'esr', 'pser', 'hr'],
    'gold-prism': ['gr', 'gser', 'rr'],
  };
  for (const [type, choices] of [['yugioh', ['n', 'r', ...ocgRarities]], ['rush-duel', rushRarities]]) {
    for (const choice of choices) {
      const patch = rarityPatch(choice);
      assert.ok(expected[patch.nameFinish]?.includes(choice), choice);
      assert.equal(patch.rarity, ['n', 'r'].includes(choice) ? '' : choice);
      assert.equal(selectedRarity(type, patch.rarity, patch.nameFinish), choice);
    }
  }
  assert.deepEqual(rarityPatch(''), { rarity: '', nameFinish: '' });
});

const ocgChoice = data => selectedRarity('yugioh', data.rarity, data.nameFinish, data.stamp);
const choose = (data, choice) => applyControl('yugioh', data, rarityPatch(choice, ocgChoice(data)));

test('PR and DT examples combine a configured OCG pairing with an independent film', () => {
  for (const { value: parallel, examples } of parallelOptions.filter(item => item.value)) {
    assert.ok(examples.length > 0);
    for (const choice of examples) {
      const pairing = rarityChoices('yugioh').find(item => item.value === choice);
      assert.ok(pairing, `${choice} + ${parallel}`);
      const card = applyControl('yugioh', choose({}, choice), { parallel });
      assert.deepEqual(card, { ...pairing.data, parallel });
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

test('only complete OCG combinations select a shortcut or remove its stamp on a rarity change', () => {
  const red = choose({ rarity: 'dt-dot' }, '20th');
  assert.deepEqual(red, { rarity: 'pser', nameFinish: 'red-prism', stamp: '20th', parallel: '' });
  for (const patch of [{ nameFinish: 'blue-prism' }, { stamp: '25th' }, { stamp: '' }]) {
    const custom = applyControl('yugioh', red, patch);
    assert.equal(ocgChoice(custom), 'pser');
    assert.deepEqual(choose(custom, 'sr'), { ...custom, rarity: 'sr', nameFinish: '' });
  }
  assert.equal(ocgChoice(applyControl('yugioh', red, { stamp: '10000' })), '10000');
  assert.equal(ocgChoice({ ...red, stamp: 10000 }), 'pser');
  assert.equal(ocgChoice({ ...red, rarity: 'ser' }), 'ser');
  assert.equal(selectedRarity('rush-duel', 'pser', 'red-prism', '20th'), 'pser');
  for (const rarity of ['20th', '25th', '10000']) assert.equal(ocgChoice({ ...red, rarity }), '');
});

test('changing a film preserves the base and custom name, selecting or clearing a rarity removes the film', () => {
  const custom = { name: '青眼白龙', nameColor: '#123456', rarity: 'ur', nameFinish: 'blue-prism', animateLight: true };
  let card = custom;
  for (const parallel of [...parallelFilms, '']) {
    card = applyControl('yugioh', card, { parallel });
    assert.deepEqual(card, { ...custom, parallel });
    for (const choice of ['n', 'r', ...ocgRarities, '']) {
      assert.deepEqual(choose(card, choice), { ...custom, ...rarityPatch(choice), parallel: '' });
    }
  }
});

test('only the modern OCG example has a stamp and it can be changed independently', () => {
  for (const { type, data } of cardExamples) {
    assert.equal(data.stamp, type === 'yugioh' ? '' : undefined);
  }
  const base = { rarity: 'pser', parallel: 'pr', nameFinish: 'silver-prism', animateLight: true };
  let stamped = base;
  for (const stamp of stampChoices.filter(Boolean)) {
    stamped = applyControl('yugioh', stamped, { stamp });
    assert.deepEqual(stamped, { ...base, stamp });
    assert.deepEqual(surfaceData('yugioh', stamped), stamped);
    assert.deepEqual(choose(stamped, 'n'), { ...stamped, rarity: '', nameFinish: '', parallel: '' });
    for (const patch of [{ parallel: 'dt-dot' }, { nameFinish: 'gold' }, { animateLight: false }]) {
      assert.deepEqual(applyControl('yugioh', stamped, patch), { ...stamped, ...patch });
    }
  }
  assert.deepEqual(applyControl('yugioh', stamped, { stamp: '' }), { ...base, stamp: '' });
  const preview = surfaceData('yugioh', stamped);
  Object.assign(preview, surfaceData('yugioh', base));
  assert.deepEqual(preview, { ...base, stamp: '' });
});

test('legacy films display with a plain base and migrate when the rarity or film is edited', () => {
  for (const parallel of parallelFilms) {
    const rarity = parallel === 'pr' ? 'npr' : parallel;
    for (const [nameFinish, selected] of [['', 'n'], ['silver', 'r'], ['red', '']]) {
      const input = { rarity, nameFinish };
      const preview = surfaceData('yugioh', input);
      assert.deepEqual(preview, { rarity: '', parallel, nameFinish, stamp: '' });
      assert.equal(selectedRarity('yugioh', preview.rarity, preview.nameFinish), selected);
      assert.deepEqual(applyControl('yugioh', input, { stamp: '20th' }), { ...input, stamp: '20th' });
      assert.deepEqual(applyControl('yugioh', input, { nameFinish: 'blue' }), { rarity, nameFinish: 'blue' });
      assert.deepEqual(applyControl('yugioh', input, rarityPatch('ur')), { rarity: 'ur', parallel: '', nameFinish: 'gold' });
      assert.deepEqual(applyControl('yugioh', input, { parallel: '' }), { rarity: '', parallel: '', nameFinish });
    }
  }
});

test('pasting JSON replaces the previous film, including explicit empty or invalid selections', () => {
  const preview = { rarity: 'sr', parallel: 'pr' };
  for (const [input, expected] of [
    [{ rarity: 'dt-dot' }, 'dt-dot'],
    [{ rarity: 'sr' }, ''],
    [{ rarity: 'npr', parallel: 'dt-shard' }, 'dt-shard'],
    [{ rarity: 'npr', parallel: '' }, ''],
    [{ rarity: 'npr', parallel: 'unknown' }, ''],
    [{ rarity: 'sr', parallel: null }, ''],
  ]) {
    Object.assign(preview, surfaceData('yugioh', input));
    assert.equal(resolveParallel(preview), expected);
  }
  for (const type of ['rush-duel', 'yugioh-series-2', 'yugioh-back', 'field-center']) {
    assert.deepEqual(surfaceData(type, { rarity: 'npr' }), { rarity: 'npr' });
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
  assert.equal(selectedRarity('yugioh', 'r', ''), '');
  assert.equal(selectedRarity('rush-duel', '', 'silver'), '');
  assert.equal(selectedRarity('rush-duel', 'utr', 'gold'), '');
  assert.equal(selectedRarity('rush-duel', 'esr', 'silver-prism'), '');
  assert.equal(selectedRarity('yugioh-series-2', 'sr', 'silver'), '');
});
