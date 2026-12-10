const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../js/forms.js');

const VULPIX = ['vulpix', 'vulpix-alola'];
const MEOWTH = ['meowth', 'meowth-alola', 'meowth-galar'];
const TAUROS = ['tauros', 'tauros-paldea-combat-breed', 'tauros-paldea-blaze-breed', 'tauros-paldea-aqua-breed'];
const WOOPER = ['wooper', 'wooper-paldea'];
const GROWLITHE = ['growlithe', 'growlithe-hisui'];
const BASCULIN = ['basculin-red-striped', 'basculin-blue-striped', 'basculin-white-striped'];

const egg = (game, parent, baseSpecies, baseVarieties, everstone = false, mother = true) =>
  F.eggForm({ game, parent, baseSpecies, baseVarieties, everstone, mother });

test('regionOf reads suffixes and regional evolutions', () => {
  assert.equal(F.regionOf('vulpix-alola'), 'alola');
  assert.equal(F.regionOf('tauros-paldea-blaze-breed'), 'paldea');
  assert.equal(F.regionOf('darmanitan-galar-standard'), 'galar');
  assert.equal(F.regionOf('perrserker'), 'galar');
  assert.equal(F.regionOf('overqwil'), 'hisui');
  assert.equal(F.regionOf('vulpix'), null);
});

test('Hisuian parent in SV: standard form unless it holds an Everstone', () => {
  assert.equal(egg('sv', 'arcanine-hisui', 'growlithe', GROWLITHE).form, 'growlithe');
  assert.deepEqual(egg('sv', 'arcanine-hisui', 'growlithe', GROWLITHE, true), { form: 'growlithe-hisui', how: 'everstone', parentForm: 'growlithe-hisui' });
});

test('Everstone works on the father too', () => {
  assert.equal(egg('sv', 'ninetales-alola', 'vulpix', VULPIX, true, false).form, 'vulpix-alola');
});

test('native region form hatches by default', () => {
  assert.equal(egg('usum', 'vulpix', 'vulpix', VULPIX).form, 'vulpix-alola');
  assert.equal(egg('swsh', 'persian-alola', 'meowth', MEOWTH).form, 'meowth-galar');
  assert.equal(egg('swsh', 'persian-alola', 'meowth', MEOWTH, true).form, 'meowth-alola');
  assert.equal(egg('sv', 'quagsire', 'wooper', WOOPER).form, 'wooper-paldea');
  assert.equal(egg('sv', 'quagsire', 'wooper', WOOPER, true).form, 'wooper');
});

test('regional evolution counts as its region (Perrserker → Galarian Meowth only with Everstone outside Galar)', () => {
  assert.equal(egg('sv', 'perrserker', 'meowth', MEOWTH).form, 'meowth');
  assert.equal(egg('sv', 'perrserker', 'meowth', MEOWTH, true).form, 'meowth-galar');
  assert.equal(egg('swsh', 'perrserker', 'meowth', MEOWTH).form, 'meowth-galar');
});

test('Tauros in SV: Kantonian gives Combat Breed, Paldean keeps its breed', () => {
  assert.equal(egg('sv', 'tauros', 'tauros', TAUROS).form, 'tauros-paldea-combat-breed');
  assert.equal(egg('sv', 'tauros', 'tauros', TAUROS, true).form, 'tauros');
  assert.equal(egg('sv', 'tauros-paldea-blaze-breed', 'tauros', TAUROS).form, 'tauros-paldea-blaze-breed');
});

test('evolution-only regional forms hatch as the standard baby', () => {
  const r = egg('sv', 'raichu-alola', 'pichu', ['pichu'], true);
  assert.equal(r.form, 'pichu');
  assert.equal(r.how, 'evo-only');
  assert.equal(egg('sv', 'typhlosion-hisui', 'cyndaquil', ['cyndaquil'], true).how, 'evo-only');
});

test('Basculin: stripes follow the mother, White-Striped always passes', () => {
  assert.equal(egg('sv', 'basculin-blue-striped', 'basculin', BASCULIN).form, 'basculin-blue-striped');
  assert.equal(egg('sv', 'basculin-white-striped', 'basculin', BASCULIN).form, 'basculin-white-striped');
  assert.equal(egg('swsh', 'basculegion-male', 'basculin', BASCULIN).how, 'white-striped');
});

test('formLabel and parseFormQuery', () => {
  assert.equal(F.formLabel('vulpix-alola', 'vulpix'), 'Alolan Vulpix');
  assert.equal(F.formLabel('tauros-paldea-combat-breed', 'tauros'), 'Paldean Tauros (Combat Breed)');
  assert.equal(F.formLabel('oricorio-pom-pom', 'oricorio'), 'Oricorio (Pom Pom)');
  assert.equal(F.formLabel('garchomp', 'garchomp'), 'Garchomp');
  assert.deepEqual(F.parseFormQuery('Hisuian Growlithe'), { species: 'growlithe', region: 'hisui' });
  assert.deepEqual(F.parseFormQuery('vulpix alolan'), { species: 'vulpix', region: 'alola' });
  assert.equal(F.parseFormQuery('garchomp'), null);
});

test('battle-only forms are filtered from breeding lists', () => {
  assert.equal(F.isBreedableForm('charizard-mega-x'), false);
  assert.equal(F.isBreedableForm('raticate-totem-alola'), false);
  assert.equal(F.isBreedableForm('pikachu-original-cap'), false);
  assert.equal(F.isBreedableForm('growlithe-hisui'), true);
  assert.equal(F.isBreedableForm('tauros-paldea-aqua-breed'), true);
});
