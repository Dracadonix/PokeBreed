/* ============================================================
 * OMNI-MONOLITH v6.0 — APPLICATION LAYER
 * Depends on: Mechanics (mechanics.js), PokeAPI (api.js),
 * COUNCIL (council.js), BIBLE + PROTOCOLS (bible.js)
 * ============================================================ */
(() => {
'use strict';
const M = window.Mechanics;
const $ = id => document.getElementById(id);
const STATS = M.STAT_KEYS;

// ---------------------------------------------------------------- games
const GAMES = [
  { id: 'sv', name: 'Scarlet / Violet', vgs: ['scarlet-violet', 'the-teal-mask', 'the-indigo-disk'],
    notes: { where: 'Picnic basket (no Daycare)', ht: 50, mints: true, patch: true,
      eggMoves: 'At a picnic, a party Pokémon holding a Mirror Herb with an empty move slot learns its egg moves from any other party member that knows them, whatever the species or egg group. That is also the only way for male-only and genderless Pokémon to get egg moves.', mirrorHerb: true,
      extra: 'An Egg Power sandwich makes eggs appear faster.' } },
  { id: 'swsh', name: 'Sword / Shield', vgs: ['sword-shield', 'the-isle-of-armor', 'the-crown-tundra'],
    notes: { where: 'Nursery (Route 5 / Bridge Field)', ht: 100, mints: true, patch: true,
      eggMoves: 'Leaving two of the same species at the Nursery copies egg moves from one to the other.',
      extra: 'The Oval Charm makes eggs appear faster.' } },
  { id: 'bdsp', name: 'Brilliant Diamond / Shining Pearl', vgs: ['brilliant-diamond-and-shining-pearl'],
    notes: { where: 'Pokémon Day Care (Solaceon Town)', ht: 100, mints: true, patch: true,
      eggMoves: 'Leaving two of the same species at the Day Care copies egg moves from one to the other.', extra: 'Mints, Bottle Caps and the Ability Patch unlock after the main story.' } },
  { id: 'usum', name: 'Ultra Sun / Ultra Moon', vgs: ['ultra-sun-ultra-moon'],
    notes: { where: 'Pokémon Nursery (Paniola Ranch)', ht: 100, mints: false, patch: false, eggMoves: '', extra: '' } },
  { id: 'sm', name: 'Sun / Moon', vgs: ['sun-moon'],
    notes: { where: 'Pokémon Nursery (Paniola Ranch)', ht: 100, mints: false, patch: false, eggMoves: '', extra: '' } },
  { id: 'oras', name: 'Omega Ruby / Alpha Sapphire', vgs: ['omega-ruby-alpha-sapphire'],
    notes: { where: 'Day Care (Route 117)', ht: null, mints: false, patch: false, eggMoves: '', extra: '' } },
  { id: 'xy', name: 'X / Y', vgs: ['x-y'],
    notes: { where: 'Pokémon Day Care (Route 7)', ht: null, mints: false, patch: false, eggMoves: '', extra: '' } }
];
const gameById = id => GAMES.find(g => g.id === id) || GAMES[0];
let game = gameById(localStorage.getItem('omni.game') || 'sv');

// ---------------------------------------------------------------- utils
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pretty = s => String(s || '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const pct = (p, d = 2) => (p * 100).toFixed(p > 0 && p < 0.0001 ? 4 : d) + '%';
const oneIn = p => p <= 0 ? 'never' : p >= 1 ? 'every egg' : '1 in ' + Math.round(1 / p).toLocaleString();
const fmtEggs = n => n === Infinity ? '∞' : n.toLocaleString();
const loadingHTML = (msg = 'SEQUENCING...') => `<div class="loading"><div class="loader"></div>${esc(msg)}</div>`;
const genderText = gr => gr === -1 ? 'Genderless' : gr === 0 ? '100% ♂' : gr === 8 ? '100% ♀' : `♂ ${(100 - gr * 12.5).toFixed(1).replace('.0', '')}% / ♀ ${(gr * 12.5).toFixed(1).replace('.0', '')}%`;

function addLog(msg) {
  const log = $('terminal-log');
  const el = document.createElement('div');
  el.className = 'terminal-line';
  const ts = new Date().toLocaleTimeString('en-US', { hour12: false });
  el.innerHTML = '<span>[' + ts + '] &gt;</span> ' + esc(msg);
  log.appendChild(el);
  while (log.children.length > 80) log.removeChild(log.firstChild);
  log.scrollTop = log.scrollHeight;
}
let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
function statsOf(poke) {
  const o = {}; poke.stats.forEach(s => { o[M.API_STAT[s.stat.name]] = s.base_stat; }); return o;
}
function natureOptions(includeAny) {
  return (includeAny ? '<option value="">Any</option>' : '') + M.NATURES.map(([n, up, down]) =>
    `<option value="${n}">${pretty(n)}${up ? ` (+${M.STAT_LABELS[up]} −${M.STAT_LABELS[down]})` : ' (neutral)'}</option>`).join('');
}
function switchView(view) {
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
}

// ---------------------------------------------------------------- specimen state
const current = { poke: null, species: null, baseForm: null };

function eggMovesFor(poke, g = game) {
  return poke.moves
    .filter(m => m.version_group_details.some(d => d.move_learn_method.name === 'egg' && g.vgs.includes(d.version_group.name)))
    .map(m => m.move.name).sort();
}
function inGame(poke, g = game) {
  return poke.moves.some(m => m.version_group_details.some(d => g.vgs.includes(d.version_group.name)));
}

async function scan(query) {
  query = String(query || '').trim();
  if (!query) return null;
  const slug = PokeAPI.slug(query);
  if (current.poke && (current.poke.name === slug || current.species?.name === slug || String(current.poke.id) === slug)) return current;
  addLog('SCANNING: ' + slug.toUpperCase());
  ['poke-display', 'egg-moves-list', 'stat-bars', 'ability-registry', 'zero-iv-section', 'breed-profile'].forEach(id => { $(id).innerHTML = loadingHTML(); });
  try {
    let poke;
    try { poke = await PokeAPI.pokemon(slug); }
    catch (e) {
      // Species names like "deoxys" or "wormadam" need a form name: fall back to the default variety.
      const sp = await PokeAPI.species(slug);
      const def = sp.varieties.find(v => v.is_default) || sp.varieties[0];
      poke = await PokeAPI.get(def.pokemon.url);
    }
    addLog('POKEMON DATA OK — ID #' + poke.id);
    const species = await PokeAPI.species(poke.species.url);
    const baseForm = await PokeAPI.baseForm(species);
    Object.assign(current, { poke, species, baseForm });
    renderSpecimen();
    ['plan-species', 'em-species', 'iv-species'].forEach(id => { $(id).value = species.name; });
    $('poke-search').value = species.name;
    refreshPlanMoves(); renderEmMoves(); loadIvBase();
    setOddsRatio(species.gender_rate);
    addLog('SEQUENCE COMPLETE: ' + poke.name.toUpperCase());
    return current;
  } catch (e) {
    const msg = e.message.includes('Not found') ? 'No Pokémon called "' + query + '". Check the spelling.' : e.message;
    if (current.poke) { renderSpecimen(); toast(msg); }
    else {
      $('poke-display').innerHTML = `<div class="error-msg">&gt; ERROR: ${esc(msg)}</div>`;
      ['egg-moves-list', 'stat-bars', 'ability-registry', 'zero-iv-section', 'breed-profile'].forEach(id => { $(id).innerHTML = '<div class="muted">&gt; NO DATA</div>'; });
    }
    addLog('ERROR: ' + e.message.toUpperCase());
    return null;
  }
}

function renderSpecimen() {
  const { poke, species, baseForm } = current;
  const st = statsOf(poke);
  const types = poke.types.map(t => t.type.name);
  const sprite = poke.sprites?.front_default || '';
  const eggGroups = species.egg_groups.map(e => e.name);
  $('poke-display').innerHTML = `
    ${sprite ? `<img class="poke-sprite" src="${esc(sprite)}" width="64" height="64" alt="${esc(poke.name)}">` : ''}
    <div class="poke-name">${esc(pretty(poke.name))}</div>
    <div class="poke-id">#${String(species.id).padStart(4, '0')} // ${esc(types.join(' / ').toUpperCase())}</div>
    <div class="types">${types.map(t => `<span class="type-badge type-${esc(t)}">${esc(t.toUpperCase())}</span>`).join('')}</div>
    <div class="muted" style="font-size:9px">HEIGHT <span style="color:var(--text2)">${(poke.height / 10).toFixed(1)}m</span> · WEIGHT <span style="color:var(--text2)">${(poke.weight / 10).toFixed(1)}kg</span></div>`;

  const breedable = !eggGroups.includes('no-eggs');
  const rows = [
    ['EGG GROUPS', eggGroups.map(g => g === 'no-eggs' ? 'UNDISCOVERED' : g.toUpperCase()).join(' / ')],
    ['GENDER', genderText(species.gender_rate)],
    ['HATCHES AS', pretty(baseForm).toUpperCase()],
    ['EGG CYCLES', species.hatch_counter ?? '--'],
    ['BREEDABLE', breedable ? (eggGroups.includes('ditto') ? 'DITTO (UNIVERSAL)' : species.gender_rate === -1 ? 'WITH DITTO ONLY' : 'YES') : 'NO']
  ];
  $('breed-profile').innerHTML = rows.map(([k, v]) => `<div class="zero-row"><span class="zero-stat">${k}</span><span style="color:${k === 'BREEDABLE' && !breedable ? 'var(--red)' : 'var(--text)'}">${esc(v)}</span></div>`).join('');

  // base stats
  const total = Object.values(st).reduce((a, b) => a + b, 0);
  $('stat-bars').innerHTML = STATS.map(k => {
    const p = Math.round(st[k] / 255 * 100);
    const col = p >= 47 ? 'var(--green)' : p >= 31 ? 'var(--cyan)' : p >= 20 ? 'var(--amber)' : 'var(--red)';
    return `<div class="stat-row"><div class="stat-name">${M.STAT_LABELS[k]}</div><div class="stat-bar"><div class="stat-fill" style="width:${p}%;background:${col}"></div></div><div class="stat-num">${st[k]}</div></div>`;
  }).join('') + `<div class="stat-total">BST ${total}</div>`;

  const regular = poke.abilities.filter(a => !a.is_hidden), ha = poke.abilities.find(a => a.is_hidden);
  $('ability-registry').innerHTML = poke.abilities.map(a =>
    `<span class="ability-tag${a.is_hidden ? ' hidden' : ''}">${esc(pretty(a.ability.name).toUpperCase())}${a.is_hidden ? ' [HA]' : ''}</span>`).join('') +
    `<div class="ability-odds">${regular.length > 1 ? '&gt; REGULAR: 80% SAME SLOT AS PASSING PARENT<br>' : ''}${ha
      ? '&gt; HA: 60% IF THE ♀ (OR THE NON-DITTO PARENT) HAS IT<br>&gt; HA ♂ × ♀ PASSES NOTHING' + (game.notes.patch ? '<br>&gt; ABILITY PATCH UNLOCKS HA AFTER HATCH' : '')
      : '&gt; NO HIDDEN ABILITY'}</div>`;

  render0IV(st);
  renderEggLog();
}

function render0IV(st) {
  const physical = st.atk > st.spa + 10, special = st.spa > st.atk + 10;
  const rows = [
    { stat: 'SPEED', reason: st.spe <= 60 ? `BASE ${st.spe} — STRONG TRICK ROOM CANDIDATE` : `BASE ${st.spe} — ONLY FOR A DEDICATED TR BUILD`,
      badge: st.spe <= 60 ? 'badge-req' : 'badge-opt', label: st.spe <= 60 ? 'CONSIDER 0' : 'SITUATIONAL' },
    { stat: 'ATTACK', reason: special ? 'SPECIAL ATTACKER — CUTS CONFUSION + FOUL PLAY DMG' : physical ? 'PHYSICAL ATTACKER — KEEP 31' : 'MIXED — DEPENDS ON MOVESET',
      badge: special ? 'badge-req' : physical ? 'badge-no' : 'badge-opt', label: special ? '0 RECOMMENDED' : physical ? 'KEEP 31' : 'SITUATIONAL' },
    { stat: 'SP.ATK', reason: physical ? 'PHYSICAL ATTACKER — IV DOES NOT MATTER' : 'USES SPECIAL MOVES — KEEP 31',
      badge: physical ? 'badge-opt' : 'badge-no', label: physical ? 'ANY (SAVE EGGS)' : 'KEEP 31' }
  ];
  $('zero-iv-section').innerHTML = `<div style="font-family:'Share Tech Mono',monospace;font-size:9px;color:var(--amber);letter-spacing:2px;margin-bottom:6px">&gt; 0-IV VIABILITY MATRIX</div>` +
    rows.map(r => `<div class="zero-row"><div><div class="zero-stat">${r.stat}</div><div class="zero-reason">${r.reason}</div></div><span class="zero-badge ${r.badge}">${r.label}</span></div>`).join('');
}

function renderEggLog() {
  const list = $('egg-moves-list');
  $('egg-log-game').textContent = '— ' + game.name.toUpperCase();
  if (!current.poke) return;
  if (!inGame(current.poke)) {
    list.innerHTML = `<li style="border-left-color:var(--text3);color:var(--text3)"><span>NOT IN ${esc(game.name.toUpperCase())} DATA</span><span style="font-size:8px">--</span></li>`;
    return;
  }
  const ems = eggMovesFor(current.poke);
  list.innerHTML = ems.length ? ems.map(m => `<li data-move="${esc(m)}" title="Find donors in the Egg Move Lab"><span>${esc(pretty(m).toUpperCase())}</span><span class="tag direct">FIND DONORS</span></li>`).join('')
    : '<li style="border-left-color:var(--text3);color:var(--text3)"><span>NO EGG MOVES IN THIS GAME</span><span style="font-size:8px">--</span></li>';
}

// ---------------------------------------------------------------- planner
const plan = { ivs: Object.fromEntries(STATS.map(s => [s, 31])), moves: new Set(), text: '' };
const PRESETS = {
  '6iv': { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
  'phys': { hp: 31, atk: 31, def: 31, spa: null, spd: 31, spe: 31 },
  'spec': { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 },
  'tr-phys': { hp: 31, atk: 31, def: 31, spa: null, spd: 31, spe: 0 },
  'tr-spec': { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 0 }
};

function renderPlanIvs() {
  $('plan-ivs').innerHTML = STATS.map(s => `<div class="iv-input-cell"><span>${M.STAT_LABELS[s]}</span>
    <select data-stat="${s}">${[['31', '31'], ['0', '0'], ['', 'ANY']].map(([v, l]) => `<option value="${v}" ${String(plan.ivs[s] ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`).join('');
}
function applyPreset(key) { plan.ivs = { ...PRESETS[key] }; renderPlanIvs(); }

function refreshPlanMoves() {
  const box = $('plan-moves');
  if (!current.poke) { box.innerHTML = ''; return; }
  const ems = eggMovesFor(current.poke);
  for (const m of [...plan.moves]) if (!ems.includes(m)) plan.moves.delete(m);
  $('plan-move-count').textContent = ems.length ? `(${ems.length} available in ${game.name} — pick up to 4)` : `(none for ${pretty(current.species.name)} in ${game.name})`;
  box.innerHTML = ems.map(m => `<span class="move-chip${plan.moves.has(m) ? ' on' : ''}" data-move="${esc(m)}">${esc(pretty(m))}</span>`).join('');
}

function shinySetting(v) {
  return { none: null, masuda: { want: true, masuda: true }, 'masuda-charm': { want: true, masuda: true, charm: true },
    charm: { want: true, charm: true }, base: { want: true } }[v];
}
function ivString(ivs) { return STATS.map(s => ivs[s] === null || ivs[s] === undefined || ivs[s] === '' ? 'x' : ivs[s]).join('/'); }

function idealParents(species, target) {
  const full = Object.fromEntries(STATS.map(s => [s, target.ivs[s] ?? 31]));
  const gr = species.gender_rate;
  const role = gr === -1 ? 'genderless' : gr === 0 ? 'male' : 'female';
  const A = { role, ivs: full, nature: target.nature, item: target.nature ? 'everstone' : 'none', hasHA: target.ability === 'hidden' };
  const B = { role: 'ditto', ivs: full, nature: '', item: 'destiny-knot', hasHA: false };
  return { A, B };
}

async function buildPlan() {
  const name = $('plan-species').value.trim();
  if (!name) { toast('Enter a species first'); return; }
  const out = $('plan-output');
  out.innerHTML = loadingHTML('COMPILING BREEDING PLAN...');
  const res = await scan(name);
  if (!res) { out.innerHTML = '<div class="error-msg">&gt; Could not load that species.</div>'; return; }
  const { poke, species, baseForm } = current;
  const target = {
    ivs: { ...plan.ivs }, nature: $('plan-nature').value, ability: $('plan-ability').value, gender: $('plan-gender').value
  };
  const shiny = shinySetting($('plan-shiny').value);
  const moves = [...plan.moves];
  const groups = species.egg_groups.map(g => g.name);
  const st = statsOf(poke);
  const steps = [];
  const label = pretty(species.name), baseLabel = pretty(baseForm);
  addLog('PLAN: ' + label.toUpperCase() + ' ' + ivString(target.ivs));

  // 1 — specimen
  if (groups.includes('no-eggs')) {
    steps.push({ cls: 'bad', title: '01 // CANNOT BREED', html: `<p><strong>${esc(label)}</strong> is in the Undiscovered egg group, so it can't produce eggs. ${baseForm !== species.name ? '' : 'If it is a baby Pokémon, breed its evolved form instead (some need an incense held to hatch the baby).'} Legendaries and Mythicals have to be caught or received.</p>` });
    return renderPlan(steps);
  }
  const hasHA = poke.abilities.some(a => a.is_hidden);
  const haName = (poke.abilities.find(a => a.is_hidden) || {}).ability?.name;
  const warn = [];
  if (!inGame(poke)) warn.push(`${label} doesn't appear in ${game.name}'s move data, so it may not be available in that game. Switch the game at the top if needed.`);
  if (target.ability === 'hidden' && !hasHA) warn.push(`${label} has no Hidden Ability.`);
  if (target.gender === 'female' && species.gender_rate === 0) warn.push(`${label} is male-only.`);
  if (target.gender === 'male' && species.gender_rate === 8) warn.push(`${label} is female-only.`);
  if ((target.gender !== 'any') && species.gender_rate === -1) warn.push(`${label} is genderless.`);
  steps.push({ cls: warn.length ? 'warn' : 'good', title: '01 // SPECIMEN PROFILE', html: `
    <ul>
      <li>Target: <strong>${esc(target.nature ? pretty(target.nature) + ' ' : '')}${esc(label)}</strong> with IVs <strong class="hl">${ivString(target.ivs)}</strong>${target.ability === 'hidden' ? `, Hidden Ability <strong>${esc(pretty(haName))}</strong>` : ''}${shiny ? ', <strong class="hl-amber">shiny</strong>' : ''}.</li>
      <li>Eggs hatch as <strong>${esc(baseLabel)}</strong>. Egg groups: <strong>${esc(groups.join(', '))}</strong>. Gender: ${esc(genderText(species.gender_rate))}. Egg cycles: ${species.hatch_counter}.</li>
      <li>Game: <strong>${esc(game.name)}</strong>, breeding at the ${esc(game.notes.where)}.</li>
      ${warn.map(w => `<li class="hl-amber">⚠ ${esc(w)}</li>`).join('')}
    </ul>` });

  // 2 — parents
  const parentLines = [];
  if (groups.includes('ditto')) parentLines.push('This <em>is</em> Ditto: pair it with whatever you want to hatch. Ditto can’t produce Ditto eggs.');
  else if (species.gender_rate === -1) parentLines.push(`${esc(label)} is genderless, so its only partner is <strong>Ditto</strong>.`);
  else parentLines.push(`Pair a ${esc(label)} line Pokémon with <strong>Ditto</strong> (simplest) or with any opposite-gender Pokémon from the <strong>${esc(groups.join(' / '))}</strong> group${groups.length > 1 ? 's' : ''}. Ditto lets either gender of ${esc(label)} pass its ability.`);
  if (species.gender_rate === 0) parentLines.push(`${esc(label)} is male-only, so breed it with Ditto or a female from a shared egg group. The egg hatches as the female's species when you use a non-Ditto partner, so Ditto is the way to get ${esc(baseLabel)} eggs.`);
  if (target.ability === 'hidden') parentLines.push(`<strong>Hidden Ability:</strong> the ${esc(label)} parent must have ${esc(pretty(haName))}, and it must be the <strong>female</strong>, or be bred with <strong>Ditto</strong>. Each egg then has a 60% chance.${game.notes.patch ? ' No HA parent? Hatch a regular one and use an Ability Patch.' : ''}`);
  if (shiny && shiny.masuda) parentLines.push('<strong>Masuda:</strong> one parent must come from a game set to a different language. A foreign-language Ditto is the usual choice.');
  if (target.gender !== 'any') parentLines.push(`Gender can't be influenced: ${target.gender} eggs come ${pct(M.genderProbability(target.gender, species.gender_rate), 1)} of the time.`);
  steps.push({ title: '02 // PARENT SELECTION', html: `<ul>${parentLines.map(l => `<li>${l}</li>`).join('')}</ul>` });

  // 3 — egg moves
  if (moves.length) {
    const blocks = [];
    for (const mv of moves) {
      try {
        const donors = await findDonors(mv);
        const direct = donors.list.filter(d => d.direct);
        const pick = (direct.length ? direct : donors.list).slice(0, 5);
        blocks.push(`<li><strong>${esc(pretty(mv))}</strong>: ${pick.length ? pick.map(d => `${esc(pretty(d.name))} <span class="tag ${d.direct ? 'direct' : 'chain'}">${esc(d.how)}</span>`).join(' ') : '<span class="hl-red">no compatible donor found in this game</span>'}${!direct.length && pick.length ? ' <span class="hl-amber">(chain: breed the move onto one of these first)</span>' : ''}</li>`);
      } catch (e) { blocks.push(`<li><strong>${esc(pretty(mv))}</strong>: <span class="hl-red">${esc(e.message)}</span></li>`); }
    }
    steps.push({ title: '03 // EGG MOVE DONORS', html: `<p>Breed with a parent that knows the move. Either parent can pass egg moves (Gen 6+). ${esc(game.notes.eggMoves)}</p><ul>${blocks.join('')}</ul><p class="muted">Full donor lists: Egg Move Lab tab.</p>` });
  }

  // 4 — items
  const n = steps.length + 1;
  const items = [];
  items.push(target.nature ? `<strong>Everstone</strong> on the parent with a <strong>${esc(pretty(target.nature))}</strong> nature (locks the nature 100%).` : 'No Everstone needed: you didn\'t pick a nature.');
  items.push(`<strong>Destiny Knot</strong> on the ${target.nature ? 'other parent' : 'either parent'} (5 of 6 IVs inherited instead of 3).`);
  if (game.notes.mints && target.nature) items.push('No parent with the right nature? Breed anyway and use a Mint later. It changes the stat boost, not the nature shown.');
  steps.push({ title: String(n).padStart(2, '0') + ' // HELD ITEMS', html: `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>` });

  // 5 — IV climb
  const zeros = STATS.filter(s => target.ivs[s] === 0).map(s => M.STAT_LABELS[s]);
  const anys = STATS.filter(s => target.ivs[s] === null).map(s => M.STAT_LABELS[s]);
  steps.push({ title: String(n + 1).padStart(2, '0') + ' // IV CLIMB', html: `<ul>
    <li>Target spread <strong class="hl">${ivString(target.ivs)}</strong> (HP/Atk/Def/SpA/SpD/Spe).</li>
    ${zeros.length ? `<li>You need <strong>0 ${esc(zeros.join(' and 0 '))}</strong>. That can't be Hyper Trained, so at least one parent should carry ${zeros.length > 1 ? 'those 0s' : 'that 0'} (a 0 Speed Ditto is a classic Trick Room tool).</li>` : ''}
    ${anys.length ? `<li><strong>${esc(anys.join(', '))}</strong> doesn't matter, which saves a lot of eggs.</li>` : ''}
    <li>Hatch, check IVs (the Judge, or the IV Checker tab), and swap any baby that beats a parent into the pair. Keep going until both parents match the target.</li>
  </ul>` });

  // 6 — odds
  const { A, B } = idealParents(species, target);
  const odds = M.eggOdds({ target, A, B, genderRate: species.gender_rate, shiny });
  plan.lastIdeal = { A, B, target, shiny, genderRate: species.gender_rate };
  steps.push({ cls: 'good', title: String(n + 2).padStart(2, '0') + ' // FINAL STRETCH ODDS', html: `
    <p>Once both parents already carry the target IVs (Destiny Knot + Everstone${target.ability === 'hidden' ? ' + HA parent' : ''}), each egg has:</p>
    <div class="result-grid">
      <div class="result-cell"><span class="k">IVs</span><span class="v">${pct(odds.parts.ivs)}</span></div>
      <div class="result-cell"><span class="k">NATURE</span><span class="v">${pct(odds.parts.nature, 0)}</span></div>
      <div class="result-cell"><span class="k">ABILITY</span><span class="v">${pct(odds.parts.ability, 0)}</span></div>
      ${target.gender !== 'any' ? `<div class="result-cell"><span class="k">GENDER</span><span class="v">${pct(odds.parts.gender, 1)}</span></div>` : ''}
      ${shiny ? `<div class="result-cell"><span class="k">SHINY</span><span class="v">${oneIn(odds.parts.shiny)}</span></div>` : ''}
      <div class="result-cell main"><span class="k">PER EGG</span><span class="v">${pct(odds.total, 3)}</span></div>
      <div class="result-cell main"><span class="k">ODDS</span><span class="v">${oneIn(odds.total)}</span></div>
      <div class="result-cell"><span class="k">EGGS FOR 50%</span><span class="v">${fmtEggs(odds.eggs50)}</span></div>
      <div class="result-cell"><span class="k">EGGS FOR 90%</span><span class="v">${fmtEggs(odds.eggs90)}</span></div>
    </div>
    <p class="muted" style="margin-top:6px">Your real parents aren't perfect yet? Press "Open in Odds Lab" and enter them.</p>` });

  // 7 — hatch + post-hatch
  const post = [`Keep a Pokémon with <strong>Flame Body</strong> or <strong>Magma Armor</strong> in your party to halve hatch time (${species.hatch_counter} egg cycles for ${esc(baseLabel)}).`];
  if (game.notes.extra) post.push(esc(game.notes.extra));
  if (game.notes.ht) post.push(`Close on IVs? <strong>Hyper Training</strong> (Bottle Caps, Lv${game.notes.ht}) can raise stats to 31, but never to 0.`);
  if (game.notes.patch && target.ability === 'hidden') post.push('An <strong>Ability Patch</strong> can switch a regular ability to the Hidden Ability.');
  steps.push({ title: String(n + 3).padStart(2, '0') + ' // HATCH & FINISH', html: `<ul>${post.map(p => `<li>${p}</li>`).join('')}</ul>` });

  renderPlan(steps);
  addLog('PLAN COMPILED — ' + steps.length + ' STEPS');
}

function renderPlan(steps) {
  $('plan-output').innerHTML = steps.map(s => `<div class="plan-step ${s.cls || ''}"><div class="plan-step-title">${s.title}</div>${s.html}</div>`).join('');
  plan.text = [...$('plan-output').querySelectorAll('.plan-step')].map(el => el.innerText.trim()).join('\n\n');
}

// Quick plan — natural-language goal parsing (from the Breeding-Help Streamliner)
const GAME_WORDS = { sv: 'sv', scarlet: 'sv', violet: 'sv', swsh: 'swsh', sword: 'swsh', shield: 'swsh', bdsp: 'bdsp', usum: 'usum', oras: 'oras', xy: 'xy' };
const STOP = new Set(['i', 'want', 'a', 'an', 'the', 'to', 'breed', 'with', 'and', 'how', 'do', 'get', 'perfect', 'iv', 'ivs', 'shiny', 'ha', 'hidden', 'ability', 'trick', 'room', 'tr', 'male', 'female', 'masuda', 'charm', 'special', 'physical', 'competitive', 'for', 'vgc', 'please', 'make', 'me', 'my', 'that', 'knows', 'has', 'egg', 'move', 'moves', 'zero', 'speed', 'attack', 'one', 'in']);
let speciesNames = [];

async function quickPlan() {
  const raw = $('quick-input').value.toLowerCase().trim();
  if (!raw) return;
  const text = ' ' + raw.replace(/[^a-z0-9\s'-]/g, ' ') + ' ';
  const words = text.trim().split(/\s+/);
  const nature = M.NATURES.map(n => n[0]).find(n => words.includes(n)) || '';
  for (const w of words) if (GAME_WORDS[w]) { setGame(GAME_WORDS[w]); break; }
  // species: try 2-word then 1-word candidates against the index
  const nameSet = new Set(speciesNames);
  let speciesName = null;
  const cand = words.filter(w => !STOP.has(w) && !M.NATURE_MAP[w] && !GAME_WORDS[w] && !/^\d+iv$/.test(w) && !/^\d+$/.test(w));
  for (let i = 0; i < words.length - 1 && !speciesName; i++) { const j = words[i] + '-' + words[i + 1]; if (nameSet.has(j)) speciesName = j; }
  if (!speciesName) speciesName = cand.find(w => nameSet.has(w)) || (nameSet.size ? null : cand[0]);
  if (!speciesName) { toast('Couldn\'t spot a Pokémon name in that'); addLog('QUICK PLAN: NO SPECIES FOUND'); return; }
  const res = await scan(speciesName);
  if (!res) return;
  const st = statsOf(current.poke);
  const physical = st.atk >= st.spa;
  const tr = /\btrick room\b|\btr\b|0 ?spe(ed)?\b/.test(text);
  const ivMatch = text.match(/\b([0-6])\s*iv/);
  const count = ivMatch ? Number(ivMatch[1]) : null;
  if (tr) applyPreset(physical ? 'tr-phys' : 'tr-spec');
  else if (count === 6) applyPreset('6iv');
  else applyPreset(/\bspecial\b/.test(text) ? 'spec' : /\bphysical\b/.test(text) ? 'phys' : physical ? 'phys' : 'spec');
  $('plan-nature').value = nature;
  $('plan-ability').value = /\bha\b|hidden/.test(text) ? 'hidden' : 'any';
  $('plan-gender').value = /\bfemale\b/.test(text) ? 'female' : /\bmale\b/.test(text) ? 'male' : 'any';
  const wantsShiny = /\bshiny\b|\bmasuda\b/.test(text);
  $('plan-shiny').value = !wantsShiny ? 'none' : /\bcharm\b/.test(text) ? 'masuda-charm' : 'masuda';
  plan.moves.clear();
  const spaced = raw.replace(/-/g, ' ');
  for (const m of eggMovesFor(current.poke)) if (spaced.includes(m.replace(/-/g, ' ')) && plan.moves.size < 4) plan.moves.add(m);
  refreshPlanMoves();
  await buildPlan();
}

// ---------------------------------------------------------------- egg move lab
async function findDonors(moveName, mirror = false) {
  const { species } = current;
  const target = { name: species.name, eggGroups: species.egg_groups.map(g => g.name), genderRate: species.gender_rate };
  if (target.eggGroups.includes('no-eggs')) throw new Error(pretty(species.name) + ' cannot breed.');
  const groupSpecies = new Set((await Promise.all(target.eggGroups.filter(g => g !== 'ditto').map(g => PokeAPI.eggGroup(g)))).flat());
  const mv = await PokeAPI.move(moveName);
  const allLearners = mirror;
  const speciesOfForm = n => { if (allLearners) return n; const parts = n.split('-'); for (let k = parts.length; k > 0; k--) { const s = parts.slice(0, k).join('-'); if (groupSpecies.has(s)) return s; } return null; };
  const candidates = mv.learned_by_pokemon.map(p => p.name).filter(speciesOfForm);
  const truncated = candidates.length > 60;
  const results = await PokeAPI.pool(candidates.slice(0, 60), 6, async name => {
    const pk = await PokeAPI.pokemon(name);
    const entry = pk.moves.find(m => m.move.name === moveName);
    const details = entry ? entry.version_group_details.filter(d => game.vgs.includes(d.version_group.name)) : [];
    if (!details.length) return null;
    const sp = await PokeAPI.species(pk.species.url);
    const compat = M.speciesCompatible(target, { eggGroups: sp.egg_groups.map(g => g.name), genderRate: sp.gender_rate });
    if (!mirror && !compat.ok && sp.name !== species.name) return null;
    const methods = [...new Set(details.map(d => d.move_learn_method.name))];
    const lvl = Math.min(...details.filter(d => d.move_learn_method.name === 'level-up').map(d => d.level_learned_at));
    const how = methods.filter(m => m !== 'egg').map(m => m === 'level-up' ? (lvl > 0 ? 'LV ' + lvl : 'LV 1/EVO') : m === 'machine' ? 'TM' : m.toUpperCase()).join(' · ') || 'EGG (CHAIN)';
    return { name: pk.name, species: sp.name, sprite: pk.sprites?.front_default, direct: methods.some(m => m !== 'egg'), level: isFinite(lvl) ? lvl : 999,
      how, gender: sp.gender_rate, same: sp.name === species.name };
  });
  const list = results.filter(r => r && !r.error);
  // one row per species (forms collapse onto the first one found)
  const seen = new Set();
  const unique = list.filter(r => { const k = r.species + r.how; if (seen.has(k)) return false; seen.add(k); return true; });
  unique.sort((a, b) => (b.direct - a.direct) || (a.level - b.level) || a.name.localeCompare(b.name));
  return { list: unique, truncated };
}

function renderEmMoves(selected) {
  const box = $('em-moves');
  $('em-mirror-wrap').style.display = game.notes.mirrorHerb ? '' : 'none';
  if (!current.poke) return;
  const ems = eggMovesFor(current.poke);
  box.innerHTML = ems.length ? ems.map(m => `<span class="move-chip${m === selected ? ' on' : ''}" data-move="${esc(m)}">${esc(pretty(m))}</span>`).join('')
    : `<span class="muted">&gt; ${esc(pretty(current.species.name))} has no egg moves in ${esc(game.name)}</span>`;
}

async function runDonorFinder(moveName) {
  renderEmMoves(moveName);
  const out = $('em-results');
  out.innerHTML = loadingHTML('SEARCHING EGG GROUPS FOR ' + pretty(moveName).toUpperCase() + '...');
  addLog('DONOR SEARCH: ' + moveName.toUpperCase());
  try {
    const mirror = !!(game.notes.mirrorHerb && $('em-mirror') && $('em-mirror').checked);
    const { list, truncated } = await findDonors(moveName, mirror);
    if (!list.length) { out.innerHTML = `<div class="error-msg">&gt; No compatible Pokémon can pass ${esc(pretty(moveName))} to ${esc(pretty(current.species.name))} in ${esc(game.name)}.</div>`; return; }
    out.innerHTML = `<table class="data-table"><thead><tr><th></th><th>DONOR</th><th>HOW IT LEARNS ${esc(pretty(moveName).toUpperCase())}</th><th>GENDER</th><th></th></tr></thead><tbody>${
      list.map(d => `<tr><td>${d.sprite ? `<img src="${esc(d.sprite)}" alt="" loading="lazy">` : ''}</td><td>${esc(pretty(d.name))}</td>
        <td><span class="tag ${d.direct ? 'direct' : 'chain'}">${esc(d.how)}</span>${d.same ? '<span class="tag same">SAME SPECIES</span>' : ''}</td>
        <td>${esc(genderText(d.gender))}</td><td><button class="cyber-btn btn-sm" data-scan="${esc(d.species)}">SCAN</button></td></tr>`).join('')}</tbody></table>
      <p class="muted" style="margin-top:6px"><span class="tag direct">GREEN</span> learns it directly · <span class="tag chain">AMBER</span> only has it as an egg move too (breed it onto that one first).${truncated ? ' Showing the first 60 learners.' : ''}</p>`;
    addLog('DONORS FOUND: ' + list.length);
  } catch (e) {
    out.innerHTML = `<div class="error-msg">&gt; ${esc(e.message)}</div>`;
  }
}

async function compatCheck() {
  const a = $('cc-a').value.trim(), b = $('cc-b').value.trim();
  const out = $('cc-result');
  if (!a || !b) { out.innerHTML = '<div class="muted">&gt; enter two Pokémon</div>'; return; }
  out.innerHTML = loadingHTML('CHECKING...');
  try {
    const load = async n => { const sp = await PokeAPI.species(n).catch(async () => PokeAPI.species((await PokeAPI.pokemon(n)).species.url)); return sp; };
    const [x, y] = await Promise.all([load(a), load(b)]);
    const res = M.speciesCompatible(
      { eggGroups: x.egg_groups.map(g => g.name), genderRate: x.gender_rate },
      { eggGroups: y.egg_groups.map(g => g.name), genderRate: y.gender_rate });
    out.innerHTML = `<div class="plan-step ${res.ok ? 'good' : 'bad'}"><div class="plan-step-title">${res.ok ? 'COMPATIBLE' : 'NOT COMPATIBLE'}</div>
      <p>${esc(pretty(x.name))} (${esc(x.egg_groups.map(g => g.name).join(', '))}, ${esc(genderText(x.gender_rate))}) × ${esc(pretty(y.name))} (${esc(y.egg_groups.map(g => g.name).join(', '))}, ${esc(genderText(y.gender_rate))})</p>
      <p>${esc(res.reason)}${res.ok && !res.reason.includes('Ditto') ? ' Eggs hatch as the female\'s species.' : ''}</p></div>`;
  } catch (e) { out.innerHTML = `<div class="error-msg">&gt; ${esc(e.message)}</div>`; }
}

// ---------------------------------------------------------------- odds lab
const ITEMS = [['none', 'No item'], ['destiny-knot', 'Destiny Knot'], ['everstone', 'Everstone'],
  ...Object.entries(M.POWER_ITEMS).map(([k, s]) => [k, pretty(k) + ' (' + M.STAT_LABELS[s] + ')'])];
const ODDS_KEY = 'omni.odds';
const oddsDefault = () => ({
  A: { role: 'female', nature: '', item: 'everstone', hasHA: false, ivs: Object.fromEntries(STATS.map(s => [s, ''])) },
  B: { role: 'ditto', nature: '', item: 'destiny-knot', hasHA: false, ivs: Object.fromEntries(STATS.map(s => [s, ''])) },
  target: { ivs: Object.fromEntries(STATS.map(s => [s, '31'])), nature: '', ability: 'any', gender: 'any', ratio: '4', shiny: false, masuda: false, charm: false }
});
let odds = (() => { try { return { ...oddsDefault(), ...JSON.parse(localStorage.getItem(ODDS_KEY)) }; } catch { return oddsDefault(); } })();

function renderOddsParents() {
  $('odds-parents').innerHTML = ['A', 'B'].map(k => `
    <div class="card" data-parent="${k}">
      <h3>&gt; PARENT ${k}</h3>
      <div class="form-grid" style="grid-template-columns:1fr 1fr">
        <div class="field"><label>Gender</label><select class="cyber-select" data-f="role">
          ${[['female', 'Female'], ['male', 'Male'], ['ditto', 'Ditto'], ['genderless', 'Genderless']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
        <div class="field"><label>Held item</label><select class="cyber-select" data-f="item">${ITEMS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></div>
        <div class="field"><label>Nature</label><select class="cyber-select" data-f="nature">${natureOptions(true)}</select></div>
        <div class="field"><label>From box</label><select class="cyber-select" data-f="box"><option value="">—</option></select></div>
      </div>
      <div class="iv-input-row">${STATS.map(s => `<div class="iv-input-cell"><span>${M.STAT_LABELS[s]}</span><input type="number" min="0" max="31" placeholder="?" data-iv="${s}"></div>`).join('')}</div>
      <label class="check"><input type="checkbox" data-f="hasHA"> Has its Hidden Ability</label>
    </div>`).join('');
  $('odds-target-ivs').innerHTML = STATS.map(s => `<div class="iv-input-cell"><span>${M.STAT_LABELS[s]}</span><input type="number" min="0" max="31" placeholder="any" data-tiv="${s}"></div>`).join('');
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
  $('odds-ratio').value = String(t.ratio); $('odds-shiny').checked = t.shiny; $('odds-masuda').checked = t.masuda; $('odds-charm').checked = t.charm;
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
const numOrNull = v => (v === '' || v === null || v === undefined) ? null : Math.max(0, Math.min(31, Number(v)));
function computeOdds() {
  readOddsForm();
  const conv = p => ({ ...p, ivs: Object.fromEntries(STATS.map(s => [s, numOrNull(p.ivs[s])])) });
  const A = conv(odds.A), B = conv(odds.B), t = odds.target;
  const target = { ivs: Object.fromEntries(STATS.map(s => [s, numOrNull(t.ivs[s])])), nature: t.nature, ability: t.ability, gender: t.gender };
  const r = M.eggOdds({ target, A, B, genderRate: Number(t.ratio), shiny: t.shiny ? { want: true, masuda: t.masuda, charm: t.charm } : null });
  const pair = M.pairCheck(A, B);
  const hints = [];
  if (!pair.ok) hints.push(['bad', pair.reason]);
  if (A.item !== 'destiny-knot' && B.item !== 'destiny-knot') hints.push(['warn', 'Neither parent holds a Destiny Knot, so only 3 IVs are inherited.']);
  if (A.item === 'destiny-knot' && B.item === 'destiny-knot') hints.push(['warn', 'Both parents hold a Destiny Knot. One is enough; give the other an Everstone.']);
  if (t.nature && r.parts.nature === 0) hints.push(['bad', `The Everstone holder isn't ${pretty(t.nature)}, so that nature can never appear. Move the Everstone or change its nature.`]);
  if (t.nature && r.parts.nature < 1 && r.parts.nature > 0) hints.push(['warn', 'No Everstone on a ' + pretty(t.nature) + ' parent: the nature is only 1 in 25.']);
  if (t.ability === 'hidden' && r.parts.ability === 0) {
    const passer = M.abilityParent(A, B);
    hints.push(['bad', passer ? `The ability comes from Parent ${passer === A ? 'A' : 'B'} (${passer.role}), which doesn't have its HA.` : 'Two males can\'t breed, so no ability can pass.']);
  }
  STATS.forEach(s => {
    const tv = target.ivs[s];
    if (tv !== null && A.ivs[s] !== tv && B.ivs[s] !== tv) hints.push(['warn', `Neither parent has ${tv} in ${M.STAT_LABELS[s]}, so it only appears when that stat is random (1 in 32 of the time).`]);
  });
  const hatched = Number(localStorage.getItem('omni.odds.hatched') || 0);
  $('odds-result').innerHTML = `<h3>&gt; PER-EGG PROBABILITY</h3>
    <div class="result-grid">
      <div class="result-cell"><span class="k">IVs</span><span class="v">${pct(r.parts.ivs, 3)}</span></div>
      <div class="result-cell"><span class="k">NATURE</span><span class="v">${pct(r.parts.nature, 0)}</span></div>
      <div class="result-cell"><span class="k">ABILITY</span><span class="v">${pct(r.parts.ability, 0)}</span></div>
      <div class="result-cell"><span class="k">GENDER</span><span class="v">${pct(r.parts.gender, 1)}</span></div>
      <div class="result-cell"><span class="k">SHINY</span><span class="v">${t.shiny ? oneIn(r.parts.shiny) : '—'}</span></div>
      <div class="result-cell main"><span class="k">PER EGG</span><span class="v">${pair.ok ? pct(r.total, 4) : '0%'}</span></div>
      <div class="result-cell main"><span class="k">ODDS</span><span class="v">${pair.ok ? oneIn(r.total) : 'never'}</span></div>
      <div class="result-cell"><span class="k">EGGS FOR 50%</span><span class="v">${pair.ok ? fmtEggs(r.eggs50) : '∞'}</span></div>
      <div class="result-cell"><span class="k">EGGS FOR 90%</span><span class="v">${pair.ok ? fmtEggs(r.eggs90) : '∞'}</span></div>
    </div>
    <div class="row" style="margin-top:10px">
      <span class="field-label">EGGS HATCHED SO FAR</span>
      <input class="masuda-input" type="number" min="0" id="odds-hatched" value="${hatched}">
      <span class="muted">→ chance you'd have it by now: <strong class="hl" id="odds-cum">${pct(pair.ok ? M.cumulative(r.total, hatched) : 0, 1)}</strong></span>
    </div>
    ${hints.map(([c, h]) => `<div class="plan-step ${c}" style="margin-top:6px;padding:6px 10px"><p>${c === 'bad' ? '✖' : '⚠'} ${esc(h)}</p></div>`).join('')}`;
  $('odds-hatched').addEventListener('input', e => {
    localStorage.setItem('omni.odds.hatched', e.target.value || 0);
    $('odds-cum').textContent = pct(pair.ok ? M.cumulative(r.total, Number(e.target.value) || 0) : 0, 1);
  });
}
function setOddsRatio(gr) { $('odds-ratio').value = String(gr); computeOdds(); }
function planToOdds() {
  if (!plan.lastIdeal) { toast('Build a plan first'); return; }
  const { A, B, target, shiny, genderRate } = plan.lastIdeal;
  const strIvs = ivs => Object.fromEntries(STATS.map(s => [s, ivs[s] === null || ivs[s] === undefined ? '' : String(ivs[s])]));
  odds = { A: { ...A, ivs: strIvs(A.ivs) }, B: { ...B, ivs: strIvs(B.ivs) },
    target: { ivs: strIvs(target.ivs), nature: target.nature, ability: target.ability, gender: target.gender, ratio: String(genderRate),
      shiny: !!shiny, masuda: !!(shiny && shiny.masuda), charm: !!(shiny && shiny.charm) } };
  writeOddsForm();
  switchView('odds');
  toast('Loaded ideal parents. Edit them to match yours.');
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
  document.querySelectorAll('#iv-table [data-row]').forEach(tr => {
    prev[tr.dataset.row] = { ev: tr.querySelector('[data-k="ev"]').value, val: tr.querySelector('[data-k="val"]').value };
  });
  $('iv-table').innerHTML = `<thead><tr><th>STAT</th><th>BASE</th><th>EVs</th><th>STAT SHOWN</th><th>POSSIBLE IVs</th></tr></thead><tbody>${
    STATS.map(s => `<tr data-row="${s}"><td>${M.STAT_LABELS[s]}</td>
      <td><input class="masuda-input cyan" type="number" min="1" max="255" data-k="base" value="${ivBase ? ivBase[s] : ''}"></td>
      <td><input class="masuda-input" type="number" min="0" max="252" data-k="ev" value="${prev[s]?.ev ?? 0}"></td>
      <td><input class="masuda-input green" type="number" min="1" data-k="val" value="${prev[s]?.val ?? ''}"></td>
      <td data-k="out" style="font-family:'Orbitron',monospace">—</td></tr>`).join('')}</tbody>`;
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
    if (!base || val === '') { out.innerHTML = '<span class="muted">—</span>'; return; }
    const r = M.ivRange(s, base, Number(val), ev, level, M.natureMultiplier(nature, s));
    if (!r.length) { out.innerHTML = '<span class="hl-red" style="font-size:10px">NO MATCH — check level/nature/EVs</span>'; return; }
    const lo = r[0], hi = r[r.length - 1];
    const col = hi === 31 && lo >= 30 ? 'var(--green)' : lo === 0 && hi <= 1 ? 'var(--red)' : lo >= 20 ? 'var(--cyan)' : 'var(--amber)';
    out.innerHTML = `<span style="color:${col}">${lo === hi ? lo : lo + '–' + hi}</span>${hi === 31 && lo === 31 ? ' <span class="tag direct">BEST</span>' : lo === 0 && hi === 0 ? ' <span class="tag chain">NO GOOD</span>' : ''}`;
  });
}

// ---------------------------------------------------------------- parent box
const BOX_KEY = 'omni.box';
let box = (() => { try { return JSON.parse(localStorage.getItem(BOX_KEY)) || []; } catch { return []; } })();
const saveBox = () => { try { localStorage.setItem(BOX_KEY, JSON.stringify(box)); } catch { toast('Could not save (storage full?)'); } };

function renderBoxForm() {
  $('bx-ivs').innerHTML = STATS.map(s => `<div class="iv-input-cell"><span>${M.STAT_LABELS[s]}</span><input type="number" min="0" max="31" placeholder="?" data-biv="${s}"></div>`).join('');
}
function renderBox() {
  const list = $('box-list');
  if (!box.length) { list.innerHTML = '<div class="muted">&gt; BOX EMPTY — register your first parent above.</div>'; fillBoxSelects(); return; }
  list.innerHTML = box.map(p => {
    const perfect = STATS.filter(s => p.ivs[s] === 31).length;
    return `<div class="box-card">
      <div class="name">${esc(p.nick || pretty(p.species))}</div>
      <div class="meta">${esc(pretty(p.species))} · ${esc(p.role.toUpperCase())} · ${esc(p.nature ? pretty(p.nature) : '?')}${p.hasHA ? ' · HA' : ''}${p.ball ? ' · ' + esc(p.ball) : ''}${p.lang ? ' · ' + esc(p.lang) : ''} · <span class="hl">${perfect}IV</span></div>
      <div class="iv-chips">${STATS.map(s => { const v = p.ivs[s]; const c = v === 31 ? 'var(--green)' : v === 0 ? 'var(--red)' : v === null || v === undefined ? 'var(--text3)' : 'var(--amber)';
        return `<div class="iv-chip" style="color:${c}"><small>${M.STAT_LABELS[s]}</small>${v ?? '?'}</div>`; }).join('')}</div>
      ${p.moves && p.moves.length ? `<div class="muted" style="font-size:9px;margin-bottom:6px">${esc(p.moves.join(', '))}</div>` : ''}
      <div class="row" style="margin:0">
        <button class="cyber-btn btn-sm" data-use="A" data-id="${esc(p.id)}">USE AS A</button>
        <button class="cyber-btn btn-sm" data-use="B" data-id="${esc(p.id)}">USE AS B</button>
        <button class="cyber-btn btn-sm red" data-del="${esc(p.id)}">RELEASE</button>
      </div></div>`;
  }).join('');
  fillBoxSelects();
}
function fillBoxSelects() {
  document.querySelectorAll('[data-parent] [data-f="box"]').forEach(sel => {
    sel.innerHTML = '<option value="">—</option>' + box.map(p => `<option value="${esc(p.id)}">${esc((p.nick || pretty(p.species)) + ' (' + p.role + ')')}</option>`).join('');
  });
}
function saveParent() {
  const species = $('bx-species').value.trim().toLowerCase();
  if (!species) { toast('Enter a species'); return; }
  const ivs = {};
  document.querySelectorAll('[data-biv]').forEach(i => { ivs[i.dataset.biv] = numOrNull(i.value); });
  box.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), species, nick: $('bx-nick').value.trim(), role: $('bx-role').value,
    nature: $('bx-nature').value, hasHA: $('bx-ha').checked, ball: $('bx-ball').value.trim(), lang: $('bx-lang').value.trim(), ivs,
    moves: $('bx-moves').value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 4) });
  saveBox(); renderBox();
  ['bx-nick', 'bx-ball', 'bx-lang', 'bx-moves'].forEach(id => { $(id).value = ''; });
  document.querySelectorAll('[data-biv]').forEach(i => { i.value = ''; });
  $('bx-ha').checked = false;
  addLog('BOX: REGISTERED ' + species.toUpperCase()); toast('Saved to box');
}
function useParent(slot, id) {
  const p = box.find(x => x.id === id); if (!p) return;
  odds[slot] = { ...odds[slot], role: p.role, nature: p.nature, hasHA: p.hasHA,
    ivs: Object.fromEntries(STATS.map(s => [s, p.ivs[s] === null || p.ivs[s] === undefined ? '' : String(p.ivs[s])])) };
  writeOddsForm();
}
function exportBox() {
  const blob = new Blob([JSON.stringify({ app: 'omni-monolith', version: 6, box }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'omni-monolith-box.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function importBox(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const incoming = Array.isArray(data) ? data : data.box;
      if (!Array.isArray(incoming)) throw new Error('No box in file');
      const clean = incoming.filter(p => p && typeof p.species === 'string').map(p => ({
        id: String(p.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), species: String(p.species).slice(0, 40),
        nick: String(p.nick || '').slice(0, 24), role: ['female', 'male', 'ditto', 'genderless'].includes(p.role) ? p.role : 'female',
        nature: M.NATURE_MAP[p.nature] ? p.nature : '', hasHA: !!p.hasHA, ball: String(p.ball || '').slice(0, 24), lang: String(p.lang || '').slice(0, 24),
        ivs: Object.fromEntries(STATS.map(s => [s, numOrNull(p.ivs ? p.ivs[s] : null)])),
        moves: Array.isArray(p.moves) ? p.moves.map(String).slice(0, 4) : [] }));
      const ids = new Set(box.map(p => p.id));
      box = box.concat(clean.filter(p => !ids.has(p.id)));
      saveBox(); renderBox(); toast(`Imported ${clean.length} parent(s)`);
    } catch (e) { toast('Import failed: ' + e.message); }
  };
  reader.readAsText(file);
}

// ---------------------------------------------------------------- council + bible + masuda
let currentProf = 'oak';
const quoteIdx = { oak: 0, elm: 0, birch: 0, rowan: 0 };
function renderProfQuote() {
  const p = COUNCIL[currentProf];
  const [quote, grumble] = p.quotes[quoteIdx[currentProf] % p.quotes.length];
  $('prof-portrait').textContent = p.portrait;
  $('prof-name-tag').textContent = p.name; $('prof-name-tag').className = p.col;
  $('prof-gen').textContent = '// ' + p.gen;
  $('prof-quote').textContent = '"' + quote + '"';
  $('prof-grumble').textContent = '> GRUMBLE: "' + grumble + '"';
}
// Context-aware advice about the scanned specimen, in each professor's voice.
const VOICE = {
  oak: ['Lime. Regarding {name}: ', 'Back in Pallet we would have done this by hand.'],
  elm: ['On {name}, the lineage data says: ', 'I double-checked this. Twice. I\'m fine.'],
  birch: ['Field notes on {name}: ', 'I verified this in the field. There was mud.'],
  rowan: ['Assessment of {name}: ', 'Do not make me give you the look.']
};
function contextTips() {
  if (!current.poke) return [];
  const st = statsOf(current.poke), sp = current.species, name = pretty(sp.name);
  const groups = sp.egg_groups.map(g => g.name);
  const tips = [];
  if (groups.includes('no-eggs')) return [`${name} is in the Undiscovered egg group. It does not breed. Catch it, or breed its evolved form if it is a baby.`];
  if (st.spe <= 60) tips.push(`base Speed ${st.spe}. That is Trick Room material. Breed 0 Speed with a Brave or Quiet nature, because Hyper Training cannot lower an IV.`);
  else if (st.spe >= 100) tips.push(`base Speed ${st.spe}. Keep 31 Speed and map the speed tiers it must outrun before the first egg.`);
  if (st.spa > st.atk + 10) tips.push(`Special Attack ${st.spa} over Attack ${st.atk}. Breed 0 Attack to soften confusion and Foul Play.`);
  if (st.atk > st.spa + 10) tips.push(`Attack ${st.atk} over Special Attack ${st.spa}. The Special Attack IV is irrelevant. Mark it "any" and save the eggs.`);
  if (sp.gender_rate === -1) tips.push('genderless. Ditto is the only partner, and the HA can still pass through Ditto breeding at 60%.');
  if (sp.gender_rate === 1) tips.push('only 12.5% female. Use Ditto so a male can pass the ability, or you will hunt females for days.');
  if (current.poke.abilities.some(a => a.is_hidden)) tips.push(`its Hidden Ability is ${pretty(current.poke.abilities.find(a => a.is_hidden).ability.name)}. 60% per egg once the female or non-Ditto parent has it.`);
  const em = eggMovesFor(current.poke);
  if (em.length) tips.push(`${em.length} egg moves in ${game.name}. Audit donors in the Egg Move Lab before chaining anything.`);
  if (sp.hatch_counter >= 30) tips.push(`${sp.hatch_counter} egg cycles. That is a long hatch. Flame Body in the party is not optional.`);
  tips.push(`egg groups ${groups.join(' and ')}. Any opposite-gender partner from those groups, or Ditto, will do.`);
  return tips;
}
let adviceTurn = 0;
function giveAdvice() {
  const tips = contextTips();
  adviceTurn++;
  if (tips.length && adviceTurn % 2 === 1) {
    const [pre, grumble] = VOICE[currentProf];
    const tip = tips[Math.floor(adviceTurn / 2) % tips.length];
    $('prof-quote').textContent = '"' + pre.replace('{name}', pretty(current.species.name)) + tip + '"';
    $('prof-grumble').textContent = '> GRUMBLE: "' + grumble + '"';
    addLog('COUNCIL QUERY: ' + COUNCIL[currentProf].name + ' ANALYZES ' + current.species.name.toUpperCase());
    return;
  }
  quoteIdx[currentProf] = (quoteIdx[currentProf] + 1) % COUNCIL[currentProf].quotes.length;
  renderProfQuote(); addLog('COUNCIL QUERY: ' + COUNCIL[currentProf].name + ' advises.');
}

// ---------------------------------------------------------------- team bar (6 active projects)
const TEAM_KEY = 'omni.team';
let team = (() => { try { const t = JSON.parse(localStorage.getItem(TEAM_KEY)); return Array.isArray(t) && t.length === 6 ? t : Array(6).fill(null); } catch { return Array(6).fill(null); } })();
let activeSlot = -1;
function planSnapshot() {
  return { ivs: { ...plan.ivs }, nature: $('plan-nature').value, ability: $('plan-ability').value, gender: $('plan-gender').value,
    shiny: $('plan-shiny').value, moves: [...plan.moves] };
}
function renderTeam() {
  $('team-bar').innerHTML = team.map((t, i) => t
    ? `<div class="team-slot filled${i === activeSlot ? ' active' : ''}" data-slot="${i}" title="Load ${esc(pretty(t.species))}">
        ${t.sprite ? `<img src="${esc(t.sprite)}" alt="">` : ''}<div style="min-width:0"><div class="ts-name">${esc(pretty(t.species).toUpperCase())}</div>
        <div class="ts-sub">${esc((t.plan && t.plan.nature ? pretty(t.plan.nature) + ' · ' : '') + (t.plan ? ivString(t.plan.ivs) : ''))}</div></div>
        <span class="ts-x" data-clear="${i}" title="Clear slot">✕</span></div>`
    : `<div class="team-slot" data-slot="${i}" title="Save the current specimen here">+ SLOT ${i + 1}</div>`).join('') +
    `<button class="cyber-btn btn-sm green" id="team-save" title="Save the scanned Pokémon and its plan settings">SAVE PROJECT</button>`;
}
function saveTeam() { try { localStorage.setItem(TEAM_KEY, JSON.stringify(team)); } catch { /* ignore */ } }
function saveToSlot(i) {
  if (!current.species) { toast('Scan a Pokémon first'); return; }
  team[i] = { species: current.species.name, sprite: current.poke.sprites?.front_default || '', plan: planSnapshot(), game: game.id };
  activeSlot = i; saveTeam(); renderTeam();
  addLog('PROJECT SAVED TO SLOT ' + (i + 1) + ': ' + current.species.name.toUpperCase());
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
  addLog('PROJECT LOADED FROM SLOT ' + (i + 1));
}
function teamClick(e) {
  const x = e.target.closest('[data-clear]');
  if (x) { const i = Number(x.dataset.clear); team[i] = null; if (activeSlot === i) activeSlot = -1; saveTeam(); renderTeam(); addLog('SLOT ' + (i + 1) + ' CLEARED'); return; }
  if (e.target.id === 'team-save') {
    const i = activeSlot >= 0 && team[activeSlot] && team[activeSlot].species === current.species?.name ? activeSlot : team.findIndex(t => !t);
    if (i < 0) { toast('All 6 slots are full. Clear one first.'); return; }
    saveToSlot(i); toast('Saved to slot ' + (i + 1)); return;
  }
  const slot = e.target.closest('[data-slot]'); if (!slot) return;
  const i = Number(slot.dataset.slot);
  if (team[i]) loadSlot(i); else saveToSlot(i);
}

function renderBible() {
  $('bible-doctrine').innerHTML = `<div class="row"><button class="cyber-btn btn-sm" id="bible-expand">EXPAND ALL</button><button class="cyber-btn btn-sm" id="bible-collapse">COLLAPSE ALL</button></div>` +
    BIBLE.map((b, i) => `<details class="bible-entry"${i === 0 ? ' open' : ''}><summary><div class="bible-header">${esc(b.h)}</div></summary><div class="bible-text">${esc(b.t)}</div><div class="bible-code">${b.c.map(l => '&gt; ' + esc(l)).join('<br>')}</div></details>`).join('');
  $('bible-expand').addEventListener('click', () => document.querySelectorAll('#bible-doctrine details').forEach(d => { d.open = true; }));
  $('bible-collapse').addEventListener('click', () => document.querySelectorAll('#bible-doctrine details').forEach(d => { d.open = false; }));
}
function setProtocol(key) {
  const p = PROTOCOLS[key];
  $('breed-target-display').innerHTML = `<span class="breed-target-badge ${p.badge}">${esc(p.label)}</span>
    <div class="bible-entry"><div class="bible-header">${esc(p.title)}</div><div class="bible-text">${esc(p.text)}</div>
    <div class="bible-code">${p.code.split('\n').map(l => '&gt; ' + esc(l)).join('<br>')}</div></div>`;
  addLog('PROTOCOL LOADED: ' + p.label);
}
function calcMasuda() {
  const masuda = $('masuda-check').checked, charm = $('charm-check').checked;
  const eggs = Math.max(0, parseInt($('egg-count').value, 10) || 0);
  localStorage.setItem('omni.masuda', JSON.stringify({ masuda, charm, eggs }));
  const p = M.shinyProbability({ masuda, charm });
  $('masuda-rate').textContent = '1/' + Math.round(1 / p);
  $('masuda-prob').textContent = (M.cumulative(p, eggs) * 100).toFixed(2) + '%';
  $('masuda-expected').textContent = M.eggsForConfidence(p, 0.5).toLocaleString() + ' / ' + M.eggsForConfidence(p, 0.9).toLocaleString();
}

function setGame(id) {
  game = gameById(id);
  $('game-select').value = game.id;
  localStorage.setItem('omni.game', game.id);
  renderEggLog(); refreshPlanMoves(); renderEmMoves();
  $('em-results').innerHTML = '';
  addLog('GAME: ' + game.name.toUpperCase());
}

// ---------------------------------------------------------------- wiring
function init() {
  $('game-select').innerHTML = GAMES.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('');
  $('game-select').value = game.id;
  document.querySelectorAll('.nature-select').forEach(sel => { sel.innerHTML = natureOptions(true); });
  $('iv-nature').innerHTML = natureOptions(false); $('iv-nature').value = 'hardy';
  renderPlanIvs(); renderOddsParents(); renderBoxForm(); renderBox(); renderBible(); renderProfQuote(); renderIvTable();
  $('egg-log-game').textContent = '— ' + game.name.toUpperCase();

  // nav
  $('nav-tabs').addEventListener('click', e => { const t = e.target.closest('.nav-tab'); if (t) switchView(t.dataset.view); });
  const fromHash = location.hash.slice(1);
  if (document.getElementById('view-' + fromHash)) switchView(fromHash);
  $('game-select').addEventListener('change', e => setGame(e.target.value));

  // scanner
  $('scan-btn').addEventListener('click', () => scan($('poke-search').value));
  $('poke-search').addEventListener('keydown', e => { if (e.key === 'Enter') scan($('poke-search').value); });
  $('egg-moves-list').addEventListener('click', e => {
    const li = e.target.closest('li[data-move]'); if (!li) return;
    switchView('eggmoves'); runDonorFinder(li.dataset.move);
  });

  // planner
  $('quick-btn').addEventListener('click', quickPlan);
  $('quick-input').addEventListener('keydown', e => { if (e.key === 'Enter') quickPlan(); });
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
    try { await navigator.clipboard.writeText(plan.text); toast('Plan copied'); } catch { toast('Copy failed — select the text manually'); }
  });

  // egg move lab
  $('em-load').addEventListener('click', () => scan($('em-species').value));
  $('em-species').addEventListener('keydown', e => { if (e.key === 'Enter') scan($('em-species').value); });
  $('em-moves').addEventListener('click', e => { const c = e.target.closest('.move-chip'); if (c) runDonorFinder(c.dataset.move); });
  $('em-results').addEventListener('click', e => { const b = e.target.closest('[data-scan]'); if (b) scan(b.dataset.scan); });
  $('cc-btn').addEventListener('click', compatCheck);

  // odds lab
  $('view-odds').addEventListener('input', e => { if (!e.target.closest('#odds-result')) computeOdds(); });
  $('view-odds').addEventListener('change', e => {
    if (e.target.dataset.f === 'box' && e.target.value) { useParent(e.target.closest('[data-parent]').dataset.parent, e.target.value); return; }
    if (!e.target.closest('#odds-result')) computeOdds();
  });

  // iv checker
  $('iv-load').addEventListener('click', () => loadIvBase($('iv-species').value));
  $('iv-table').addEventListener('input', calcIvs);
  $('iv-level').addEventListener('input', calcIvs);
  $('iv-nature').addEventListener('change', calcIvs);

  // box
  $('bx-save').addEventListener('click', saveParent);
  $('bx-export').addEventListener('click', exportBox);
  $('bx-import').addEventListener('change', e => { if (e.target.files[0]) importBox(e.target.files[0]); e.target.value = ''; });
  $('box-list').addEventListener('click', e => {
    const use = e.target.closest('[data-use]');
    if (use) { useParent(use.dataset.use, use.dataset.id); switchView('odds'); toast('Parent loaded into slot ' + use.dataset.use); return; }
    const del = e.target.closest('[data-del]');
    if (del && confirmRelease(del)) { box = box.filter(p => p.id !== del.dataset.del); saveBox(); renderBox(); }
  });

  // bible + council
  document.querySelectorAll('[data-protocol]').forEach(b => b.addEventListener('click', () => setProtocol(b.dataset.protocol)));
  document.querySelectorAll('.prof-tab').forEach(t => t.addEventListener('click', () => {
    currentProf = t.dataset.prof;
    document.querySelectorAll('.prof-tab').forEach(x => x.classList.toggle('active', x === t));
    renderProfQuote();
  }));
  $('prof-quote-btn').addEventListener('click', giveAdvice);
  renderTeam();
  $('team-bar').addEventListener('click', teamClick);

  // masuda
  try { const m = JSON.parse(localStorage.getItem('omni.masuda')); if (m) { $('masuda-check').checked = m.masuda; $('charm-check').checked = m.charm; $('egg-count').value = m.eggs; } } catch { /* ignore */ }
  ['masuda-check', 'charm-check'].forEach(id => $(id).addEventListener('change', calcMasuda));
  $('egg-count').addEventListener('input', () => { $('egg-slider').value = $('egg-count').value; calcMasuda(); });
  $('egg-slider').addEventListener('input', () => { $('egg-count').value = $('egg-slider').value; calcMasuda(); });
  $('egg-slider').value = $('egg-count').value;
  $('egg-plus').addEventListener('click', () => { $('egg-count').value = (parseInt($('egg-count').value, 10) || 0) + 1; $('egg-slider').value = $('egg-count').value; calcMasuda(); });
  calcMasuda();

  // clock
  const tick = () => { $('clock').textContent = new Date().toLocaleTimeString('en-US', { hour12: false }); };
  setInterval(tick, 1000); tick();

  // species autocomplete
  PokeAPI.speciesIndex().then(names => {
    speciesNames = names;
    $('species-list').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
    addLog('POKEAPI HANDSHAKE: ' + names.length + ' SPECIES INDEXED');
  }).catch(e => addLog('POKEAPI OFFLINE: ' + e.message.toUpperCase()));
  addLog('BIBLE LOADED: ' + BIBLE.length + ' DOCTRINES');
  addLog('AWAITING SPECIMEN INPUT...');
}

// Two-click release (avoids a blocking confirm() dialog)
function confirmRelease(btn) {
  if (btn.dataset.armed) return true;
  btn.dataset.armed = '1'; btn.textContent = 'CONFIRM?';
  setTimeout(() => { delete btn.dataset.armed; btn.textContent = 'RELEASE'; }, 2500);
  return false;
}

init();
})();
