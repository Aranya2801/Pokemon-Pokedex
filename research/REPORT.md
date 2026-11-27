# What does a Pokémon's type actually depend on?

*Aranya Ghosh*

This started as a Pikachu-vs-Raichu CNN (still in `archive/`). It trained on 50 images, sat at 50%
validation accuracy and didn't tell me much. This version asks bigger questions using the whole
National Dex:

1. **RQ1.** How well can a Pokémon's primary type be predicted from its base stats alone?
2. **RQ2.** How well can it be predicted from its sprite, and is that signal colour or shape?
3. **RQ3.** Is there "power creep" across generations once you control for what each generation contains?

Along the way the main methodological finding was that **the usual random train/test split noticeably
overstates performance** on this data, because evolution families share both stats and colour palettes.

Everything here is produced by `make all` in this folder. All numbers below are copied from
`results/`, and nothing is hand-tuned on the test folds.

---

## Data

- **Source:** PokeAPI's CSV dump and sprite repo, both pinned to a commit (`pokestudy/config.py`) so the
  dataset doesn't change underneath the results.
- **Unit:** one row per species, using the default form only. That gives 1025 species (Gen I–IX) in
  540 evolution families. Mega Evolutions, regional forms and Gigantamax are excluded.
- **Label:** primary type (slot 1), 18 classes. These are imbalanced: Water has 134 species, while Flying
  has only 9 as a *primary* type, because most birds are Normal/Flying.
- **Sprites:** the 96×96 front sprite for each species. Gen VIII–IX sprites are in a different art style
  from the older pixel sprites, which is one of the limitations below.

## Features

| set | what's in it | dims |
|---|---|---|
| stats | each base stat as a share of BST, plus BST | 7 |
| body | log height, log weight, log(weight / height³) | 3 |
| color | 18-bin hue histogram (weighted by saturation), 4-bin sat and value histograms, mean RGB, over opaque pixels only | 29 |
| shape | HOG on the cropped, square-padded alpha silhouette (48×48), plus a few mask stats | 133 |

I used stat **shares** rather than raw stats on purpose. Raw stats are dominated by how strong a Pokémon
is (its evolution stage), while shares describe its *spread*, which is what I expected to relate to type.

Hue is weighted by saturation so that black, white and grey pixels (outlines, eyes) don't all vote for
"red", which is where hue 0 sits.

## Evaluation

- **Models:** majority class, multinomial logistic regression (standardised, `C=0.5`, balanced class
  weights) and a random forest (400 trees, balanced subsample).
  I tried `HistGradientBoosting` first, but it fits one tree per class per round. With 18 classes that was
  too slow to run the full grid on a laptop CPU, so I didn't report it.
- **Metrics:** macro-F1 is the main metric, because the classes are imbalanced and accuracy rewards
  always guessing Water. I also report accuracy, top-3 accuracy, and an "either type" score, which counts
  a prediction as correct if it matches the primary *or* secondary type. Slot order is often arbitrary
  (Normal/Flying birds, for example).
- **Two cross-validation schemes**, each stratified 5-fold and repeated with 3 seeds:
  - `random`: a standard `StratifiedKFold`.
  - `family`: a `StratifiedGroupKFold` grouped by `evolution_chain_id`, so an evolution line is never
    split between train and test. There's a test checking this.
- **95% CIs** for macro-F1 come from 1000 bootstrap resamples of *whole families* on seed 0's
  out-of-fold predictions (`results/macro_f1_family_bootstrap_ci.json`).

The family split is the honest one for the question *"given a new Pokémon design, can you guess its
type?"*. A random split lets the model see Charmander and Charizard and then asks it about Charmeleon.

## Results

### RQ1 + RQ2: type prediction

Random forest, mean over 3 seeds (± sd). The 95% CI is family-bootstrapped.

| features | split | macro-F1 | 95% CI | accuracy | top-3 | either type |
|---|---|---|---|---|---|---|
| majority class | — | 0.013 | — | 0.131 | 0.248 | 0.150 |
| stats | random | 0.252 ± 0.005 | 0.217–0.277 | 0.287 | 0.556 | 0.329 |
| stats | **family** | **0.151 ± 0.009** | 0.124–0.170 | 0.187 | 0.437 | 0.237 |
| stats + body | random | 0.254 ± 0.006 | 0.214–0.275 | 0.293 | 0.544 | 0.342 |
| stats + body | **family** | **0.163 ± 0.010** | 0.137–0.188 | 0.205 | 0.460 | 0.260 |
| shape | family | 0.076 ± 0.009 | 0.066–0.100 | 0.149 | 0.335 | 0.177 |
| color | random | 0.284 ± 0.014 | 0.243–0.316 | 0.362 | 0.578 | 0.412 |
| color | **family** | **0.193 ± 0.005** | 0.160–0.209 | 0.290 | 0.468 | 0.345 |
| sprite (color + shape) | family | 0.186 ± 0.012 | 0.153–0.199 | 0.308 | 0.501 | 0.351 |
| all | random | 0.299 ± 0.015 | 0.246–0.313 | 0.391 | 0.653 | 0.444 |
| all | **family** | **0.232 ± 0.009** | 0.191–0.247 | 0.343 | 0.593 | 0.399 |

The logistic regression numbers are in `results/type_prediction_summary.csv`. They follow the same
pattern but are lower everywhere (for example, all features on the family split: 0.194).

![macro-F1 by feature set](results/figures/leakage_by_feature_set.png)

**Findings**

