# Pokémon Pokédex + a small data study

A Pokédex web app (React + Vite, data from [PokeAPI](https://pokeapi.co/)) and, in
[`research/`](research/), a reproducible study on what a Pokémon's type can actually be predicted from.

![CI](https://github.com/Aranya2801/Pokemon-Pokedex/actions/workflows/ci.yml/badge.svg)

## The research part

Full write-up: **[research/REPORT.md](research/REPORT.md)**. The short version:

- **Type from stats or sprite?** With all 1025 species and 18 primary types, a random forest on stat
  spread, body size and sprite colour/shape gets the primary type right **34%** of the time on evolution
  families it has never seen. The majority-class baseline is 13%. Sprite colour is the strongest single
  signal, silhouette shape is close to useless, and stats work well for a few types (Fighting, Bug, Normal,
  Electric) but not most.
- **Random splits are misleading here.** Charmander, Charmeleon and Charizard share a stat spread and a
  palette. Splitting by evolution family instead of randomly drops macro-F1 by 40% for stat models (0.25 → 0.15),
  with non-overlapping bootstrap CIs.
- **Power creep is real but small.** Fully evolved non-legendaries gain about +5 BST per generation, and
  about half of that comes from Ultra Beasts and Paradox Pokémon, which PokeAPI doesn't flag as legendary.

<p align="center">
  <img src="research/results/figures/leakage_by_feature_set.png" width="48%">
  <img src="research/results/figures/stat_signature_by_type.png" width="34%">
</p>

```bash
cd research
pip install -r requirements.txt
make all    # ~5 min on a laptop: data -> experiments -> figures -> JSON for the app
make test
```

The data is pinned to specific PokeAPI commits, so re-running gives the same table.

## The web app

| page | what it does |
|---|---|
| Pokédex | all 1025 species, fuzzy search, filter by type / generation, sort by BST |
| Detail | stats + radar, type matchups, evolution chain, abilities, moves, wild encounter locations, and a "what type do its stats suggest" panel that runs the study's model in the browser |
| Team builder | up to 6 per team, several teams saved locally, offensive STAB coverage and shared weaknesses |
| Battle | two Pokémon, level + nature, the Gen V+ damage formula, plus win odds from 1000 seeded simulations with a 95% CI |
| Type chart | 18×18, generated from PokeAPI's `type_efficacy.csv` |
| Moves | all 920 moves, filter by type / category, sort by power, accuracy or PP |
| Compare, Favorites | side-by-side stats, and saved favourites |
| Research | interactive version of the charts in the report |

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # vitest: type chart, stat & damage formulas, battle sim, model port
npm run build
```

### How the data gets into the app

The grid and moves pages don't call PokeAPI at all. They read small static files that
`research/pokestudy/export.py` writes from the same pinned dataset:

```
public/data/pokedex.json   57 KB   id, name, types, base stats, generation for all 1025
public/data/moves.json     46 KB   type, category, power, accuracy, PP for all 920 moves
src/data/typeChart.json            attacker -> defender multipliers
src/data/statModel.json            logistic-regression weights for the detail page panel
src/data/insights.json             numbers for the Research page
```

Only the detail page hits PokeAPI live (flavour text, evolution chain, moves, encounters).

## Project layout

```
src/
  pages/        one file per route
  components/   Navbar, PokemonCard, LoadingScreen
  context/      favourites + teams (localStorage)
  utils/        pokeapi.js, battle.js, dex.js, statModel.js (+ __tests__)
  data/         generated JSON (don't edit by hand)
public/data/    generated JSON
research/       Python package, tests, results, report
```

## Stack

React 18, React Router, React Query, Framer Motion, Recharts, Fuse.js, Vite, Vitest. Research side:
pandas, scikit-learn, scikit-image, SciPy, matplotlib.

## Credits

Data and sprites are from [PokeAPI](https://github.com/PokeAPI/pokeapi). Pokémon and all related names are
trademarks of Nintendo / Game Freak / The Pokémon Company. This is a non-commercial fan project.

MIT licensed.
