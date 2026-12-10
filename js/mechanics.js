/* ============================================================
 * OMNI-MONOLITH — BREEDING MECHANICS ENGINE
 * Pure functions only (no DOM, no network) so they can be unit tested
 * with `node --test tests/`. Mechanics modelled: Gen 6+ (X/Y onward,
 * including ORAS, SM/USUM, SwSh, BDSP and Scarlet/Violet).
 * ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Mechanics = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const STAT_LABELS = { hp: 'HP', atk: 'ATK', def: 'DEF', spa: 'SP.A', spd: 'SP.D', spe: 'SPE' };
  const API_STAT = { hp: 'hp', attack: 'atk', defense: 'def', 'special-attack': 'spa', 'special-defense': 'spd', speed: 'spe' };

  // Power items force one specific stat from the holder.
  const POWER_ITEMS = {
    'power-weight': 'hp', 'power-bracer': 'atk', 'power-belt': 'def',
    'power-lens': 'spa', 'power-band': 'spd', 'power-anklet': 'spe'
  };

  // 25 natures: [name, boosted stat, lowered stat] (neutral natures have null).
  const NATURES = [
    ['hardy', null, null], ['lonely', 'atk', 'def'], ['brave', 'atk', 'spe'], ['adamant', 'atk', 'spa'], ['naughty', 'atk', 'spd'],
    ['bold', 'def', 'atk'], ['docile', null, null], ['relaxed', 'def', 'spe'], ['impish', 'def', 'spa'], ['lax', 'def', 'spd'],
    ['timid', 'spe', 'atk'], ['hasty', 'spe', 'def'], ['serious', null, null], ['jolly', 'spe', 'spa'], ['naive', 'spe', 'spd'],
    ['modest', 'spa', 'atk'], ['mild', 'spa', 'def'], ['quiet', 'spa', 'spe'], ['bashful', null, null], ['rash', 'spa', 'spd'],
    ['calm', 'spd', 'atk'], ['gentle', 'spd', 'def'], ['sassy', 'spd', 'spe'], ['careful', 'spd', 'spa'], ['quirky', null, null]
  ];
  const NATURE_MAP = Object.fromEntries(NATURES.map(([n, up, down]) => [n, { up, down }]));

  function natureMultiplier(nature, stat) {
    const n = NATURE_MAP[nature];
    if (!n || stat === 'hp') return 1;
    if (n.up === stat) return 1.1;
    if (n.down === stat) return 0.9;
    return 1;
  }

  // ---------- helpers ----------
  function combinations(arr, k) {
    const out = [];
    (function rec(start, combo) {
      if (combo.length === k) { out.push(combo.slice()); return; }
      for (let i = start; i < arr.length; i++) { combo.push(arr[i]); rec(i + 1, combo); combo.pop(); }
    })(0, []);
    return out;
  }

  // Does a parent's IV in `stat` satisfy the target? target null = "don't care".
  function parentMatches(parent, stat, target) {
    if (target === null || target === undefined) return 1;
    const v = parent && parent.ivs ? parent.ivs[stat] : null;
    return (v === null || v === undefined || v === '') ? 0 : (Number(v) === Number(target) ? 1 : 0);
  }

  function randomMatches(target) {
    return (target === null || target === undefined) ? 1 : 1 / 32;
  }

  /**
   * Probability that an egg's IVs match `target`.
   * @param {Object} target  {hp:31|0|n|null, ...} (null = any value is fine)
   * @param {Object} A,B     {ivs:{hp:..}, item:'destiny-knot'|'everstone'|'power-*'|'none'}
   * Gen 6+: Destiny Knot on either parent → 5 inherited stats, else 3.
   * Power item → that stat is inherited from the holder first (if both hold
   * power items, one of them is picked 50/50). Remaining inherited stats are
   * picked at random without repeats; each comes from a random parent.
   */
  function ivProbability(target, A, B) {
    const n = (A.item === 'destiny-knot' || B.item === 'destiny-knot') ? 5 : 3;
    const forcedOptions = [];
    if (POWER_ITEMS[A.item]) forcedOptions.push({ stat: POWER_ITEMS[A.item], from: A });
    if (POWER_ITEMS[B.item]) forcedOptions.push({ stat: POWER_ITEMS[B.item], from: B });

    const probForSubset = (inherited, forced) => {
      let p = 1;
      for (const s of STAT_KEYS) {
        const t = target[s];
        if (forced && s === forced.stat) p *= parentMatches(forced.from, s, t);
        else if (inherited.includes(s)) p *= 0.5 * parentMatches(A, s, t) + 0.5 * parentMatches(B, s, t);
        else p *= randomMatches(t);
        if (p === 0) return 0;
      }
      return p;
    };

    if (!forcedOptions.length) {
      const subsets = combinations(STAT_KEYS, n);
      return subsets.reduce((sum, sub) => sum + probForSubset(sub, null), 0) / subsets.length;
    }
    let total = 0;
    for (const forced of forcedOptions) {
      const rest = STAT_KEYS.filter(s => s !== forced.stat);
      const subsets = combinations(rest, n - 1);
      const p = subsets.reduce((sum, sub) => sum + probForSubset(sub, forced), 0) / subsets.length;
      total += p / forcedOptions.length;
    }
    return total;
  }

  /** Everstone: holder passes its nature 100%. Both holding → 50/50. Otherwise 1/25. */
  function natureProbability(targetNature, A, B) {
    if (!targetNature) return 1;
    const holders = [A, B].filter(p => p.item === 'everstone');
    if (!holders.length) return 1 / 25;
    return holders.reduce((s, p) => s + (p.nature === targetNature ? 1 : 0), 0) / holders.length;
  }

  /**
   * Which parent passes its ability (Gen 6+): the female, or — when breeding
   * with Ditto — the non-Ditto parent (male or genderless).
   */
  function abilityParent(A, B) {
    const isDitto = p => p.role === 'ditto';
    if (isDitto(A) && !isDitto(B)) return B;
    if (isDitto(B) && !isDitto(A)) return A;
    if (A.role === 'female') return A;
    if (B.role === 'female') return B;
    return null;
  }

  /** Hidden Ability: 60% if the ability-passing parent has its HA. */
  function abilityProbability(targetAbility, A, B) {
    if (!targetAbility || targetAbility === 'any') return 1;
    const passer = abilityParent(A, B);
    const hasHA = !!(passer && passer.hasHA);
    if (targetAbility === 'hidden') return hasHA ? 0.6 : 0;
    if (targetAbility === 'regular') return hasHA ? 0.4 : 1;
    return 1;
  }

  /** genderRate = PokeAPI female chance in eighths (-1 genderless). */
  function genderProbability(targetGender, genderRate) {
    if (!targetGender || targetGender === 'any') return 1;
    if (genderRate === -1 || genderRate === null || genderRate === undefined) return targetGender === 'genderless' ? 1 : 0;
    const female = genderRate / 8;
    return targetGender === 'female' ? female : 1 - female;
  }

  /**
   * Shiny odds per egg. Gen 6+ base 1/4096 (Gen 5: 1/8192).
   * Masuda adds 5 extra rolls, Shiny Charm adds 2.
   */
  function shinyProbability({ masuda = false, charm = false, base = 4096 } = {}) {
    const rolls = 1 + (masuda ? 5 : 0) + (charm ? 2 : 0);
    return 1 - Math.pow(1 - 1 / base, rolls);
  }

  /** Eggs needed to reach `confidence` chance of at least one success. */
  function eggsForConfidence(p, confidence) {
    if (p <= 0) return Infinity;
    if (p >= 1) return 1;
    return Math.ceil(Math.log(1 - confidence) / Math.log(1 - p));
  }

  function cumulative(p, eggs) {
    if (eggs <= 0 || p <= 0) return 0;
    return 1 - Math.pow(1 - p, eggs);
  }

  /** Full per-egg breakdown. */
  function eggOdds({ target, A, B, genderRate = 4, shiny = null }) {
    const parts = {
      ivs: ivProbability(target.ivs || {}, A, B),
      nature: natureProbability(target.nature, A, B),
      ability: abilityProbability(target.ability, A, B),
      gender: genderProbability(target.gender, genderRate),
      shiny: shiny && shiny.want ? shinyProbability(shiny) : 1
    };
    const total = Object.values(parts).reduce((a, b) => a * b, 1);
    return {
      parts, total,
      expected: total > 0 ? 1 / total : Infinity,
      eggs50: eggsForConfidence(total, 0.5),
      eggs90: eggsForConfidence(total, 0.9)
    };
  }

  /** Can these two parents produce an egg at all? Returns {ok, reason}. */
  function pairCheck(A, B) {
    const roles = [A.role, B.role];
    if (roles[0] === 'ditto' && roles[1] === 'ditto') return { ok: false, reason: 'Two Ditto cannot breed together.' };
    if (roles.includes('ditto')) return { ok: true, reason: 'Ditto pairs with any breedable Pokémon.' };
    if (roles.includes('genderless')) return { ok: false, reason: 'Genderless Pokémon can only breed with Ditto.' };
    if (roles[0] === roles[1]) return { ok: false, reason: 'Need one male and one female (or use Ditto).' };
    return { ok: true, reason: 'Male + female pair.' };
  }

  /**
   * Species-level compatibility. Each argument: {name, eggGroups:[...], genderRate}.
   */
  function speciesCompatible(x, y) {
    const undiscovered = s => s.eggGroups.includes('no-eggs') || s.eggGroups.includes('undiscovered');
    const isDitto = s => s.eggGroups.includes('ditto');
    if (undiscovered(x) || undiscovered(y)) return { ok: false, reason: 'One of them is in the Undiscovered egg group and cannot breed.' };
    if (isDitto(x) && isDitto(y)) return { ok: false, reason: 'Two Ditto cannot breed together.' };
    if (isDitto(x) || isDitto(y)) return { ok: true, reason: 'Ditto breeds with anything that can breed.' };
    if (x.genderRate === -1 || y.genderRate === -1) return { ok: false, reason: 'Genderless Pokémon can only breed with Ditto.' };
    if (x.genderRate === 8 && y.genderRate === 8) return { ok: false, reason: 'Both are female-only.' };
    if (x.genderRate === 0 && y.genderRate === 0) return { ok: false, reason: 'Both are male-only.' };
    const shared = x.eggGroups.filter(g => y.eggGroups.includes(g));
    if (!shared.length) return { ok: false, reason: 'They share no egg group.' };
    return { ok: true, reason: 'Shared egg group: ' + shared.join(', ') + '.', shared };
  }

  // ---------- stat / IV calculator ----------
  function calcStat(stat, base, iv, ev, level, natureMult) {
    const core = Math.floor((2 * base + iv + Math.floor(ev / 4)) * level / 100);
    if (stat === 'hp') return base === 1 ? 1 : core + level + 10; // Shedinja
    return Math.floor((core + 5) * natureMult);
  }

  /** All IVs (0-31) that produce `value`. Empty array = inputs inconsistent. */
  function ivRange(stat, base, value, ev, level, natureMult) {
    const out = [];
    for (let iv = 0; iv <= 31; iv++) if (calcStat(stat, base, iv, ev, level, natureMult) === Number(value)) out.push(iv);
    return out;
  }

  return {
    STAT_KEYS, STAT_LABELS, API_STAT, POWER_ITEMS, NATURES, NATURE_MAP,
    natureMultiplier, combinations, ivProbability, natureProbability, abilityParent,
    abilityProbability, genderProbability, shinyProbability, eggsForConfidence, cumulative,
    eggOdds, pairCheck, speciesCompatible, calcStat, ivRange
  };
});
