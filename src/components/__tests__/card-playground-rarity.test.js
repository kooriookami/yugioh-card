import assert from 'node:assert/strict';
import test from 'node:test';
import { foilFinishes } from 'yugioh-card/src/card/foil';
import { ocgRarities, rushRarities } from 'yugioh-card/src/card/rarity-light';
import { cardPlaygroundLabels } from '../card-playground-labels.js';
import { rarityChoices, rarityPatch, selectedRarity } from '../card-playground-rarity.js';

test('Playground rarity choices cover the supported surfaces and every locale', () => {
  assert.deepEqual(rarityChoices('yugioh'), ['n', 'r', ...ocgRarities]);
  assert.deepEqual(rarityChoices('rush-duel'), rushRarities);
  for (const type of ['yugioh-series-2', 'yugioh-back', 'field-center']) {
    assert.deepEqual(rarityChoices(type), []);
  }
  for (const labels of Object.values(cardPlaygroundLabels)) {
    for (const rarity of [...rarityChoices('yugioh'), ...rushRarities]) assert.ok(labels.rarities[rarity]);
    assert.deepEqual(Object.keys(labels.finishes), ['', ...foilFinishes]);
    assert.ok(Object.values(labels.finishes).every(Boolean));
  }
});

test('selecting a rarity applies the matching name finish', () => {
  const expected = {
    '': ['n', 'sr', 'npr', 'dt-dot', 'dt-shard', 'dt-square'],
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

test('switching DT patterns resets manual foil to plain ink and preserves the name and custom color', () => {
  const card = { name: '青眼白龙', nameColor: '#123456', ...rarityPatch('ur') };
  for (const rarity of ['dt-dot', 'dt-shard', 'dt-square']) {
    Object.assign(card, rarityPatch(rarity));
    assert.deepEqual(card, { name: '青眼白龙', nameColor: '#123456', rarity, nameFinish: '' });
    card.nameFinish = rarity === 'dt-dot' ? 'silver' : 'silver-prism';
    assert.equal(selectedRarity('yugioh', card.rarity, card.nameFinish), rarity);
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
