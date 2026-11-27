"""RQ3: is there power creep across generations?

    python -m pokestudy.power_creep

Comparing raw BST across gens is misleading because the share of
legendaries and unevolved mons differs a lot by generation. So the main
comparison is on fully-evolved, non-legendary, non-mythical species only.

Also looks at stat *specialisation*: are newer designs more min-maxed?
Measured as the coefficient of variation of the six base stats.
"""
import json

import numpy as np
import pandas as pd
from scipy import stats as ss

from . import config as C

N_BOOT = 5000

# PokeAPI doesn't flag Ultra Beasts or Paradox mons as legendary, but they're
# clearly designed on the legendary budget (570-590 BST). Used for a robustness check.
ULTRA_BEASTS = [793, 794, 795, 796, 797, 798, 799, 803, 804, 805, 806]
PARADOX = list(range(984, 996)) + [1005, 1006, 1009, 1010, 1020, 1021, 1022, 1023]


def boot_median_ci(x, rng, n=N_BOOT):
    x = np.asarray(x)
    meds = np.median(rng.choice(x, size=(n, len(x)), replace=True), axis=1)
    return np.percentile(meds, [2.5, 97.5])


def by_generation(df, col, rng):
    out = []
    for g, sub in df.groupby("generation"):
        lo, hi = boot_median_ci(sub[col], rng)
        out.append({"generation": int(g), "n": len(sub), "median": float(sub[col].median()),
                    "mean": float(sub[col].mean()), "ci_lo": float(lo), "ci_hi": float(hi)})
    return out


def trend_tests(df, col):
    rho, p_rho = ss.spearmanr(df["generation"], df[col])
    kw = ss.kruskal(*[g[col].to_numpy() for _, g in df.groupby("generation")])
    slope = ss.linregress(df["generation"], df[col])
    return {"spearman_rho": float(rho), "spearman_p": float(p_rho),
            "kruskal_H": float(kw.statistic), "kruskal_p": float(kw.pvalue),
            "ols_slope_per_gen": float(slope.slope), "ols_slope_se": float(slope.stderr)}


def run():
    rng = np.random.default_rng(C.SEED)
    df = pd.read_csv(C.PROCESSED)
    df["stat_cv"] = df[C.STATS].std(axis=1, ddof=0) / df[C.STATS].mean(axis=1)

    regular = df[df.is_final & (df.is_legendary == 0) & (df.is_mythical == 0)]
    cohorts = {
        "all species": df,
        "fully evolved, non-legendary": regular,
        "fully evolved, excl. UB + paradox": regular[~regular.id.isin(ULTRA_BEASTS + PARADOX)],
        "fully evolved, excl. UB + paradox, gen 1-8": regular[~regular.id.isin(ULTRA_BEASTS + PARADOX)
                                                             & (regular.generation <= 8)],
        "legendary + mythical": df[(df.is_legendary == 1) | (df.is_mythical == 1)],
    }

    out = {}
    for name, sub in cohorts.items():
        out[name] = {
            "n": len(sub),
            "bst": {"by_gen": by_generation(sub, "bst", rng), "tests": trend_tests(sub, "bst")},
            "stat_cv": {"by_gen": by_generation(sub, "stat_cv", rng), "tests": trend_tests(sub, "stat_cv")},
        }
        t = out[name]["bst"]["tests"]
        print(f"{name:44s} n={len(sub):4d}  BST rho={t['spearman_rho']:+.3f} (p={t['spearman_p']:.3g})  "
              f"slope={t['ols_slope_per_gen']:+.2f}/gen")

    # share of each gen that's legendary/mythical or unevolved - explains raw-BST noise
    comp = df.assign(special=(df.is_legendary | df.is_mythical).astype(bool)).groupby("generation").agg(
        n=("id", "size"), special_share=("special", "mean"), final_share=("is_final", "mean"))
    out["composition"] = comp.round(3).reset_index().to_dict(orient="records")

    C.RESULTS.mkdir(parents=True, exist_ok=True)
    (C.RESULTS / "power_creep.json").write_text(json.dumps(out, indent=2))
    print(comp.round(3))


if __name__ == "__main__":
    run()
