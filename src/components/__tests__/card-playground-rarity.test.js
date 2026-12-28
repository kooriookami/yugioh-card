import assert from 'node:assert/strict';
import test from 'node:test';
import { foilFinishes } from 'yugioh-card/src/card/foil';
import { ocgRarities, parallelFilms, resolveParallel, rushRarities } from 'yugioh-card/src/card/rarity-light';
import { cardExamples } from '../../assets/demo/examples.js';
import { cardPlaygroundLabels } from '../card-playground-labels.js';
import { applyControl, rarityChoices, rarityPatch, selectedRarity, stampChoices, surfaceData } from '../card-playground-rarity.js';

test('Playground rarity choices cover the supported surfaces and every locale', () => {
  assert.deepEqual(rarityChoices('yugioh'), ['n', 'r', ...ocgRarities]);
  assert.deepEqual(stampChoices, ['', '20th', '25th', '10000']);
  for (const film of ['npr', ...parallelFilms]) assert.ok(!rarityChoices('yugioh').includes(film));
  assert.deepEqual(rarityChoices('rush-duel'), rushRarities);
  for (const type of ['yugioh-series-2', 'yugioh-back', 'field-center']) {
    assert.deepEqual(rarityChoices(type), []);
  }
  for (const labels of Object.values(cardPlaygroundLabels)) {
    for (const rarity of [...rarityChoices('yugioh'), ...rushRarities]) assert.ok(labels.rarities[rarity]);
    assert.ok(labels.effects && labels.parallel);
    assert.deepEqual(Object.keys(labels.parallels), ['', ...parallelFilms]);
    assert.ok(Object.values(labels.parallels).every(Boolean));
    assert.deepEqual(Object.keys(labels.finishes), ['', ...foilFinishes]);
    assert.ok(Object.values(labels.finishes).every(Boolean));
    assert.ok(labels.stamp && stampChoices.every(stamp => labels.stamps[stamp]));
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
  for (const type of ['yugioh', 'rush-duel']) {
    for (const choice of rarityChoices(type)) {
      const patch = rarityPatch(choice);
      assert.ok(expected[patch.nameFinish]?.includes(choice), choice);
      assert.equal(patch.rarity, ['n', 'r'].includes(choice) ? '' : choice);
      assert.equal(selectedRarity(type, patch.rarity, patch.nameFinish), choice);
    }
  }
  assert.deepEqual(rarityPatch(''), { rarity: '', nameFinish: '' });
});

test('changing a film leaves the base and custom name alone, changing the base keeps the film', () => {
  const custom = { name: '青眼白龙', nameColor: '#123456', rarity: 'ur', nameFinish: 'blue-prism', animateLight: true };
  let card = custom;
  for (const parallel of [...parallelFilms, '']) {
    card = applyControl('yugioh', card, { parallel });
    assert.deepEqual(card, { ...custom, parallel });
    for (const choice of ['n', 'r', 'sr', 'ur', 'pser', 'gser', '']) {
      assert.deepEqual(applyControl('yugioh', card, rarityPatch(choice)), { ...custom, ...rarityPatch(choice), parallel });
    }
  }
});

test('only the modern OCG example has a stamp and it can be changed independently', () => {
  for (const { type, data } of cardExamples) {
    assert.equal(data.stamp, type === 'yugioh' ? '' : undefined);
  }
  const base = { rarity: 'pser', parallel: 'pr', nameFinish: 'red-prism', animateLight: true };
  let stamped = base;
  for (const stamp of stampChoices.filter(Boolean)) {
    stamped = applyControl('yugioh', stamped, { stamp });
    assert.deepEqual(stamped, { ...base, stamp });
    assert.deepEqual(surfaceData('yugioh', stamped), stamped);
    for (const patch of [rarityPatch('n'), { parallel: 'dt-dot' }, { nameFinish: 'gold' }, { animateLight: false }]) {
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
      assert.deepEqual(applyControl('yugioh', input, rarityPatch('ur')), { rarity: 'ur', parallel, nameFinish: 'gold' });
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
