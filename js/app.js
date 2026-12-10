/* ============================================================
 * OMNI-MONOLITH — APPLICATION LAYER
 * Depends on: Mechanics (mechanics.js), PokeAPI (api.js),
 * COUNCIL (council.js), BIBLE + PROTOCOLS (bible.js)
 * ============================================================ */
(() => {
'use strict';
const M = window.Mechanics;
const F = window.Forms;
const $ = id => document.getElementById(id);
const STATS = M.STAT_KEYS;
const STAT_NAMES = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed' };
const STAT_SHORT = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };

// ---------------------------------------------------------------- games (PokeAPI version-group names)
const GAMES = [
  { id: 'sv', name: 'Scarlet / Violet', vgs: ['scarlet-violet', 'the-teal-mask', 'the-indigo-disk'],
    notes: { where: 'a picnic (there is no Day Care)', ht: 50, mints: true, patch: true, mirrorHerb: true,
      eggMoves: 'Shortcut: at a picnic, a Pokémon holding a Mirror Herb with an empty move slot learns its egg moves from any party member that knows them, whatever the species or egg group. It is also the only way for male-only and genderless Pokémon to get egg moves.',
      extra: 'An Egg Power sandwich makes eggs appear much faster.' } },
  { id: 'swsh', name: 'Sword / Shield', vgs: ['sword-shield', 'the-isle-of-armor', 'the-crown-tundra'],
    notes: { where: 'the Nursery (Route 5 or Bridge Field)', ht: 100, mints: true, patch: true,
      eggMoves: 'Shortcut: leave two of the same species at the Nursery and egg moves copy from one to the other.',
      extra: 'The Oval Charm makes eggs appear faster.' } },
  { id: 'bdsp', name: 'Brilliant Diamond / Shining Pearl', vgs: ['brilliant-diamond-shining-pearl'],
    notes: { where: 'the Day Care (Solaceon Town)', ht: 100, mints: true, patch: true,
      eggMoves: 'Shortcut: leave two of the same species at the Day Care and egg moves copy from one to the other.',
      extra: 'Mints, Bottle Caps and the Ability Patch unlock after the main story.' } },
  { id: 'usum', name: 'Ultra Sun / Ultra Moon', vgs: ['ultra-sun-ultra-moon'],
    notes: { where: 'the Nursery (Paniola Ranch)', ht: 100, mints: false, patch: false, eggMoves: '', extra: '' } },
  { id: 'sm', name: 'Sun / Moon', vgs: ['sun-moon'],
    notes: { where: 'the Nursery (Paniola Ranch)', ht: 100, mints: false, patch: false, eggMoves: '', extra: '' } },
  { id: 'oras', name: 'Omega Ruby / Alpha Sapphire', vgs: ['omega-ruby-alpha-sapphire'],
    notes: { where: 'the Day Care (Route 117)', ht: null, mints: false, patch: false, eggMoves: '', extra: '' } },
  { id: 'xy', name: 'X / Y', vgs: ['x-y'],
    notes: { where: 'the Day Care (Route 7)', ht: null, mints: false, patch: false, eggMoves: '', extra: '' } }
];
const gameById = id => GAMES.find(g => g.id === id) || GAMES[0];
let game = gameById(localStorage.getItem('omni.game') || 'sv');

// ---------------------------------------------------------------- utils
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pretty = s => String(s || '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const pct = (p, d = 2) => {
  if (p <= 0) return '0%';
  if (p >= 1) return '100%';
  const v = p * 100;
  return (v < 0.01 ? v.toFixed(4) : v < 1 ? v.toFixed(3) : v.toFixed(d)).replace(/\.?0+$/, '') + '%';
};
const oneIn = p => p <= 0 ? 'never' : p >= 1 ? 'every egg' : '1 in ' + Math.round(1 / p).toLocaleString();
const fmtEggs = n => n === Infinity ? '∞' : n.toLocaleString();
const loadingHTML = (msg = 'Loading…') => `<div class="loading"><div class="loader"></div>${esc(msg)}</div>`;
const genderText = gr => gr === -1 ? 'Genderless' : gr === 0 ? '100% ♂' : gr === 8 ? '100% ♀'
  : `${String(100 - gr * 12.5).replace('.0', '')}% ♂ / ${String(gr * 12.5).replace('.0', '')}% ♀`;
// PokeAPI egg-group ids → in-game names
const EGG_GROUP_NAMES = { monster: 'Monster', water1: 'Water 1', water2: 'Water 2', water3: 'Water 3', bug: 'Bug', flying: 'Flying',
  ground: 'Field', fairy: 'Fairy', plant: 'Grass', humanshape: 'Human-Like', mineral: 'Mineral', indeterminate: 'Amorphous',
  ditto: 'Ditto', dragon: 'Dragon', 'no-eggs': 'Undiscovered' };
const eggGroupName = g => EGG_GROUP_NAMES[g] || pretty(g);
const ivString = ivs => STATS.map(s => ivs[s] === null || ivs[s] === undefined || ivs[s] === '' ? 'x' : ivs[s]).join('/');
const numOrNull = v => (v === '' || v === null || v === undefined || isNaN(Number(v))) ? null : Math.max(0, Math.min(31, Math.round(Number(v))));

function addLog(msg) {
  const log = $('terminal-log');
  const el = document.createElement('div');
  el.className = 'log-line';
  el.innerHTML = `<span>[${new Date().toLocaleTimeString('en-US', { hour12: false })}]</span> ${esc(msg)}`;
  log.appendChild(el);
  while (log.children.length > 100) log.removeChild(log.firstChild);
  log.scrollTop = log.scrollHeight;
}
let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
function statsOf(poke) { const o = {}; poke.stats.forEach(s => { o[M.API_STAT[s.stat.name]] = s.base_stat; }); return o; }
function natureOptions(includeAny) {
  return (includeAny ? '<option value="">Any</option>' : '') + M.NATURES.map(([n, up, down]) =>
    `<option value="${n}">${pretty(n)}${up ? ` (+${STAT_SHORT[up]}, −${STAT_SHORT[down]})` : ' (neutral)'}</option>`).join('');
}
function switchView(view) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
}
const spriteOf = p => p?.sprites?.other?.['official-artwork']?.front_default || p?.sprites?.front_default || '';
const iconOf = p => p?.sprites?.front_default || '';

// ---------------------------------------------------------------- specimen state
// poke = the scanned form, eggPoke = the form that hatches (egg moves live there in PokeAPI)
const current = { poke: null, species: null, baseForm: null, eggPoke: null, baseVarieties: [], varieties: [] };
const curLabel = () => current.poke ? F.formLabel(current.poke.name, current.species.name) + (current.lookName ? ` (${current.lookName})` : '') : '';
const breedableVarieties = sp => {
  const v = sp.varieties.filter(x => x.is_default || F.isBreedableForm(x.pokemon.name)).map(x => ({ name: x.pokemon.name, def: x.is_default }));
  v.sort((a, b) => b.def - a.def);
  return v.map(x => x.name);
};
/** Which form hatches from the scanned Pokémon in the current game, with and without an Everstone on it. */
function hatchInfo(mother = true) {
  const base = { game: game.id, parent: current.poke.name, baseSpecies: current.baseForm, baseVarieties: current.baseVarieties, mother };
  return { withStone: F.eggForm({ ...base, everstone: true }), without: F.eggForm({ ...base, everstone: false }) };
}
const hatchLabel = form => F.formLabel(form, current.baseForm);

function eggMovesFor(g = game) {
  const src = current.eggPoke || current.poke;
  if (!src) return [];
  return src.moves
    .filter(m => m.version_group_details.some(d => d.move_learn_method.name === 'egg' && g.vgs.includes(d.version_group.name)))
    .map(m => m.move.name).sort();
}
function inGame(g = game) {
  return [current.poke, current.eggPoke].some(p => p && p.moves.some(m => m.version_group_details.some(d => g.vgs.includes(d.version_group.name))));
}

async function loadPokemon(slug) {
  try { return await PokeAPI.pokemon(slug); }
  catch (e) {
    // Names like "deoxys" or "wormadam" need a form: fall back to the species' default variety.
    const sp = await PokeAPI.species(slug);
    const def = sp.varieties.find(v => v.is_default) || sp.varieties[0];
    return PokeAPI.get(def.pokemon.url);
  }
}

async function resolveFormQuery(query) {
  const f = F.parseFormQuery(query);
  if (!f) return PokeAPI.slug(query);
  const sp = await PokeAPI.species(f.species);
  const v = sp.varieties.map(x => x.pokemon.name).find(n => F.regionOf(n) === f.region);
  if (!v) throw new Error(`${pretty(f.species)} has no ${F.REGIONS[f.region]} form.`);
  return v;
}

async function scan(query) {
  query = String(query || '').trim();
  if (!query) return null;
  let slug;
  try { slug = await resolveFormQuery(query); }
  catch (e) { toast(/Not found/.test(e.message) ? `No Pokémon called "${query}".` : e.message); addLog('Error: ' + e.message); return null; }
  if (current.poke && (current.poke.name === slug || String(current.poke.id) === slug
    || (current.species?.name === slug && current.poke.name === current.varieties[0]))) return current;
  addLog('Scanning ' + slug);
  $('poke-display').innerHTML = loadingHTML('Scanning ' + query + '…');
  try {
    const poke = await loadPokemon(slug);
    const species = await PokeAPI.species(poke.species.url);
    const baseForm = await PokeAPI.baseForm(species);
    const baseSpecies = baseForm === species.name ? species : await PokeAPI.species(baseForm).catch(() => species);
    Object.assign(current, { look: null, lookArt: '', lookIcon: '', lookName: '' });
    Object.assign(current, { poke, species, baseForm, varieties: breedableVarieties(species), baseVarieties: breedableVarieties(baseSpecies) });
    // Egg moves live on the form that hatches (e.g. Alolan Ninetales → Alolan Vulpix).
    const target = hatchInfo().withStone.form;
    let eggPoke = poke;
    if (target !== poke.name) { try { eggPoke = await loadPokemon(target); } catch { eggPoke = poke; } }
    current.eggPoke = eggPoke;
    renderSpecimen();
    ['plan-species', 'em-species', 'iv-species'].forEach(id => { $(id).value = poke.name; });
    $('poke-search').value = poke.name;
    refreshPlanMoves(); renderEmMoves(); loadIvBase();
    setOddsRatio(species.gender_rate);
    addLog('Scan complete: ' + curLabel() + ' (#' + species.id + ')');
    return current;
  } catch (e) {
    const msg = /Not found/.test(e.message) ? `No Pokémon called "${query}". Check the spelling.` : 'Could not reach PokéAPI: ' + e.message;
    if (current.poke) { renderSpecimen(); toast(msg); }
    else $('poke-display').innerHTML = `<div class="error">${esc(msg)}</div>`;
    addLog('Error: ' + msg);
    return null;
  }
}

