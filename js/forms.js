/* ============================================================
 * OMNI-MONOLITH — FORMS ENGINE
 * Regional forms (Alolan, Galarian, Hisuian, Paldean) and other
 * alternate forms: which form an Egg hatches as, and why.
 * Pure functions, no DOM or network, so they can be unit tested.
 *
 * Rules (Bulbapedia "Regional form" + "Pokémon breeding", Serebii):
 *  - An Egg normally hatches as the form native to the region of the
 *    game you breed in (Alolan in SM/USUM, Galarian in SwSh, Paldean in
 *    SV). Species with no native form there hatch in their standard form.
 *  - If a parent of the same evolution line holds an Everstone, the baby
 *    takes that parent's form instead (the same Everstone also passes
 *    that parent's nature). This works on a male too.
 *  - Regional evolutions (Perrserker, Sirfetch'd, Overqwil, Clodsire…)
 *    count as their regional form.
 *  - Forms that only exist further up the line (Alolan Raichu, Hisuian
 *    Typhlosion…) can't hatch: the Egg is the standard baby.
 *  - White-Striped Basculin / Basculegion as the mother (or the parent
 *    bred with Ditto) always give White-Striped Basculin.
 *  - Some cosmetic forms (Basculin stripes, Oricorio, Shellos, Flabébé)
 *    copy the mother, or the parent bred with Ditto.
 * ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Forms = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const REGIONS = { alola: 'Alolan', galar: 'Galarian', hisui: 'Hisuian', paldea: 'Paldean' };

  // Region whose forms hatch by default in each game (null = no regional forms there).
  const GAME_REGION = { sv: 'paldea', swsh: 'galar', usum: 'alola', sm: 'alola', bdsp: null, oras: null, xy: null };
  // Regions whose forms can exist in each game at all.
  const GAME_REGIONS_PRESENT = {
    sv: ['alola', 'galar', 'hisui', 'paldea'], swsh: ['alola', 'galar'], usum: ['alola'], sm: ['alola'],
    bdsp: [], oras: [], xy: []
  };

  // Evolutions that only regional forms have.
  const REGIONAL_EVOS = {
    perrserker: 'galar', sirfetchd: 'galar', 'mr-rime': 'galar', cursola: 'galar', obstagoon: 'galar',
    runerigus: 'galar', overqwil: 'hisui', sneasler: 'hisui', clodsire: 'paldea'
  };

  // Forms that are battle-only, event-only or one-of-a-kind: never bred, never hatched.
  const UNBREEDABLE_FORM = /-(mega|mega-x|mega-y|gmax|totem|primal|starter|cap|cosplay|rock-star|belle|pop-star|phd|libre|eternal|eternamax|busted|ash|battle-bond|zen|galar-zen|crowned|hero|school|meteor|noice|hangry|stellar|terastal|.*-mask|dada|ultra|dusk-mane|dawn-wings|origin|therian|sky|black|white|resolute|pirouette|complete|10|50-power-construct|10-power-construct|unbound)$/;

  // Cosmetic forms the mother (or the parent bred with Ditto) passes on.
  const MOTHER_FORM_LINES = ['basculin', 'oricorio', 'shellos', 'gastrodon', 'flabebe', 'floette', 'florges'];

  // Plain-English notes for alternate forms that are not regional.
  const FORM_NOTES = {
    basculin: 'Red- and Blue-Striped pass from the mother (or the parent bred with Ditto). White-Striped Basculin or Basculegion as that parent always gives White-Striped, in any game.',
    basculegion: 'Eggs are Basculin. Basculegion as the mother (or bred with Ditto) always gives White-Striped Basculin.',
    oricorio: 'The style (Baile, Pom-Pom, Pa\'u, Sensu) passes from the mother, or the parent bred with Ditto. Nectar changes it after hatching.',
    shellos: 'East or West Sea passes from the mother, or the parent bred with Ditto.',
    gastrodon: 'Eggs are Shellos. East or West Sea passes from the mother, or the parent bred with Ditto.',
    flabebe: 'The flower colour passes from the mother, or the parent bred with Ditto.',
    floette: 'Eggs are Flabébé in the mother\'s colour. Eternal Flower Floette can\'t breed.',
    florges: 'Eggs are Flabébé in the mother\'s colour.',
    minior: 'The core colour is random on every egg.',
    spinda: 'The spot pattern is random on every egg.',
    tandemaus: 'Family of Three or Four is decided when Tandemaus evolves, not by breeding.',
    maushold: 'Eggs are Tandemaus. Family of Three or Four is decided when it evolves.',
    dunsparce: 'Two- or Three-Segment Dudunsparce is decided when it evolves.',
    dudunsparce: 'Eggs are Dunsparce. The segment count is decided when it evolves.',
    toxel: 'Amped or Low Key Toxtricity depends on Toxel\'s nature when it evolves. Pick the nature with the Everstone.',
    toxtricity: 'Eggs are Toxel. Amped or Low Key depends on the nature when it evolves, so set the nature with the Everstone.',
    rockruff: 'Midday, Midnight or Dusk Lycanroc depends on the time of day (and Own Tempo for Dusk) when it evolves.',
    lycanroc: 'Eggs are Rockruff. The form depends on the time of day when it evolves.',
    milcery: 'Alcremie\'s look depends on the Sweet and how you spin when it evolves.',
    alcremie: 'Eggs are Milcery. The look depends on the Sweet and the spin when it evolves.',
    sinistea: 'Eggs always hatch Phony Form, even from Antique parents.',
    polteageist: 'Eggs are Sinistea, always Phony Form.',
    espurr: 'Meowstic\'s look follows its gender.',
    meowstic: 'Eggs are Espurr. Male and female Meowstic look different and have different moves.',
    indeedee: 'The form follows the baby\'s gender.',
    lechonk: 'Oinkologne\'s look follows its gender.',
    oinkologne: 'Eggs are Lechonk. The form follows the gender.',
    'nidoran-f': 'Eggs are Nidoran♀ or Nidoran♂, 50/50.',
    nidorina: 'Can\'t breed (Undiscovered). Breed Nidoran♀ instead.',
    nidoqueen: 'Can\'t breed (Undiscovered). Breed Nidoran♀ instead.',
    volbeat: 'With Illumise, eggs are Volbeat or Illumise, 50/50.',
    illumise: 'Eggs are Volbeat or Illumise, 50/50.',
    scatterbug: 'Vivillon\'s wing pattern comes from the game\'s location setting, not the parents.',
    vivillon: 'Eggs are Scatterbug. The pattern comes from the game\'s location setting, not the parents.',
    pikachu: 'Cap and Cosplay Pikachu can\'t breed. Eggs are Pichu.',
    tauros: 'In Scarlet/Violet, Kantonian Tauros without an Everstone gives Combat Breed. A Paldean breed or an Everstone keeps the parent\'s breed.'
  };

  /** 'vulpix-alola' → 'alola'; 'perrserker' → 'galar'; 'vulpix' → null */
  function regionOf(name) {
    name = String(name || '');
    if (REGIONAL_EVOS[name]) return REGIONAL_EVOS[name];
    const m = name.match(/-(alola|galar|hisui|paldea)(?:-|$)/);
    return m ? m[1] : null;
  }

  function isBreedableForm(name) {
    name = String(name || '');
    return !UNBREEDABLE_FORM.test(name) && !/-(totem|mega|gmax|primal)(?:-|$)/.test(name);
  }

  /**
   * Friendly name for a Pokémon form.
   * ('vulpix-alola','vulpix') → 'Alolan Vulpix'
   * ('tauros-paldea-combat-breed','tauros') → 'Paldean Tauros (Combat Breed)'
   * ('oricorio-pom-pom','oricorio') → 'Oricorio (Pom Pom)'
   */
  function formLabel(name, speciesName) {
    const pretty = s => String(s || '').split('-').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    name = String(name || '');
    speciesName = speciesName || name;
    if (name === speciesName) return pretty(name);
    let rest = name.startsWith(speciesName + '-') ? name.slice(speciesName.length + 1) : name;
    const region = (rest.match(/^(alola|galar|hisui|paldea)(?:-|$)/) || [])[1];
    if (region) rest = rest.slice(region.length).replace(/^-/, '');
    const base = (region ? REGIONS[region] + ' ' : '') + pretty(speciesName);
    return rest ? `${base} (${pretty(rest)})` : base;
  }

  /**
   * Parse what someone typed into a species + region request.
   * 'alolan vulpix' / 'vulpix alola' / 'vulpix-alolan' → { species: 'vulpix', region: 'alola' }
   */
  function parseFormQuery(q) {
    const s = String(q || '').trim().toLowerCase().replace(/[_\s]+/g, '-');
    const ADJ = { alolan: 'alola', alola: 'alola', galarian: 'galar', galar: 'galar', hisuian: 'hisui', hisui: 'hisui', paldean: 'paldea', paldea: 'paldea' };
    let m = s.match(/^(alolan|alola|galarian|galar|hisuian|hisui|paldean|paldea)-(.+)$/);
    if (m) return { species: m[2], region: ADJ[m[1]] };
    m = s.match(/^(.+)-(alolan|galarian|hisuian|paldean)$/);
    if (m) return { species: m[1], region: ADJ[m[2]] };
    return null;
  }

  /**
   * Which form hatches.
   * @param {object} o
   *   game            game id (sv, swsh, usum, sm, bdsp, oras, xy)
   *   parent          the parent's Pokémon name (e.g. 'ninetales-alola')
   *   baseSpecies     species name of the hatching stage (e.g. 'vulpix')
   *   baseVarieties   Pokémon names of that species' varieties, default first
   *   everstone       true if this parent holds an Everstone
   *   mother          true if this parent is the mother or is bred with Ditto (default true)
   * @returns {{form:string, how:string, parentForm:(string|null)}}
   *   how: 'everstone' | 'native' | 'same-region' | 'mother' | 'white-striped' | 'default' | 'evo-only'
   */
  function eggForm(o) {
    const vars = (o.baseVarieties && o.baseVarieties.length) ? o.baseVarieties : [o.baseSpecies];
    const def = vars[0];
    const mother = o.mother !== false;
    const gameRegion = GAME_REGION[o.game] || null;
    const parent = String(o.parent || '');
    const regional = r => vars.find(v => regionOf(v) === r) || null;
    const native = gameRegion ? regional(gameRegion) : null;

    // White-Striped Basculin / Basculegion as the mother: always White-Striped.
    if (o.baseSpecies === 'basculin' && mother && (parent === 'basculin-white-striped' || parent.startsWith('basculegion'))) {
      return { form: 'basculin-white-striped', how: 'white-striped', parentForm: 'basculin-white-striped' };
    }

    // The hatching-stage form that matches this parent.
    let parentForm;
    if (vars.includes(parent)) parentForm = parent;
    else {
      const r = regionOf(parent);
      parentForm = r ? regional(r) : def;
    }
    if (!parentForm) return { form: native || def, how: 'evo-only', parentForm: null };

    if (o.everstone) return { form: parentForm, how: 'everstone', parentForm };
    if (MOTHER_FORM_LINES.includes(o.baseSpecies) && mother) return { form: parentForm, how: 'mother', parentForm };
    if (gameRegion && regionOf(parentForm) === gameRegion) return { form: parentForm, how: 'same-region', parentForm };
    if (native) return { form: native, how: 'native', parentForm };
    return { form: def, how: 'default', parentForm };
  }

  /** Note for a species line, if it has a non-regional form rule. */
  function formNote(...names) {
    for (const n of names) if (n && FORM_NOTES[n]) return FORM_NOTES[n];
    return '';
  }

  return { REGIONS, GAME_REGION, GAME_REGIONS_PRESENT, REGIONAL_EVOS, FORM_NOTES, MOTHER_FORM_LINES,
    regionOf, isBreedableForm, formLabel, parseFormQuery, eggForm, formNote };
});