1. **There is real signal, but it's weak.** The best model (all features) gets the primary type right 34%
   of the time on unseen families, against 13% for always guessing Water and 5.6% for uniform guessing.
   Its top 3 contains the right type 59% of the time.
2. **Colour beats stats, and shape is almost useless.** Colour alone (0.193) beats stats + body (0.163).
   Silhouette HOG is barely above the baseline. Adding shape to colour slightly *hurt* the forest
   (0.186 vs 0.193); my guess is that 133 noisy shape columns dilute the `sqrt` feature sampling.
3. **Family leakage is large, and largest for stats.** Going from the random to the family split, macro-F1
   drops by 40% for stats (0.252 → 0.151), 32% for colour, and 22% for all features combined. The
   stats CIs don't overlap. Evolutions keep almost the same stat *spread*, so a random split partly
   measures how well the model memorises families. **Any Pokémon ML result that uses a random split
   should be read with this in mind.**
4. **Stats and sprites are good at different types** (F1 on held-out families):

   ![per-type F1](results/figures/per_type_f1.png)

   Stats work for types with a distinctive spread: Fighting (0.40), Normal (0.33), Bug (0.32) and
   Electric (0.31). Sprites handle Grass (0.54), Fire (0.48) and Water (0.43), plus Dark (0.30). Flying
   gets 0 everywhere, since there are only 9 examples as a primary type. Dragon and Ground are hard for
   both, and sprites get nothing at all for Fighting, Ghost or Steel.

The stat signatures behind this are easy to see directly:

![stat signature](results/figures/stat_signature_by_type.png)

Steel (+1.3 sd Defense share) and Rock (+1.0) are tanks, Fighting trades Sp. Atk for Attack, Psychic and
Ghost do the reverse, Electric is fast, and Fairy leans on Sp. Def. Normal is HP-heavy, which is
the Chansey/Snorlax effect.

### RQ3: power creep

Raw BST by generation mostly reflects composition. Gen VII is 18% legendary or mythical while Gen I is
3%, and the share of fully evolved species ranges from 44% (Gen I) to 67% (Gen IX). So the main
comparison uses **fully evolved, non-legendary, non-mythical** species only.

| cohort | n | Spearman ρ (gen vs BST) | p | OLS slope (BST/gen) |
|---|---|---|---|---|
| all species | 1025 | 0.157 | 4e-7 | +6.2 ± 1.3 |
| fully evolved, non-legendary | 479 | 0.248 | 4e-8 | +5.2 ± 0.9 |
| … excluding Ultra Beasts + Paradox | 449 | 0.140 | 0.003 | +2.8 ± 0.9 |
| … same, Gen I–VIII only | 401 | 0.121 | 0.016 | +2.8 ± 1.1 |
| legendary + mythical | 94 | −0.343 | 7e-4 | −8.1 ± 3.2 |

![power creep](results/figures/power_creep.png)

**Findings**

1. **Yes, there is power creep, but it's modest.** Ordinary fully evolved Pokémon gain about 5 BST per
   generation.
2. **About half of it comes from a labelling quirk.** PokeAPI doesn't flag Ultra Beasts (Gen VII) or Paradox
   Pokémon (Gen IX) as legendary, even though they all sit at 570–590 BST. Excluding them cuts the slope to
   about +2.8/gen. It's still significant, and it doesn't depend on Gen IX either (the Gen I–VIII row).
3. **Legendaries seem to get weaker, but that's composition again.** Newer generations added legendary
   *pre-evolutions* and small mythicals: Cosmog (200), Cosmoem (400), Meltan (300), Kubfu (385). I
   wouldn't read anything into this row.
4. **Designs haven't become more specialised.** The coefficient of variation of the six stats has no
   monotone trend for the main cohort (ρ = 0.05, p = 0.27), though gens do differ (Kruskal–Wallis
   p = 0.007).

## Limitations

- **Sprite style isn't constant.** Older generations use pixel sprites and Gen VIII–IX don't, so the
  sprite model may be partly learning "which generation is this". I didn't control for that.
- **Primary type is a noisy label.** The "either type" column shows how much of the error is just slot
  order.
- **Hand-crafted features only.** A pretrained CNN embedding would almost certainly do better on sprites.
  I couldn't download pretrained weights in the environment I used, and I wanted the whole pipeline to run on
  CPU in a few minutes. This is the obvious next step.
- **Default forms only.** Regional forms (e.g. Alolan Raichu is Electric/Psychic) would make an interesting
  test set, since they keep the species but change type.
- **Power creep here means BST only.** It ignores abilities, movepools and the battle format, which matter
  more in practice.

## Reproducing

```bash
cd research
pip install -r requirements.txt
make all     # download, ~5 min of experiments, figures, export JSON for the web app
make test
```

Python 3.11+. The seeds are fixed. Random forests with `n_jobs=-1` should still be deterministic for a given
seed, but the numbers can move in the third decimal across sklearn versions.

## Files

```
pokestudy/
  config.py        pinned commits, paths, seed
  data.py          download + build data/pokemon.csv, fetch sprites, type chart
  features.py      stat / body / colour / shape features
  experiments.py   RQ1-2: CV grid, bootstrap CIs, per-type F1, confusion matrix
  power_creep.py   RQ3
  figures.py       everything in results/figures
  export.py        JSON for the web app (type chart, pokedex index, stat model, insights)
tests/             pytest, incl. "no family is split across folds"
results/           all outputs used in this report
archive/           the original Pikachu vs Raichu notebook
```