function renderSpecimen() {
  const { poke, species, baseForm } = current;
  const st = statsOf(poke);
  const types = poke.types.map(t => t.type.name);
  const art = current.lookArt || spriteOf(poke);
  const groups = species.egg_groups.map(e => e.name);
  $('poke-display').innerHTML = `<div class="poke-head">
      ${art ? `<img src="${esc(art)}" alt="${esc(pretty(poke.name))}">` : ''}
      <div><div class="poke-name">${esc(curLabel())}</div>
      <div class="poke-id">#${String(species.id).padStart(4, '0')}</div>
      <div class="types">${types.map(t => `<span class="type type-${esc(t)}">${esc(t)}</span>`).join('')}</div></div>
    </div>${current.varieties.length > 1 ? `<div class="form-chips" role="group" aria-label="Forms">${current.varieties.map(v =>
      `<button type="button" class="form-chip${v === poke.name ? ' on' : ''}" data-scan="${esc(v)}">${esc(F.formLabel(v, species.name))}</button>`).join('')}</div>` : ''}${looksHTML()}`;
  $('specimen-details').hidden = false;

  const breedable = !groups.includes('no-eggs');
  const groupNames = groups.map(eggGroupName).join(', ');
  const breedText = !breedable ? '<span class="bad-text">Can\'t breed</span>'
    : groups.includes('ditto') ? 'Breeds with anything' : species.gender_rate === -1 ? '<span class="warn-text">Ditto only</span>' : '<span class="good-text">Yes</span>';
  $('breed-profile').innerHTML = [
    ['Egg groups', esc(groupNames)], ['Gender', esc(genderText(species.gender_rate))], ['Hatches as', esc(hatchLabel(hatchInfo().withStone.form))],
    ['Egg cycles', esc(species.hatch_counter ?? '—')], ['Can breed', breedText]
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');

  const total = Object.values(st).reduce((a, b) => a + b, 0);
  $('stat-bars').innerHTML = STATS.map(k => {
    const p = Math.min(100, Math.round(st[k] / 180 * 100));
    const col = st[k] >= 120 ? 'var(--green)' : st[k] >= 90 ? 'var(--cyan)' : st[k] >= 60 ? 'var(--amber)' : 'var(--red)';
    return `<div class="stat-row"><span class="n">${STAT_SHORT[k]}</span><div class="bar"><i style="width:${p}%;background:${col}"></i></div><span class="v">${st[k]}</span></div>`;
  }).join('') + `<div class="bst">Total ${total}</div>`;

  const ha = poke.abilities.find(a => a.is_hidden);
  $('ability-registry').innerHTML = poke.abilities.map(a =>
    `<div class="ability"><span>${esc(pretty(a.ability.name))}</span>${a.is_hidden ? '<span class="tag purple">Hidden · 60% pass</span>' : '<span class="tag">Regular</span>'}</div>`).join('') +
    `<p class="ability-note">${ha
      ? 'The Hidden Ability passes 60% of the time if the female has it, or the non-Ditto parent when you breed with Ditto. A male with it bred to a female passes nothing.' + (game.notes.patch ? ' An Ability Patch can also add it after hatching.' : '')
      : 'No Hidden Ability.'}</p>`;

  renderFormInfo();
  render0IV(st);
  renderEggLog();
}

// Looks-only forms (Shellos East/West, Flabébé colours, Vivillon patterns…): PokéAPI "pokemon-form" entries.
const lookLabel = name => pretty(String(name).startsWith(current.poke.name + '-') ? name.slice(current.poke.name.length + 1) : name);
function looksHTML() {
  const looks = (current.poke.forms || []).map(f => f.name);
  if (looks.length < 2) return '';
  const on = current.look || looks[0];
  const inner = looks.length > 10
    ? `<select class="look-select" data-looks aria-label="Look">${looks.map(n => `<option value="${esc(n)}"${n === on ? ' selected' : ''}>${esc(lookLabel(n))}</option>`).join('')}</select>`
    : looks.map(n => `<button type="button" class="form-chip look${n === on ? ' on' : ''}" data-look="${esc(n)}">${esc(lookLabel(n))}</button>`).join('');
  return `<div class="looks"><span class="looks-label">Look</span><div class="form-chips">${inner}</div></div>`;
}
async function setLook(name) {
  try {
    const f = await PokeAPI.get('pokemon-form/' + name, { persist: true });
    current.look = name;
    current.lookArt = f.sprites?.other?.['official-artwork']?.front_default || f.sprites?.other?.home?.front_default || f.sprites?.front_default || '';
    current.lookIcon = f.sprites?.front_default || '';
    const en = (f.form_names || []).find(x => x.language.name === 'en');
    current.lookName = en ? en.name : lookLabel(name);
    renderSpecimen();
    addLog('Look: ' + curLabel());
  } catch (e) { toast('Could not load that look: ' + e.message); }
}

/** Plain-English form advice for the scanned Pokémon in the current game. */
function formAdvice() {
  const { poke, species, baseForm } = current;
  const label = curLabel();
  const region = F.regionOf(poke.name);
  const { withStone, without } = hatchInfo();
  const lines = [];
  let needStone = false, blocked = false;
  if (region && !(F.GAME_REGIONS_PRESENT[game.id] || []).includes(region)) {
    blocked = true;
    lines.push(`<span class="bad-text">${esc(F.REGIONS[region])} forms aren't in ${esc(game.name)}</span>, so you can't breed ${esc(label)} there.`);
  }
  if (blocked) { /* nothing else applies */ }
  else if (withStone.how === 'evo-only') {
    lines.push(`<strong>${esc(label)}</strong> can't hatch from an egg. Eggs are <strong>${esc(hatchLabel(withStone.form))}</strong>, and the ${esc(F.REGIONS[region] || '')} form only comes from evolving in its home region's game or from a transfer.`);
  } else if (withStone.how === 'white-striped') {
    lines.push(`With this one as the mother, or bred with Ditto, every egg is <strong>White-Striped Basculin</strong>. No Everstone needed.`);
  } else if (withStone.form === without.form) {
    if (current.varieties.length > 1 || current.baseVarieties.length > 1 || region) {
      const why = { native: `it's the local form in ${game.name}`, 'same-region': `it's the local form in ${game.name}`,
        mother: 'the form passes from the mother, or the parent bred with Ditto', default: 'that is the standard form' }[without.how] || '';
      lines.push(`Eggs hatch as <strong>${esc(hatchLabel(without.form))}</strong> on their own${why ? ' because ' + esc(why) : ''}.`);
    }
  } else {
    needStone = true;
    lines.push(`In ${esc(game.name)}, eggs hatch as <strong>${esc(hatchLabel(without.form))}</strong> unless the ${esc(label)} parent holds an <strong>Everstone</strong>. With it they're <strong>${esc(hatchLabel(withStone.form))}</strong>. It works on the male or the female.`);
    lines.push('That same Everstone also passes this parent\'s nature, so give it the nature you want' + (game.notes.mints ? ' (or fix the nature with a Mint later).' : '.'));
  }
  const note = F.formNote(poke.name, species.name, baseForm);
  if (note) lines.push(esc(note));
  return { lines, needStone, blocked, withStone, without };
}
function renderFormInfo() {
  const { lines } = formAdvice();
  $('form-block').hidden = !lines.length;
  $('form-info').innerHTML = lines.map(l => `<p>${l}</p>`).join('');
}

function render0IV(st) {
  const physical = st.atk > st.spa + 10, special = st.spa > st.atk + 10;
  const rows = [
    { stat: 'Speed', why: st.spe <= 60 ? `Base ${st.spe}: good Trick Room pick` : `Base ${st.spe}: only for a dedicated Trick Room set`,
      tag: st.spe <= 60 ? ['amber', 'Consider 0'] : ['', 'Usually 31'] },
    { stat: 'Attack', why: special ? 'Special attacker: 0 cuts confusion and Foul Play damage' : physical ? 'Physical attacker' : 'Mixed stats: depends on moves',
      tag: special ? ['amber', 'Use 0'] : physical ? ['green', 'Keep 31'] : ['', 'Depends'] },
    { stat: 'Sp. Atk', why: physical ? "Physical attacker: this IV doesn't matter" : 'Uses special moves',
      tag: physical ? ['purple', 'Any (saves eggs)'] : ['green', 'Keep 31'] }
  ];
  $('zero-iv-section').innerHTML = rows.map(r => `<div class="advice"><div><strong>${r.stat}</strong><small>${esc(r.why)}</small></div><span class="tag ${r.tag[0]}">${r.tag[1]}</span></div>`).join('');
}

function renderEggLog() {
  const list = $('egg-moves-list');
  $('egg-log-game').textContent = '(' + game.name + ')';
  if (!current.poke) return;
  if (!inGame()) { list.innerHTML = `<li class="none">Not in ${esc(game.name)}</li>`; return; }
  const ems = eggMovesFor();
  list.innerHTML = ems.length
    ? ems.map(m => `<li data-move="${esc(m)}" title="Find donors for ${esc(pretty(m))}">${esc(pretty(m))}</li>`).join('')
    : `<li class="none">No egg moves in ${esc(game.name)}</li>`;
}

// ---------------------------------------------------------------- planner
const plan = { ivs: { hp: 31, atk: 31, def: 31, spa: null, spd: 31, spe: 31 }, moves: new Set(), text: '', lastIdeal: null };
const PRESETS = {
  '6iv': { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
  'phys': { hp: 31, atk: 31, def: 31, spa: null, spd: 31, spe: 31 },
  'spec': { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 },
  'tr-phys': { hp: 31, atk: 31, def: 31, spa: null, spd: 31, spe: 0 },
  'tr-spec': { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 0 }
};
function renderPlanIvs() {
  $('plan-ivs').innerHTML = STATS.map(s => `<label class="iv-cell"><span>${STAT_SHORT[s]}</span>
    <select data-stat="${s}">${[['31', '31'], ['0', '0'], ['', 'Any']].map(([v, l]) => `<option value="${v}" ${String(plan.ivs[s] ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`).join('');
}
function applyPreset(key) { plan.ivs = { ...PRESETS[key] }; renderPlanIvs(); }
function refreshPlanMoves() {
  const box = $('plan-moves');
  if (!current.poke) { box.innerHTML = ''; return; }
  const ems = eggMovesFor();
  for (const m of [...plan.moves]) if (!ems.includes(m)) plan.moves.delete(m);
  $('plan-move-count').textContent = ems.length ? `(${ems.length} in ${game.name}, pick up to 4)` : `(${curLabel()} has none in ${game.name})`;
  box.innerHTML = ems.map(m => `<span class="move-chip${plan.moves.has(m) ? ' on' : ''}" data-move="${esc(m)}">${esc(pretty(m))}</span>`).join('');
}
function shinySetting(v) {
  return { none: null, masuda: { want: true, masuda: true }, 'masuda-charm': { want: true, masuda: true, charm: true },
    charm: { want: true, charm: true }, base: { want: true } }[v] || null;
}
function idealParents(species, target) {
  const full = Object.fromEntries(STATS.map(s => [s, target.ivs[s] ?? 31]));
  const gr = species.gender_rate;
  const role = gr === -1 ? 'genderless' : gr === 0 ? 'male' : 'female';
  return {
    A: { role, ivs: full, nature: target.nature, item: target.nature ? 'everstone' : 'none', hasHA: target.ability === 'hidden' },
    B: { role: 'ditto', ivs: full, nature: '', item: 'destiny-knot', hasHA: false }
  };
}

async function buildPlan() {
  const name = $('plan-species').value.trim();
  if (!name) { toast('Pick a Pokémon first'); return; }
  const out = $('plan-output');
  out.innerHTML = `<div class="card">${loadingHTML('Building your plan…')}</div>`;
  const res = await scan(name);
  if (!res) { out.innerHTML = '<div class="card"><div class="error">Could not load that Pokémon.</div></div>'; return; }
  const { poke, species, baseForm } = current;
  const target = { ivs: { ...plan.ivs }, nature: $('plan-nature').value, ability: $('plan-ability').value, gender: $('plan-gender').value };
  const shiny = shinySetting($('plan-shiny').value);
  const moves = [...plan.moves];
  const groups = species.egg_groups.map(g => g.name);
  const label = curLabel();
  const fa = formAdvice();
  const baseLabel = hatchLabel(fa.withStone.form);
  const steps = [];
  addLog('Planning ' + species.name + ' ' + ivString(target.ivs));

  if (groups.includes('no-eggs')) {
    steps.push({ cls: 'bad', title: "This Pokémon can't breed", html: `<p><strong>${esc(label)}</strong> is in the Undiscovered egg group, so it can't make eggs. If it's a baby Pokémon, breed its evolved form instead (some babies need an incense held to hatch). Legendary and Mythical Pokémon have to be caught or received.</p>` });
    return renderPlan(steps);
  }
  const ha = poke.abilities.find(a => a.is_hidden);
  const warn = [];
  if (fa.blocked) warn.push(`${F.REGIONS[F.regionOf(poke.name)]} forms aren't in ${game.name}.`);
  else if (!inGame()) warn.push(`${label} doesn't seem to be in ${game.name}. Switch the game at the top if that's wrong.`);
  if (target.ability === 'hidden' && !ha) warn.push(`${label} has no Hidden Ability.`);
  if (target.gender === 'female' && species.gender_rate === 0) warn.push(`${label} is male-only.`);
  if (target.gender === 'male' && species.gender_rate === 8) warn.push(`${label} is female-only.`);
  if (target.gender !== 'any' && species.gender_rate === -1) warn.push(`${label} is genderless.`);

  // 1. goal
  steps.push({ cls: warn.length ? 'warn' : 'good', title: 'Your goal', html: `<ul>
    <li><strong>${esc(target.nature ? pretty(target.nature) + ' ' : '')}${esc(label)}</strong>, IVs <span class="mono good-text">${ivString(target.ivs)}</span>${target.ability === 'hidden' && ha ? `, Hidden Ability <strong>${esc(pretty(ha.ability.name))}</strong>` : ''}${shiny ? ', <strong class="warn-text">shiny</strong>' : ''}${moves.length ? ', with ' + moves.map(m => '<strong>' + esc(pretty(m)) + '</strong>').join(', ') : ''}.</li>
    <li>Eggs hatch as <strong>${esc(baseLabel)}</strong> after ${esc(species.hatch_counter)} egg cycles. Egg groups: ${esc(groups.map(eggGroupName).join(', '))}.</li>
    <li>You breed in ${esc(game.name)} at ${esc(game.notes.where)}.</li>
    ${warn.map(w => `<li class="warn-text">⚠ ${esc(w)}</li>`).join('')}</ul>` });

  // 2. parents
  const P = [];
  if (groups.includes('ditto')) P.push("This is Ditto. Pair it with whatever you want to hatch. Ditto can't produce Ditto eggs.");
  else if (species.gender_rate === -1) P.push(`${esc(label)} is genderless, so its only partner is <strong>Ditto</strong>.`);
  else P.push(`Pair a ${esc(label)} (or anything in its evolution line) with <strong>Ditto</strong>. That's the simplest option. You can also use any opposite-gender Pokémon from the ${esc(groups.map(eggGroupName).join(' or '))} group, but then the egg is the <em>female's</em> species.`);
  if (species.gender_rate === 0) P.push(`${esc(label)} is male-only, so you need Ditto to get ${esc(baseLabel)} eggs.`);
  if (target.ability === 'hidden' && ha) P.push(`<strong>Hidden Ability:</strong> the ${esc(label)} parent needs ${esc(pretty(ha.ability.name))}, and it must be the <strong>female</strong>, or be bred with <strong>Ditto</strong>. Then each egg has a 60% chance.${game.notes.patch ? " Don't have one? Hatch a regular one and use an Ability Patch." : ''}`);
  if (shiny && shiny.masuda) P.push('<strong>Masuda:</strong> one parent must come from a game in a different language. A foreign Ditto is the usual pick.');
  if (target.gender !== 'any') P.push(`You can't control gender. ${pretty(target.gender)} eggs come ${pct(M.genderProbability(target.gender, species.gender_rate), 1)} of the time.`);
  steps.push({ title: 'Pick the parents', html: `<ul>${P.map(l => `<li>${l}</li>`).join('')}</ul>` });

  // form (regional and other alternate forms)
  if (fa.lines.length) steps.push({ cls: fa.blocked || fa.withStone.how === 'evo-only' ? 'warn' : '', title: 'Get the right form', html: `<ul>${fa.lines.map(l => `<li>${l}</li>`).join('')}</ul>` });

  // 3. egg moves
  if (moves.length) {
    const rows = [];
    for (const mv of moves) {
      try {
        const { list } = await findDonors(mv);
        const direct = list.filter(d => d.direct && !d.same);
        const pick = (direct.length ? direct : list.filter(d => !d.same)).slice(0, 6);
        rows.push(`<li><strong>${esc(pretty(mv))}</strong>: ${pick.length
          ? `<span class="donors">${pick.map(d => `<span class="tag ${d.direct ? 'green' : 'amber'}">${esc(pretty(d.name))} · ${esc(d.how)}</span>`).join('')}</span>${direct.length ? '' : ' <span class="warn-text">(none learn it directly, so chain it onto one of these first)</span>'}`
          : '<span class="bad-text">no compatible donor in this game</span>'}</li>`);
      } catch (e) { rows.push(`<li><strong>${esc(pretty(mv))}</strong>: <span class="bad-text">${esc(e.message)}</span></li>`); }
    }
    steps.push({ title: 'Get the egg moves', html: `<p>Breed with a parent that knows the move. Either parent can pass it. Green learns it directly; amber only has it as an egg move too.</p><ul>${rows.join('')}</ul>${game.notes.eggMoves ? `<p>${esc(game.notes.eggMoves)}</p>` : ''}` });
  }

  // 4. items
  const items = [fa.needStone
      ? `<strong>Everstone</strong> on the <strong>${esc(label)}</strong> parent. It locks in the form${target.nature ? ` and the nature, so that parent must be <strong>${esc(pretty(target.nature))}</strong>` : ' (and passes its nature)'}.`
      : target.nature ? `<strong>Everstone</strong> on the parent with a <strong>${esc(pretty(target.nature))}</strong> nature. The baby always gets that nature.` : "No Everstone needed: you didn't pick a nature.",
    `<strong>Destiny Knot</strong> on the ${target.nature ? 'other' : 'either'} parent. The baby then inherits 5 of its 6 IVs from the parents instead of 3.`];
  if (game.notes.mints && target.nature) items.push("No parent with the right nature yet? Breed anyway and use a Mint later. It changes the stat boost, but not the nature shown.");
  steps.push({ title: 'Give them items', html: `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>` });

  // 5. IV climb
  const zeros = STATS.filter(s => target.ivs[s] === 0).map(s => STAT_NAMES[s]);
  const anys = STATS.filter(s => target.ivs[s] === null).map(s => STAT_NAMES[s]);
  steps.push({ title: 'Climb the IVs', html: `<ul>
    <li>Target: <span class="mono good-text">${ivString(target.ivs)}</span> (HP / Atk / Def / SpA / SpD / Spe).</li>
    ${zeros.length ? `<li>You need <strong>0 ${esc(zeros.join(' and 0 '))}</strong>. Hyper Training can't lower an IV, so one parent should carry ${zeros.length > 1 ? 'those 0s' : 'that 0'}. A 0 Speed Ditto is a classic Trick Room tool.</li>` : ''}
    ${anys.length ? `<li><strong>${esc(anys.join(', '))}</strong> doesn't matter, which saves a lot of eggs.</li>` : ''}
    <li>Hatch, check IVs (the in-game Judge or the IV checker tab), and swap in any baby that beats a parent. Repeat until both parents match the target.</li></ul>` });

  // 6. odds
  const { A, B } = idealParents(species, target);
  const odds = M.eggOdds({ target, A, B, genderRate: species.gender_rate, shiny });
  plan.lastIdeal = { A, B, target, shiny, genderRate: species.gender_rate };
  const cells = [['IVs', pct(odds.parts.ivs)], ['Nature', pct(odds.parts.nature)], ['Ability', pct(odds.parts.ability)]];
  if (target.gender !== 'any') cells.push(['Gender', pct(odds.parts.gender)]);
  if (shiny) cells.push(['Shiny', oneIn(odds.parts.shiny)]);
  steps.push({ cls: 'good', title: 'Final odds per egg', html: `<p>Once both parents carry the target IVs and hold the items above, each egg has:</p>
    <div class="stats-grid">${cells.map(([k, v]) => `<div class="stat"><span>${k}</span><strong>${v}</strong></div>`).join('')}
      <div class="stat good"><span>All at once</span><strong>${oneIn(odds.total)}</strong></div>
      <div class="stat"><span>Eggs for a 50% chance</span><strong>${fmtEggs(odds.eggs50)}</strong></div>
      <div class="stat"><span>Eggs for a 90% chance</span><strong>${fmtEggs(odds.eggs90)}</strong></div></div>
    <p class="note">Parents not perfect yet? Press <strong>Open in Odds</strong> and type in your real ones.</p>` });

  // 7. finish
  const post = [`Keep a Pokémon with <strong>Flame Body</strong> or <strong>Magma Armor</strong> in your party to hatch eggs twice as fast.`];
  if (game.notes.extra) post.push(esc(game.notes.extra));
  if (game.notes.ht) post.push(`Close on IVs? <strong>Hyper Training</strong> with Bottle Caps (level ${game.notes.ht}+) raises a stat to act like 31. It can't make a 0.`);
  if (game.notes.patch && target.ability === 'hidden') post.push('An <strong>Ability Patch</strong> switches a regular ability to the Hidden Ability.');
  steps.push({ title: 'Hatch and finish', html: `<ul>${post.map(p => `<li>${p}</li>`).join('')}</ul>` });

  renderPlan(steps);
  addLog('Plan ready: ' + steps.length + ' steps');
}
function renderPlan(steps) {
  $('plan-output').innerHTML = steps.map((s, i) => `<div class="step ${s.cls || ''}"><div class="step-title"><span class="step-num">${i + 1}</span>${esc(s.title)}</div>${s.html}</div>`).join('');
  plan.text = [...$('plan-output').querySelectorAll('.step')].map(el => el.innerText.trim()).join('\n\n');
  $('plan-output').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Quick plan: natural-language goal (from the Breeding-Help Streamliner)
const GAME_WORDS = { sv: 'sv', scarlet: 'sv', violet: 'sv', swsh: 'swsh', sword: 'swsh', shield: 'swsh', bdsp: 'bdsp', usum: 'usum', oras: 'oras', xy: 'xy' };
const STOP = new Set(['i', 'want', 'a', 'an', 'the', 'to', 'breed', 'with', 'and', 'how', 'do', 'get', 'perfect', 'iv', 'ivs', 'shiny', 'ha', 'hidden', 'ability', 'trick', 'room', 'tr', 'male', 'female', 'masuda', 'charm', 'special', 'physical', 'competitive', 'for', 'vgc', 'please', 'make', 'me', 'my', 'that', 'knows', 'has', 'egg', 'move', 'moves', 'zero', 'speed', 'attack', 'one', 'in', 'of']);
let speciesNames = [];
async function quickPlan() {
  const raw = $('quick-input').value.toLowerCase().trim();
  if (!raw) return;
  const text = ' ' + raw.replace(/[^a-z0-9\s'-]/g, ' ') + ' ';
  const words = text.trim().split(/\s+/);
  const nature = M.NATURES.map(n => n[0]).find(n => words.includes(n)) || '';
  for (const w of words) if (GAME_WORDS[w]) { setGame(GAME_WORDS[w]); break; }
  const nameSet = new Set(speciesNames);
  let speciesName = null;
  for (let i = 0; i < words.length - 1 && !speciesName; i++) {
    const f = F.parseFormQuery(words[i] + ' ' + words[i + 1]);
    if (f && nameSet.has(f.species)) speciesName = words[i] + ' ' + words[i + 1];
  }
  for (let i = 0; i < words.length - 1 && !speciesName; i++) { const j = words[i] + '-' + words[i + 1]; if (nameSet.has(j)) speciesName = j; }
  const cand = words.filter(w => !STOP.has(w) && !M.NATURE_MAP[w] && !GAME_WORDS[w] && !/^\d+iv$/.test(w) && !/^\d+$/.test(w));
  if (!speciesName) speciesName = cand.find(w => nameSet.has(w)) || (nameSet.size ? null : cand[0]);
  if (!speciesName) { toast("Couldn't spot a Pokémon name in that"); return; }
  const res = await scan(speciesName);
  if (!res) return;
  const st = statsOf(current.poke);
  const physical = st.atk >= st.spa;
  const tr = /\btrick room\b|\btr\b|0 ?spe(ed)?\b/.test(text);
  const m = text.match(/\b([0-6])\s*iv/);
  if (tr) applyPreset(physical ? 'tr-phys' : 'tr-spec');
  else if (m && m[1] === '6') applyPreset('6iv');
  else applyPreset(/\bspecial\b/.test(text) ? 'spec' : /\bphysical\b/.test(text) ? 'phys' : physical ? 'phys' : 'spec');
  $('plan-nature').value = nature;
  $('plan-ability').value = /\bha\b|hidden/.test(text) ? 'hidden' : 'any';
  $('plan-gender').value = /\bfemale\b/.test(text) ? 'female' : /\bmale\b/.test(text) ? 'male' : 'any';
  $('plan-shiny').value = !/\bshiny\b|\bmasuda\b/.test(text) ? 'none' : /\bcharm\b/.test(text) ? 'masuda-charm' : 'masuda';
  plan.moves.clear();
  const spaced = raw.replace(/-/g, ' ');
  for (const mv of eggMovesFor()) if (spaced.includes(mv.replace(/-/g, ' ')) && plan.moves.size < 4) plan.moves.add(mv);
  refreshPlanMoves();
  await buildPlan();
}

// ---------------------------------------------------------------- egg move lab
async function findDonors(moveName, mirror = false) {
  const { species } = current;
  const target = { eggGroups: species.egg_groups.map(g => g.name), genderRate: species.gender_rate };
  if (!mirror && target.eggGroups.includes('no-eggs')) throw new Error(pretty(species.name) + " can't breed.");
  const groupSpecies = new Set((await Promise.all(target.eggGroups.filter(g => g !== 'ditto' && g !== 'no-eggs').map(g => PokeAPI.eggGroup(g)))).flat());
  const mv = await PokeAPI.move(moveName);
  const matches = n => {
    if (mirror) return true;
    const parts = n.split('-');
    for (let k = parts.length; k > 0; k--) if (groupSpecies.has(parts.slice(0, k).join('-'))) return true;
    return false;
  };
  const candidates = mv.learned_by_pokemon.map(p => p.name).filter(matches);
  const LIMIT = 80;
  const results = await PokeAPI.pool(candidates.slice(0, LIMIT), 6, async name => {
    const pk = await PokeAPI.pokemon(name);
    const entry = pk.moves.find(x => x.move.name === moveName);
    const details = entry ? entry.version_group_details.filter(d => game.vgs.includes(d.version_group.name)) : [];
    if (!details.length) return null;
    const sp = await PokeAPI.species(pk.species.url);
    const same = !!(sp.evolution_chain && species.evolution_chain && sp.evolution_chain.url === species.evolution_chain.url);
    if (!mirror && !same) {
      const ok = M.speciesCompatible(target, { eggGroups: sp.egg_groups.map(g => g.name), genderRate: sp.gender_rate }).ok;
      if (!ok) return null;
    }
    const methods = [...new Set(details.map(d => d.move_learn_method.name))];
    const lvls = details.filter(d => d.move_learn_method.name === 'level-up').map(d => d.level_learned_at);
    const lvl = lvls.length ? Math.min(...lvls) : 999;
    const how = methods.filter(x => x !== 'egg').map(x => x === 'level-up' ? (lvl > 1 ? 'Lv ' + lvl : 'Lv 1 / evolve') : x === 'machine' ? 'TM' : pretty(x)).join(', ') || 'egg move (chain)';
    return { name: pk.name, sprite: iconOf(pk), direct: methods.some(x => x !== 'egg'), level: lvl, how, gender: sp.gender_rate, same };
  });
  const seen = new Set();
  const list = results.filter(r => r && !r.error).filter(r => (seen.has(r.name) ? false : seen.add(r.name)));
  list.sort((a, b) => (b.direct - a.direct) || (a.same - b.same) || (a.level - b.level) || a.name.localeCompare(b.name));
  return { list, truncated: candidates.length > LIMIT };
}
function renderEmMoves(selected) {
  $('em-mirror-wrap').hidden = !game.notes.mirrorHerb;
  const box = $('em-moves');
  if (!current.poke) return;
  const ems = eggMovesFor();
  box.innerHTML = ems.length ? ems.map(m => `<span class="move-chip${m === selected ? ' on' : ''}" data-move="${esc(m)}">${esc(pretty(m))}</span>`).join('')
    : `<p class="empty">${esc(curLabel())} has no egg moves in ${esc(game.name)}.</p>`;
}
async function runDonorFinder(moveName) {
  renderEmMoves(moveName);
  const out = $('em-results');
  out.innerHTML = loadingHTML(`Searching for ${pretty(moveName)} donors…`);
  addLog('Donor search: ' + moveName);
  try {
    const mirror = !!(game.notes.mirrorHerb && $('em-mirror').checked);
    const { list, truncated } = await findDonors(moveName, mirror);
    if (!list.length) { out.innerHTML = `<div class="error">Nothing can pass ${esc(pretty(moveName))} to ${esc(curLabel())} in ${esc(game.name)}.</div>`; return; }
    out.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th></th><th>Donor</th><th>How it learns ${esc(pretty(moveName))}</th><th>Gender</th><th></th></tr></thead><tbody>${
      list.map(d => `<tr><td>${d.sprite ? `<img src="${esc(d.sprite)}" alt="" loading="lazy">` : ''}</td><td><strong>${esc(pretty(d.name))}</strong>${d.same ? ' <span class="tag purple">same line</span>' : ''}</td>
        <td><span class="tag ${d.direct ? 'green' : 'amber'}">${esc(d.how)}</span></td><td>${esc(genderText(d.gender))}</td>
        <td><button class="btn small" data-scan="${esc(d.name)}">Scan</button></td></tr>`).join('')}</tbody></table></div>
      <p class="note"><span class="tag green">Green</span> learns it directly. <span class="tag amber">Amber</span> only has it as an egg move, so breed it onto that Pokémon first.${truncated ? ' Showing the first 80 Pokémon that learn it.' : ''}</p>`;
    addLog('Donors found: ' + list.length);
  } catch (e) { out.innerHTML = `<div class="error">${esc(e.message)}</div>`; }
}
async function compatCheck() {
  const a = $('cc-a').value.trim(), b = $('cc-b').value.trim();
  const out = $('cc-result');
  if (!a || !b) { out.innerHTML = '<p class="empty">Enter two Pokémon.</p>'; return; }
  out.innerHTML = loadingHTML('Checking…');
  try {
    const load = async n => PokeAPI.species(n).catch(async () => PokeAPI.species((await PokeAPI.pokemon(n)).species.url));
    const [x, y] = await Promise.all([load(a), load(b)]);
    const r = M.speciesCompatible({ eggGroups: x.egg_groups.map(g => g.name), genderRate: x.gender_rate }, { eggGroups: y.egg_groups.map(g => g.name), genderRate: y.gender_rate });
    const desc = s => `${pretty(s.name)} (${s.egg_groups.map(g => eggGroupName(g.name)).join(', ')}; ${genderText(s.gender_rate)})`;
    if (r.shared) r.reason = 'They share the ' + r.shared.map(eggGroupName).join(' and ') + ' egg group' + (r.shared.length > 1 ? 's.' : '.');
    out.innerHTML = `<div class="notice ${r.ok ? 'good' : 'bad'}"><strong>${r.ok ? 'Yes, they can breed.' : "No, they can't breed."}</strong> ${esc(r.reason)}${r.ok && !/Ditto/.test(r.reason) ? " The egg is the female's species." : ''}</div>
      <p class="note">${esc(desc(x))} × ${esc(desc(y))}</p>`;
  } catch (e) { out.innerHTML = `<div class="error">${esc(/Not found/.test(e.message) ? "One of those names wasn't found." : e.message)}</div>`; }
}

// ---------------------------------------------------------------- odds lab
const ITEMS = [['none', 'No item'], ['destiny-knot', 'Destiny Knot'], ['everstone', 'Everstone'],
  ...Object.entries(M.POWER_ITEMS).map(([k, s]) => [k, pretty(k) + ' (' + STAT_SHORT[s] + ')'])];
const ODDS_KEY = 'omni.odds';
const blankIvs = v => Object.fromEntries(STATS.map(s => [s, v]));
const oddsDefault = () => ({
  A: { role: 'female', nature: '', item: 'everstone', hasHA: false, ivs: blankIvs('') },
  B: { role: 'ditto', nature: '', item: 'destiny-knot', hasHA: false, ivs: blankIvs('') },
  target: { ivs: blankIvs('31'), nature: '', ability: 'any', gender: 'any', ratio: '4', shiny: false, masuda: false, charm: false }
});
let odds = (() => { try { const s = JSON.parse(localStorage.getItem(ODDS_KEY)); return s && s.A && s.B && s.target ? s : oddsDefault(); } catch { return oddsDefault(); } })();

function renderOddsParents() {
  $('odds-parents').innerHTML = ['A', 'B'].map(k => `
    <div class="card" data-parent="${k}">
      <h2>Parent ${k}</h2>
      <div class="grid-form">
        <label>Gender<select data-f="role">${[['female', 'Female'], ['male', 'Male'], ['ditto', 'Ditto'], ['genderless', 'Genderless']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
        <label>Held item<select data-f="item">${ITEMS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>
        <label>Nature<select data-f="nature">${natureOptions(true)}</select></label>
        <label>Load from box<select data-f="box"><option value="">—</option></select></label>
      </div>
      <h3>IVs <span class="sub">(blank = unknown)</span></h3>
      <div class="iv-row">${STATS.map(s => `<label class="iv-cell"><span>${STAT_SHORT[s]}</span><input type="number" min="0" max="31" placeholder="?" data-iv="${s}"></label>`).join('')}</div>
      <label class="check"><input type="checkbox" data-f="hasHA"> Has its Hidden Ability</label>
    </div>`).join('');
  $('odds-target-ivs').innerHTML = STATS.map(s => `<label class="iv-cell"><span>${STAT_SHORT[s]}</span><input type="number" min="0" max="31" placeholder="any" data-tiv="${s}"></label>`).join('');
  fillBoxSelects();
  writeOddsForm();
}
function writeOddsForm() {
  for (const k of ['A', 'B']) {
    const card = document.querySelector(`[data-parent="${k}"]`), p = odds[k];
    card.querySelector('[data-f="role"]').value = p.role;
    card.querySelector('[data-f="item"]').value = p.item;
    card.querySelector('[data-f="nature"]').value = p.nature || '';
    card.querySelector('[data-f="hasHA"]').checked = !!p.hasHA;
    STATS.forEach(s => { card.querySelector(`[data-iv="${s}"]`).value = p.ivs[s] ?? ''; });
  }
  const t = odds.target;
  STATS.forEach(s => { document.querySelector(`[data-tiv="${s}"]`).value = t.ivs[s] ?? ''; });
  $('odds-nature').value = t.nature || ''; $('odds-ability').value = t.ability; $('odds-gender').value = t.gender;
  $('odds-ratio').value = String(t.ratio); $('odds-shiny').checked = !!t.shiny; $('odds-masuda').checked = !!t.masuda; $('odds-charm').checked = !!t.charm;
  computeOdds();
}
function readOddsForm() {
  for (const k of ['A', 'B']) {
    const card = document.querySelector(`[data-parent="${k}"]`);
    odds[k] = { role: card.querySelector('[data-f="role"]').value, item: card.querySelector('[data-f="item"]').value,
      nature: card.querySelector('[data-f="nature"]').value, hasHA: card.querySelector('[data-f="hasHA"]').checked,
      ivs: Object.fromEntries(STATS.map(s => [s, card.querySelector(`[data-iv="${s}"]`).value])) };
  }
  odds.target = { ivs: Object.fromEntries(STATS.map(s => [s, document.querySelector(`[data-tiv="${s}"]`).value])),
    nature: $('odds-nature').value, ability: $('odds-ability').value, gender: $('odds-gender').value, ratio: $('odds-ratio').value,
    shiny: $('odds-shiny').checked, masuda: $('odds-masuda').checked, charm: $('odds-charm').checked };
  try { localStorage.setItem(ODDS_KEY, JSON.stringify(odds)); } catch { /* ignore */ }
}
function computeOdds() {
  readOddsForm();
  const conv = p => ({ ...p, ivs: Object.fromEntries(STATS.map(s => [s, numOrNull(p.ivs[s])])) });
  const A = conv(odds.A), B = conv(odds.B), t = odds.target;
  const target = { ivs: Object.fromEntries(STATS.map(s => [s, numOrNull(t.ivs[s])])), nature: t.nature, ability: t.ability, gender: t.gender };
  const r = M.eggOdds({ target, A, B, genderRate: Number(t.ratio), shiny: t.shiny ? { want: true, masuda: t.masuda, charm: t.charm } : null });
  const pair = M.pairCheck(A, B);
  const total = pair.ok ? r.total : 0;
  const hints = [];
  if (!pair.ok) hints.push(['bad', pair.reason]);
  if (A.item !== 'destiny-knot' && B.item !== 'destiny-knot') hints.push(['warn', 'Neither parent holds a Destiny Knot, so only 3 IVs are inherited.']);
  if (A.item === 'destiny-knot' && B.item === 'destiny-knot') hints.push(['warn', 'Both parents hold a Destiny Knot. One is enough, so give the other an Everstone.']);
  if (t.nature && r.parts.nature === 0) hints.push(['bad', `The Everstone holder isn't ${pretty(t.nature)}, so that nature can never appear. Move the Everstone or change its nature.`]);
  if (t.nature && r.parts.nature > 0 && r.parts.nature < 1) hints.push(['warn', `No Everstone on a ${pretty(t.nature)} parent, so the nature is only 1 in 25.`]);
  if (t.ability === 'hidden' && r.parts.ability === 0) {
    const passer = M.abilityParent(A, B);
    hints.push(['bad', passer ? `The ability comes from Parent ${passer === A ? 'A' : 'B'} (the ${passer.role === 'female' ? 'female' : 'non-Ditto parent'}), and it doesn't have its Hidden Ability.` : "This pair can't pass an ability."]);
  }
  STATS.forEach(s => {
    const tv = target.ivs[s];
    if (tv !== null && A.ivs[s] !== tv && B.ivs[s] !== tv) hints.push(['warn', `Neither parent has ${tv} in ${STAT_NAMES[s]}, so it only shows up when that stat is random (1 in 32).`]);
  });
  const hatched = Number(localStorage.getItem('omni.odds.hatched') || 0);
  $('odds-result').innerHTML = `<h2>Result</h2>
    <div class="stats-grid">
      <div class="stat"><span>IVs</span><strong>${pct(r.parts.ivs)}</strong></div>
      <div class="stat"><span>Nature</span><strong>${pct(r.parts.nature)}</strong></div>
      <div class="stat"><span>Ability</span><strong>${pct(r.parts.ability)}</strong></div>
      <div class="stat"><span>Gender</span><strong>${pct(r.parts.gender)}</strong></div>
      ${t.shiny ? `<div class="stat"><span>Shiny</span><strong>${oneIn(r.parts.shiny)}</strong></div>` : ''}
      <div class="stat good"><span>Per egg</span><strong>${oneIn(total)}</strong></div>
      <div class="stat"><span>Eggs for 50%</span><strong>${fmtEggs(pair.ok ? r.eggs50 : Infinity)}</strong></div>
      <div class="stat"><span>Eggs for 90%</span><strong>${fmtEggs(pair.ok ? r.eggs90 : Infinity)}</strong></div>
    </div>
    <div class="counter"><label>Eggs hatched so far<input type="number" min="0" id="odds-hatched" value="${hatched}"></label>
      <p class="lead" style="margin:0 0 8px">Chance you'd have it by now: <strong class="good-text" id="odds-cum">${pct(M.cumulative(total, hatched), 1)}</strong></p></div>
    ${hints.map(([c, h]) => `<div class="notice ${c}">${c === 'bad' ? '✖' : '⚠'} ${esc(h)}</div>`).join('')}`;
  $('odds-hatched').addEventListener('input', e => {
    localStorage.setItem('omni.odds.hatched', e.target.value || 0);
    $('odds-cum').textContent = pct(M.cumulative(total, Number(e.target.value) || 0), 1);
  });
}
function setOddsRatio(gr) { $('odds-ratio').value = String(gr); computeOdds(); }
function planToOdds() {
  if (!plan.lastIdeal) { toast('Build a plan first'); return; }
  const { A, B, target, shiny, genderRate } = plan.lastIdeal;
  const str = ivs => Object.fromEntries(STATS.map(s => [s, ivs[s] === null || ivs[s] === undefined ? '' : String(ivs[s])]));
  odds = { A: { ...A, ivs: str(A.ivs) }, B: { ...B, ivs: str(B.ivs) },
    target: { ivs: str(target.ivs), nature: target.nature, ability: target.ability, gender: target.gender, ratio: String(genderRate),
      shiny: !!shiny, masuda: !!(shiny && shiny.masuda), charm: !!(shiny && shiny.charm) } };
  writeOddsForm(); switchView('odds');
  toast('Loaded ideal parents. Change them to match yours.');
}

// ---------------------------------------------------------------- IV checker
let ivBase = null;
async function loadIvBase(name) {
  if (name) { const r = await scan(name); if (!r) return; }
  if (!current.poke) return;
  ivBase = statsOf(current.poke);
  renderIvTable();
}
function renderIvTable() {
  const prev = {};
  document.querySelectorAll('#iv-table [data-row]').forEach(tr => { prev[tr.dataset.row] = { ev: tr.querySelector('[data-k="ev"]').value, val: tr.querySelector('[data-k="val"]').value }; });
  $('iv-table').innerHTML = `<thead><tr><th>Stat</th><th>Base</th><th>EVs</th><th>Stat shown</th><th>Possible IVs</th></tr></thead><tbody>${
    STATS.map(s => `<tr data-row="${s}"><td><strong>${STAT_NAMES[s]}</strong></td>
      <td><input type="number" min="1" max="255" data-k="base" value="${ivBase ? ivBase[s] : ''}" aria-label="${STAT_NAMES[s]} base"></td>
      <td><input type="number" min="0" max="252" data-k="ev" value="${prev[s]?.ev ?? 0}" aria-label="${STAT_NAMES[s]} EVs"></td>
      <td><input type="number" min="1" data-k="val" value="${prev[s]?.val ?? ''}" aria-label="${STAT_NAMES[s]} stat"></td>
      <td data-k="out">—</td></tr>`).join('')}</tbody>`;
  calcIvs();
}
function calcIvs() {
  const level = Math.max(1, Math.min(100, Number($('iv-level').value) || 50));
  const nature = $('iv-nature').value;
  document.querySelectorAll('#iv-table [data-row]').forEach(tr => {
    const s = tr.dataset.row;
    const base = Number(tr.querySelector('[data-k="base"]').value);
    const ev = Number(tr.querySelector('[data-k="ev"]').value) || 0;
    const val = tr.querySelector('[data-k="val"]').value;
    const out = tr.querySelector('[data-k="out"]');
    if (!base || val === '') { out.innerHTML = '<span class="sub">—</span>'; return; }
    const r = M.ivRange(s, base, Number(val), ev, level, M.natureMultiplier(nature, s));
    if (!r.length) { out.innerHTML = '<span class="bad-text">No match. Check level, nature and EVs.</span>'; return; }
    const lo = r[0], hi = r[r.length - 1];
    const cls = lo >= 30 ? 'good-text' : hi <= 1 ? 'bad-text' : lo >= 20 ? '' : 'warn-text';
    out.innerHTML = `<span class="iv-out ${cls}">${lo === hi ? lo : lo + '–' + hi}</span>${lo === 31 ? ' <span class="tag green">Best</span>' : hi === 0 ? ' <span class="tag red">Zero</span>' : ''}`;
  });
}

// ---------------------------------------------------------------- parent box
const BOX_KEY = 'omni.box';
let box = (() => { try { return JSON.parse(localStorage.getItem(BOX_KEY)) || []; } catch { return []; } })();
const saveBox = () => { try { localStorage.setItem(BOX_KEY, JSON.stringify(box)); } catch { toast('Could not save (storage full?)'); } };
function renderBoxForm() {
  $('bx-ivs').innerHTML = STATS.map(s => `<label class="iv-cell"><span>${STAT_SHORT[s]}</span><input type="number" min="0" max="31" placeholder="?" data-biv="${s}"></label>`).join('');
}
function renderBox() {
  const list = $('box-list');
  if (!box.length) { list.innerHTML = '<div class="card"><p class="empty">Your box is empty. Add your first parent above.</p></div>'; fillBoxSelects(); return; }
  list.innerHTML = box.map(p => {
    const perfect = STATS.filter(s => p.ivs[s] === 31).length;
    return `<div class="box-card">
      <div class="name">${esc(p.nick || pretty(p.species))}</div>
      <div class="meta">${esc(pretty(p.species))} · ${esc(pretty(p.role))} · ${esc(p.nature ? pretty(p.nature) : 'nature ?')}${p.hasHA ? ' · HA' : ''}${p.ball ? ' · ' + esc(p.ball) : ''}${p.lang ? ' · ' + esc(p.lang) : ''} · <span class="good-text">${perfect}IV</span></div>
      <div class="iv-chips">${STATS.map(s => { const v = p.ivs[s]; const c = v === 31 ? 'good-text' : v === 0 ? 'bad-text' : v === null || v === undefined ? 'sub' : 'warn-text';
        return `<div class="iv-chip ${c}"><small>${STAT_SHORT[s]}</small>${v ?? '?'}</div>`; }).join('')}</div>
      ${p.moves && p.moves.length ? `<p class="note" style="margin:0 0 10px">${esc(p.moves.join(', '))}</p>` : ''}
      <div class="row">
        <button class="btn small" data-use="A" data-id="${esc(p.id)}">Use as A</button>
        <button class="btn small" data-use="B" data-id="${esc(p.id)}">Use as B</button>
        <button class="btn small danger" data-del="${esc(p.id)}">Release</button>
      </div></div>`;
  }).join('');
  fillBoxSelects();
}
function fillBoxSelects() {
  document.querySelectorAll('[data-parent] [data-f="box"]').forEach(sel => {
    sel.innerHTML = '<option value="">—</option>' + box.map(p => `<option value="${esc(p.id)}">${esc((p.nick || pretty(p.species)) + ' (' + p.role + ')')}</option>`).join('');
  });
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function saveParent() {
  const species = $('bx-species').value.trim().toLowerCase();
  if (!species) { toast('Enter a Pokémon'); return; }
  const ivs = {};
  document.querySelectorAll('[data-biv]').forEach(i => { ivs[i.dataset.biv] = numOrNull(i.value); });
  box.push({ id: newId(), species, nick: $('bx-nick').value.trim(), role: $('bx-role').value, nature: $('bx-nature').value, hasHA: $('bx-ha').checked,
    ball: $('bx-ball').value.trim(), lang: $('bx-lang').value.trim(), ivs, moves: $('bx-moves').value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 4) });
  saveBox(); renderBox();
  ['bx-nick', 'bx-ball', 'bx-lang', 'bx-moves'].forEach(id => { $(id).value = ''; });
  document.querySelectorAll('[data-biv]').forEach(i => { i.value = ''; });
  $('bx-ha').checked = false;
  addLog('Parent saved: ' + species); toast('Saved to your box');
}
function useParent(slot, id) {
  const p = box.find(x => x.id === id); if (!p) return;
  odds[slot] = { ...odds[slot], role: p.role, nature: p.nature, hasHA: p.hasHA,
    ivs: Object.fromEntries(STATS.map(s => [s, p.ivs[s] === null || p.ivs[s] === undefined ? '' : String(p.ivs[s])])) };
  writeOddsForm();
}
function exportBox() {
  const blob = new Blob([JSON.stringify({ app: 'omni-monolith', version: 7, box }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'omni-monolith-box.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function importBox(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const incoming = Array.isArray(data) ? data : data.box;
      if (!Array.isArray(incoming)) throw new Error('no box in that file');
      const clean = incoming.filter(p => p && typeof p.species === 'string').map(p => ({
        id: String(p.id || newId()), species: String(p.species).slice(0, 40), nick: String(p.nick || '').slice(0, 24),
        role: ['female', 'male', 'ditto', 'genderless'].includes(p.role) ? p.role : 'female', nature: M.NATURE_MAP[p.nature] ? p.nature : '',
        hasHA: !!p.hasHA, ball: String(p.ball || '').slice(0, 24), lang: String(p.lang || '').slice(0, 24),
        ivs: Object.fromEntries(STATS.map(s => [s, numOrNull(p.ivs ? p.ivs[s] : null)])), moves: Array.isArray(p.moves) ? p.moves.map(String).slice(0, 4) : [] }));
      const ids = new Set(box.map(p => p.id));
      box = box.concat(clean.filter(p => !ids.has(p.id)));
      saveBox(); renderBox(); toast(`Imported ${clean.length} parent(s)`);
    } catch (e) { toast('Import failed: ' + e.message); }
  };
  reader.readAsText(file);
}

// ---------------------------------------------------------------- team bar (6 projects)
const TEAM_KEY = 'omni.team';
let team = (() => { try { const t = JSON.parse(localStorage.getItem(TEAM_KEY)); return Array.isArray(t) && t.length === 6 ? t : Array(6).fill(null); } catch { return Array(6).fill(null); } })();
let activeSlot = -1;
const planSnapshot = () => ({ ivs: { ...plan.ivs }, nature: $('plan-nature').value, ability: $('plan-ability').value, gender: $('plan-gender').value, shiny: $('plan-shiny').value, moves: [...plan.moves] });
function renderTeam() {
  $('team-bar').innerHTML = team.map((t, i) => t
    ? `<div class="team-slot filled${i === activeSlot ? ' active' : ''}" data-slot="${i}" role="button" tabindex="0" title="Load ${esc(t.label || pretty(t.species))}">
        ${t.sprite ? `<img src="${esc(t.sprite)}" alt="">` : ''}<div style="min-width:0"><div class="ts-name">${esc(t.label || pretty(t.species))}</div>
        <div class="ts-sub">${esc((t.plan && t.plan.nature ? pretty(t.plan.nature) + ' · ' : '') + (t.plan ? ivString(t.plan.ivs) : ''))}</div></div>
        <span class="ts-x" data-clear="${i}" title="Clear this slot" role="button" aria-label="Clear slot">✕</span></div>`
    : `<div class="team-slot" data-slot="${i}" role="button" tabindex="0">+ Slot ${i + 1}</div>`).join('');
}
const saveTeam = () => { try { localStorage.setItem(TEAM_KEY, JSON.stringify(team)); } catch { /* ignore */ } };
function saveToSlot(i) {
  if (!current.species) { toast('Scan a Pokémon first, then click a slot to save it'); return; }
  team[i] = { species: current.poke.name, label: curLabel(), sprite: current.lookIcon || iconOf(current.poke), plan: planSnapshot(), game: game.id };
  activeSlot = i; saveTeam(); renderTeam();
  addLog('Project saved to slot ' + (i + 1) + ': ' + curLabel()); toast('Saved to slot ' + (i + 1));
}
async function loadSlot(i) {
  const t = team[i]; if (!t) return;
  activeSlot = i; renderTeam();
  if (t.game && t.game !== game.id) setGame(t.game);
  const r = await scan(t.species); if (!r) return;
  if (t.plan) {
    plan.ivs = { ...t.plan.ivs }; renderPlanIvs();
    $('plan-nature').value = t.plan.nature || ''; $('plan-ability').value = t.plan.ability || 'any';
    $('plan-gender').value = t.plan.gender || 'any'; $('plan-shiny').value = t.plan.shiny || 'none';
    plan.moves = new Set(t.plan.moves || []); refreshPlanMoves();
  }
  switchView('planner');
  addLog('Project loaded from slot ' + (i + 1));
}
function teamClick(e) {
  const x = e.target.closest('[data-clear]');
  if (x) { e.stopPropagation(); const i = Number(x.dataset.clear); team[i] = null; if (activeSlot === i) activeSlot = -1; saveTeam(); renderTeam(); addLog('Slot ' + (i + 1) + ' cleared'); return; }
  const slot = e.target.closest('[data-slot]'); if (!slot) return;
  const i = Number(slot.dataset.slot);
  if (team[i]) loadSlot(i); else saveToSlot(i);
}

// ---------------------------------------------------------------- council
let currentProf = 'oak';
const quoteIdx = { oak: 0, elm: 0, birch: 0, rowan: 0 };
const VOICE = {
  oak: ['Lime. About {name}: ', 'Back in Pallet we would have done this by hand.'],
  elm: ['On {name}, the lineage data says ', "I double-checked this. Twice. I'm fine."],
  birch: ['Field notes on {name}: ', 'I verified this in the field. There was mud.'],
  rowan: ['Assessment of {name}: ', 'Do not make me give you the look.']
};
function renderProfQuote() {
  const p = COUNCIL[currentProf];
  const [quote, grumble] = p.quotes[quoteIdx[currentProf] % p.quotes.length];
  $('prof-portrait').textContent = p.portrait;
  $('prof-name-tag').textContent = 'Professor ' + pretty(currentProf);
  $('prof-name-tag').className = p.col;
  $('prof-gen').textContent = 'Gen ' + p.gen.replace(/\D/g, '');
  $('prof-quote').textContent = '"' + quote + '"';
  $('prof-grumble').textContent = 'Grumble: "' + grumble + '"';
}
function contextTips() {
  if (!current.poke) return [];
  const st = statsOf(current.poke), sp = current.species;
  const groups = sp.egg_groups.map(g => g.name);
  if (groups.includes('no-eggs')) return ['it is in the Undiscovered egg group. It does not breed. Catch it, or breed its evolved form if it is a baby.'];
  const tips = [];
  if (st.spe <= 60) tips.push(`base Speed ${st.spe}. That is Trick Room material. Breed 0 Speed with a Brave or Quiet nature, because Hyper Training cannot lower an IV.`);
  else if (st.spe >= 100) tips.push(`base Speed ${st.spe}. Keep 31 Speed and map the speed tiers it must outrun before the first egg.`);
  if (st.spa > st.atk + 10) tips.push(`Special Attack ${st.spa} over Attack ${st.atk}. Breed 0 Attack to soften confusion and Foul Play.`);
  if (st.atk > st.spa + 10) tips.push(`Attack ${st.atk} over Special Attack ${st.spa}. The Special Attack IV is irrelevant. Mark it "any" and save the eggs.`);
  if (sp.gender_rate === -1) tips.push('genderless. Ditto is the only partner, and the Hidden Ability can still pass through Ditto at 60%.');
  if (sp.gender_rate === 1) tips.push('only 12.5% female. Use Ditto so a male can pass the ability, or you will hunt females for days.');
  const ha = current.poke.abilities.find(a => a.is_hidden);
  if (ha) tips.push(`its Hidden Ability is ${pretty(ha.ability.name)}. 60% per egg once the female, or the non-Ditto parent, has it.`);
  const em = eggMovesFor();
  if (em.length) tips.push(`${em.length} egg moves in ${game.name}. Audit the donors in the Egg moves tab before chaining anything.`);
  if (sp.hatch_counter >= 30) tips.push(`${sp.hatch_counter} egg cycles. That is a long hatch. Flame Body in the party is not optional.`);
  tips.push(`egg groups ${groups.map(eggGroupName).join(' and ')}. Any opposite-gender partner from those, or Ditto, will do.`);
  return tips;
}
let adviceTurn = 0;
function giveAdvice() {
  const tips = contextTips();
  adviceTurn++;
  if (tips.length && adviceTurn % 2 === 1) {
    const [pre, grumble] = VOICE[currentProf];
    const tip = tips[Math.floor(adviceTurn / 2) % tips.length];
    $('prof-quote').textContent = '"' + pre.replace('{name}', curLabel()) + tip + '"';
    $('prof-grumble').textContent = 'Grumble: "' + grumble + '"';
    addLog('Professor ' + pretty(currentProf) + ' analyzed ' + curLabel());
    return;
  }
  quoteIdx[currentProf] = (quoteIdx[currentProf] + 1) % COUNCIL[currentProf].quotes.length;
  renderProfQuote(); addLog('Professor ' + pretty(currentProf) + ' advises');
}

// ---------------------------------------------------------------- bible + masuda
const titleCase = s => s.toLowerCase().replace(/(^|[\s(\-&])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bIv\b/g, 'IV').replace(/\bEv\b/g, 'EV').replace(/(\d)iv\b/gi, '$1IV');
function renderBible() {
  $('bible-doctrine').innerHTML = `<div class="actions" style="margin:0 0 12px"><button class="btn small" id="bible-expand">Expand all</button><button class="btn small" id="bible-collapse">Collapse all</button></div>` +
    BIBLE.map(b => { const [num, name] = b.h.split(' — ');
      return `<details class="doctrine"><summary>${esc(num.replace(' ', ''))} ${esc(titleCase(name || ''))}</summary>
      <div class="body"><p>${esc(b.t)}</p><div class="code">${b.c.map(esc).join('\n')}</div></div></details>`; }).join('');
  $('bible-expand').addEventListener('click', () => document.querySelectorAll('.doctrine').forEach(d => { d.open = true; }));
  $('bible-collapse').addEventListener('click', () => document.querySelectorAll('.doctrine').forEach(d => { d.open = false; }));
}
function setProtocol(key) {
  const p = PROTOCOLS[key];
  document.querySelectorAll('[data-protocol]').forEach(b => b.classList.toggle('on', b.dataset.protocol === key));
  $('breed-target-display').innerHTML = `<div class="protocol"><h4>${esc(titleCase(p.title.replace('§ PROTOCOL: ', '')))}</h4><p>${esc(p.text)}</p><div class="code">${esc(p.code)}</div></div>`;
  addLog('Protocol: ' + p.label.toLowerCase());
}
function calcMasuda() {
  const masuda = $('masuda-check').checked, charm = $('charm-check').checked;
  const eggs = Math.max(0, parseInt($('egg-count').value, 10) || 0);
  $('egg-slider').value = Math.min(eggs, 3000);
  localStorage.setItem('omni.masuda', JSON.stringify({ masuda, charm, eggs }));
  const p = M.shinyProbability({ masuda, charm });
  $('masuda-rate').textContent = '1/' + Math.round(1 / p);
  $('masuda-prob').textContent = (M.cumulative(p, eggs) * 100).toFixed(1) + '%';
  $('masuda-expected').textContent = M.eggsForConfidence(p, 0.5).toLocaleString() + ' / ' + M.eggsForConfidence(p, 0.9).toLocaleString();
}
function setGame(id) {
  game = gameById(id);
  $('game-select').value = game.id;
  localStorage.setItem('omni.game', game.id);
  if (current.poke) renderSpecimen();
  refreshPlanMoves(); renderEmMoves();
  $('em-results').innerHTML = '';
  addLog('Game: ' + game.name);
}

// ---------------------------------------------------------------- wiring
function init() {
  $('game-select').innerHTML = GAMES.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('');
  $('game-select').value = game.id;
  document.querySelectorAll('.nature-select').forEach(sel => { sel.innerHTML = natureOptions(true); });
  $('iv-nature').innerHTML = natureOptions(false); $('iv-nature').value = 'hardy';
  $('em-mirror-wrap').hidden = !game.notes.mirrorHerb;
  $('egg-log-game').textContent = '(' + game.name + ')';
  renderPlanIvs(); renderOddsParents(); renderBoxForm(); renderBox(); renderBible(); renderProfQuote(); renderIvTable(); renderTeam();

  const onSubmit = (id, fn) => $(id).addEventListener('submit', e => { e.preventDefault(); fn(); });
  $('nav-tabs').addEventListener('click', e => { const t = e.target.closest('.tab'); if (t) switchView(t.dataset.view); });
  const fromHash = location.hash.slice(1);
  if (document.getElementById('view-' + fromHash)) switchView(fromHash);
  $('game-select').addEventListener('change', e => setGame(e.target.value));
  $('team-bar').addEventListener('click', teamClick);
  $('team-bar').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); teamClick(e); } });

  onSubmit('scan-form', () => scan($('poke-search').value));
  $('poke-display').addEventListener('click', e => {
    const l = e.target.closest('[data-look]'); if (l) { setLook(l.dataset.look); return; }
    const b = e.target.closest('[data-scan]'); if (b) scan(b.dataset.scan);
  });
  $('poke-display').addEventListener('change', e => { if (e.target.matches('[data-looks]')) setLook(e.target.value); });
  $('egg-moves-list').addEventListener('click', e => { const li = e.target.closest('li[data-move]'); if (li) { switchView('eggmoves'); runDonorFinder(li.dataset.move); } });

  onSubmit('quick-form', quickPlan);
  $('plan-species').addEventListener('change', e => scan(e.target.value));
  $('plan-ivs').addEventListener('change', e => { const s = e.target.dataset.stat; if (s) plan.ivs[s] = e.target.value === '' ? null : Number(e.target.value); });
  document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => applyPreset(b.dataset.preset)));
  $('plan-moves').addEventListener('click', e => {
    const c = e.target.closest('.move-chip'); if (!c) return;
    const m = c.dataset.move;
    if (plan.moves.has(m)) plan.moves.delete(m);
    else if (plan.moves.size >= 4) { toast('A Pokémon can only know 4 moves'); return; }
    else plan.moves.add(m);
    c.classList.toggle('on', plan.moves.has(m));
  });
  $('plan-btn').addEventListener('click', buildPlan);
  $('plan-to-odds').addEventListener('click', planToOdds);
  $('plan-copy').addEventListener('click', async () => {
    if (!plan.text) { toast('Build a plan first'); return; }
    try { await navigator.clipboard.writeText(plan.text); toast('Plan copied'); } catch { toast('Copy failed. Select the text and copy it by hand.'); }
  });

  onSubmit('em-form', () => scan($('em-species').value));
  $('em-moves').addEventListener('click', e => { const c = e.target.closest('.move-chip'); if (c) runDonorFinder(c.dataset.move); });
  $('em-mirror').addEventListener('change', () => { const on = $('em-moves').querySelector('.move-chip.on'); if (on) runDonorFinder(on.dataset.move); });
  $('em-results').addEventListener('click', e => { const b = e.target.closest('[data-scan]'); if (b) scan(b.dataset.scan); });
  $('cc-btn').addEventListener('click', compatCheck);

  $('view-odds').addEventListener('input', e => { if (!e.target.closest('#odds-result')) computeOdds(); });
  $('view-odds').addEventListener('change', e => {
    if (e.target.dataset.f === 'box') { if (e.target.value) useParent(e.target.closest('[data-parent]').dataset.parent, e.target.value); return; }
    if (!e.target.closest('#odds-result')) computeOdds();
  });

  $('iv-load').addEventListener('click', () => loadIvBase($('iv-species').value));
  $('iv-table').addEventListener('input', calcIvs);
  $('iv-level').addEventListener('input', calcIvs);
  $('iv-nature').addEventListener('change', calcIvs);

  $('bx-save').addEventListener('click', saveParent);
  $('bx-export').addEventListener('click', exportBox);
  $('bx-import').addEventListener('change', e => { if (e.target.files[0]) importBox(e.target.files[0]); e.target.value = ''; });
  $('box-list').addEventListener('click', e => {
    const use = e.target.closest('[data-use]');
    if (use) { useParent(use.dataset.use, use.dataset.id); switchView('odds'); toast('Loaded into Parent ' + use.dataset.use); return; }
    const del = e.target.closest('[data-del]');
    if (!del) return;
    if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Sure?'; setTimeout(() => { delete del.dataset.armed; del.textContent = 'Release'; }, 2500); return; }
    box = box.filter(p => p.id !== del.dataset.del); saveBox(); renderBox();
  });

  document.querySelectorAll('[data-protocol]').forEach(b => b.addEventListener('click', () => setProtocol(b.dataset.protocol)));
  document.querySelectorAll('[data-prof]').forEach(t => t.addEventListener('click', () => {
    currentProf = t.dataset.prof;
    document.querySelectorAll('[data-prof]').forEach(x => x.classList.toggle('active', x === t));
    renderProfQuote();
  }));
  $('prof-quote-btn').addEventListener('click', giveAdvice);

  try { const m = JSON.parse(localStorage.getItem('omni.masuda')); if (m) { $('masuda-check').checked = !!m.masuda; $('charm-check').checked = !!m.charm; $('egg-count').value = m.eggs || 0; } } catch { /* ignore */ }
  ['masuda-check', 'charm-check'].forEach(id => $(id).addEventListener('change', calcMasuda));
  $('egg-count').addEventListener('input', calcMasuda);
  $('egg-slider').addEventListener('input', () => { $('egg-count').value = $('egg-slider').value; calcMasuda(); });
  const bump = n => () => { $('egg-count').value = (parseInt($('egg-count').value, 10) || 0) + n; calcMasuda(); };
  $('egg-plus').addEventListener('click', bump(1));
  $('egg-plus5').addEventListener('click', bump(5));
  calcMasuda();

  const tick = () => { $('clock').textContent = new Date().toLocaleTimeString('en-US', { hour12: false }); };
  setInterval(tick, 1000); tick();

  addLog('Omni-Monolith online. Welcome back, Lime.');
  addLog('Elder Council: 4 professors at their stations');
  addLog('Bible loaded: ' + BIBLE.length + ' doctrines');
  PokeAPI.speciesIndex().then(async names => {
    speciesNames = names;
    $('species-list').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
    addLog('PokéAPI connected: ' + names.length + ' species');
    const all = await PokeAPI.pokemonIndex().catch(() => []);
    const set = new Set(names);
    const forms = all.filter(n => !set.has(n) && F.isBreedableForm(n)).map(n => {
      const parts = n.split('-');
      let sp = null;
      for (let k = parts.length - 1; k > 0 && !sp; k--) if (set.has(parts.slice(0, k).join('-'))) sp = parts.slice(0, k).join('-');
      return sp ? [n, F.formLabel(n, sp)] : null;
    }).filter(Boolean);
    $('species-list').insertAdjacentHTML('beforeend', forms.map(([n, l]) => `<option value="${esc(n)}" label="${esc(l)}">`).join(''));
    if (forms.length) addLog('Forms indexed: ' + forms.length + ' regional and alternate forms');
  }).catch(e => addLog('PokéAPI offline: ' + e.message));
}

init();
})();
