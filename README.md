# Omni-Monolith — Lime's Breeding Station

A Pokémon breeding suite that runs entirely in the browser. No build step, no server: open `index.html` or serve the folder with GitHub Pages. Pokémon data comes live from [PokéAPI](https://pokeapi.co).

## What it does

| Module | What you get |
| --- | --- |
| **Team bar** | 6 saved breeding projects (species + plan settings), kept in your browser. |
| **Genetic Sequencer** | Scan any Pokémon: egg groups, gender ratio, hatch form, egg cycles, base stats, 0-IV analysis, abilities with HA odds, egg moves for the selected game. |
| **Planner** | Type a goal ("Jolly 5IV Garchomp shiny with Outrage") or fill the form, and get a step-by-step plan: partners, egg move donors, held items, IV climb, final odds, and post-hatch fixes for your game. |
| **Egg Move Lab** | For any egg move, lists every compatible donor in the selected game and how it learns the move (level-up / TM / tutor, or chain). Includes Scarlet/Violet Mirror Herb mode and a two-species compatibility check. |
| **Odds Lab** | Exact per-egg probability for your real parents: IVs, nature, ability, gender, shiny, eggs needed for 50% / 90%. |
| **IV Checker** | IV ranges from a stat screen (level, nature, EVs). |
| **Parent Box** | Save your breeding stock, send parents to the Odds Lab, export or import as JSON. |
| **Bible + Elder Council** | Protocols, 11 doctrines, and Professors Oak, Elm, Birch and Rowan with advice about the Pokémon you scanned. |
| **Shiny tab + station log** | Masuda tracker with odds per egg and so far, plus a timestamped station log. |

Games covered: X/Y, ORAS, Sun/Moon, Ultra Sun/Moon, Sword/Shield, Brilliant Diamond/Shining Pearl, Scarlet/Violet (Gen 6+ breeding rules).

## Mechanics used

- Destiny Knot on either parent: 5 of the 6 stats are inherited (3 without), each from a random parent; the rest are random 0–31.
- Power items force their stat from the holder; if both hold one, one is picked at random.
- Everstone: holder's nature 100%; both holding → 50/50; none → 1/25.
- Ability comes from the female, or from the non-Ditto parent with Ditto. Hidden Ability passes 60%.
- Shiny: 1/4096 base; Masuda ≈ 1/683; Masuda + Shiny Charm ≈ 1/512.
- Stat formula: `floor((floor((2×Base + IV + floor(EV/4)) × Lv/100) + 5) × Nature)`; HP: `floor((2×Base + IV + floor(EV/4)) × Lv/100) + Lv + 10`.

## Files

```
index.html        page layout
css/style.css     cyber-lab theme
js/mechanics.js   breeding math (pure functions, unit tested)
js/api.js         cached PokéAPI client
js/council.js     Elder Council quotes
js/bible.js       doctrines and protocols
js/app.js         UI
tests/            node --test suite for the math
```

Run the tests with `npm test` (Node 18+).
