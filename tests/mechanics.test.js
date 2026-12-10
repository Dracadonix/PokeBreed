const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/mechanics.js');

const all = v => Object.fromEntries(M.STAT_KEYS.map(s => [s, v]));
const parent = (ivs, item = 'none', extra = {}) => ({ ivs, item, ...extra });
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('two 6IV parents + Destiny Knot → 1/32 for a 6IV egg', () => {
  close(M.ivProbability(all(31), parent(all(31), 'destiny-knot'), parent(all(31))), 1 / 32);
});
test('6IV + 0IV parent with knot → 1/1024 for 6IV', () => {
  close(M.ivProbability(all(31), parent(all(31), 'destiny-knot'), parent(all(0))), Math.pow(0.5, 5) / 32);
});
test('no knot: 3 inherited, 3 random', () => {
  close(M.ivProbability(all(31), parent(all(31)), parent(all(31))), Math.pow(1 / 32, 3));
});
test('power item still inherits 3 stats total without knot', () => {
  close(M.ivProbability(all(31), parent(all(31), 'power-anklet'), parent(all(31))), Math.pow(1 / 32, 3));
});
test('don\'t-care stats always match', () => {
  close(M.ivProbability(all(null), parent(all(5)), parent(all(7))), 1);
});
test('5IV target with 0 Spe from matching parents + knot', () => {
  const t = { ...all(31), spe: 0 };
  close(M.ivProbability(t, parent(t, 'destiny-knot'), parent(t)), 1 / 32);
});
test('nature: everstone holder matters', () => {
  close(M.natureProbability('adamant', { item: 'everstone', nature: 'adamant' }, { item: 'none' }), 1);
  close(M.natureProbability('adamant', { item: 'everstone', nature: 'jolly' }, { item: 'none' }), 0);
  close(M.natureProbability('adamant', { item: 'none' }, { item: 'none' }), 1 / 25);
  close(M.natureProbability('adamant', { item: 'everstone', nature: 'adamant' }, { item: 'everstone', nature: 'jolly' }), 0.5);
});
test('hidden ability passes from the female or the non-Ditto parent', () => {
  close(M.abilityProbability('hidden', { role: 'female', hasHA: true }, { role: 'male' }), 0.6);
  close(M.abilityProbability('hidden', { role: 'male', hasHA: true }, { role: 'female' }), 0);
  close(M.abilityProbability('hidden', { role: 'male', hasHA: true }, { role: 'ditto' }), 0.6);
});
test('shiny odds', () => {
  close(1 / M.shinyProbability({ masuda: true }), 683.08, 0.01);
  close(1 / M.shinyProbability({ masuda: true, charm: true }), 512.44, 0.01);
  close(1 / M.shinyProbability({}), 4096, 1e-6);
});
test('stat formula matches known Garchomp values at Lv50', () => {
  assert.equal(M.calcStat('atk', 130, 31, 252, 50, 1.1), 200);
  assert.equal(M.calcStat('hp', 108, 31, 0, 50, 1), 183);
  assert.ok(M.ivRange('atk', 130, 200, 252, 50, 1.1).includes(31));
});
test('species compatibility', () => {
  const sp = (eggGroups, genderRate = 4) => ({ eggGroups, genderRate });
  assert.equal(M.speciesCompatible(sp(['monster', 'dragon']), sp(['dragon'])).ok, true);
  assert.equal(M.speciesCompatible(sp(['monster']), sp(['water1'])).ok, false);
  assert.equal(M.speciesCompatible(sp(['mineral'], -1), sp(['ditto'], -1)).ok, true);
  assert.equal(M.speciesCompatible(sp(['mineral'], -1), sp(['mineral'])).ok, false);
  assert.equal(M.speciesCompatible(sp(['no-eggs']), sp(['ditto'], -1)).ok, false);
});
test('eggs for confidence', () => {
  assert.equal(M.eggsForConfidence(1 / 32, 0.5), 22);
});
