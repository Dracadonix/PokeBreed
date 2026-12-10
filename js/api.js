/* ============================================================
 * POKEAPI ENGINE — cached fetches against https://pokeapi.co
 * Every response is kept in memory for the session; small, stable
 * lists (species index, egg groups) are also kept in localStorage.
 * ============================================================ */
const PokeAPI = (() => {
  const BASE = 'https://pokeapi.co/api/v2/';
  const mem = new Map();
  const inflight = new Map();
  const LS_PREFIX = 'omni.api.';
  const LS_TTL = 1000 * 60 * 60 * 24 * 7; // a week

  function lsGet(key) {
    try {
      const raw = localStorage.getItem(LS_PREFIX + key);
      if (!raw) return null;
      const { t, v } = JSON.parse(raw);
      if (Date.now() - t > LS_TTL) return null;
      return v;
    } catch { return null; }
  }
  function lsSet(key, v) {
    try { localStorage.setItem(LS_PREFIX + key, JSON.stringify({ t: Date.now(), v })); } catch { /* quota: ignore */ }
  }

  async function get(path, { persist = false } = {}) {
    const url = path.startsWith('http') ? path : BASE + path;
    if (mem.has(url)) return mem.get(url);
    if (persist) {
      const cached = lsGet(url);
      if (cached) { mem.set(url, cached); return cached; }
    }
    if (inflight.has(url)) return inflight.get(url);
    const p = fetch(url).then(async res => {
      if (res.status === 404) throw new Error('Not found: ' + url.replace(BASE, ''));
      if (!res.ok) throw new Error('PokeAPI HTTP ' + res.status);
      const json = await res.json();
      mem.set(url, json);
      return json;
    }).finally(() => inflight.delete(url));
    inflight.set(url, p);
    return p;
  }

  const slug = s => String(s).trim().toLowerCase()
    .replace(/[♀]/g, '-f').replace(/[♂]/g, '-m')
    .replace(/['’.:]/g, '').replace(/é/g, 'e').replace(/\s+/g, '-');

  async function pokemon(name) { return get('pokemon/' + slug(name)); }
  async function species(nameOrUrl) {
    return get(String(nameOrUrl).startsWith('http') ? nameOrUrl : 'pokemon-species/' + slug(nameOrUrl));
  }
  async function move(name) { return get('move/' + slug(name)); }

  /** Egg group → array of species names (persisted). */
  async function eggGroup(name) {
    const key = 'egg-group/' + name;
    const cached = lsGet(BASE + key + '#names');
    if (cached) return cached;
    const data = await get(key);
    const names = data.pokemon_species.map(s => s.name);
    lsSet(BASE + key + '#names', names);
    return names;
  }

  /** Every species name, for autocomplete (persisted). */
  async function speciesIndex() {
    const key = BASE + 'pokemon-species?limit=2000#names';
    const cached = lsGet(key);
    if (cached) return cached;
    const data = await get('pokemon-species?limit=2000');
    const names = data.results.map(r => r.name);
    lsSet(key, names);
    return names;
  }

  /** Every Pokémon name including regional and alternate forms (persisted). */
  async function pokemonIndex() {
    const key = BASE + 'pokemon?limit=2000#names';
    const cached = lsGet(key);
    if (cached) return cached;
    const data = await get('pokemon?limit=2000');
    const names = data.results.map(r => r.name);
    lsSet(key, names);
    return names;
  }

  /** Walks the evolution chain to find the stage that hatches from eggs. */
  async function baseForm(speciesData) {
    if (!speciesData.evolution_chain) return speciesData.name;
    try {
      const chain = await get(speciesData.evolution_chain.url, { persist: true });
      return chain.chain.species.name;
    } catch { return speciesData.name; }
  }

  /** Run async tasks with a concurrency limit. */
  async function pool(items, limit, fn) {
    const out = new Array(items.length);
    let i = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        try { out[idx] = await fn(items[idx], idx); } catch (e) { out[idx] = { error: e.message }; }
      }
    });
    await Promise.all(workers);
    return out;
  }

  return { get, pokemon, species, move, eggGroup, speciesIndex, pokemonIndex, baseForm, pool, slug };
})();
