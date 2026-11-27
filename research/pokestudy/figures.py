"""Make the figures used in REPORT.md.

    python -m pokestudy.figures
"""
import json

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

from . import config as C  # noqa: E402

BLUE, ORANGE, AQUA = "#257de0", "#f47230", "#00b894"
INK, INK2, GRID = "#191919", "#666666", "#e6e6e6"

plt.rcParams.update({
    "font.size": 10, "axes.edgecolor": GRID, "axes.labelcolor": INK2, "xtick.color": INK2,
    "ytick.color": INK2, "axes.spines.top": False, "axes.spines.right": False,
    "axes.grid": True, "grid.color": GRID, "grid.linewidth": 0.8, "axes.axisbelow": True,
    "figure.dpi": 150, "savefig.bbox": "tight",
})


def save(fig, name):
    C.FIGURES.mkdir(parents=True, exist_ok=True)
    fig.savefig(C.FIGURES / name)
    plt.close(fig)
    print("wrote", name)


def fig_leakage():
    runs = pd.read_csv(C.RESULTS / "type_prediction_runs.csv")
    runs = runs[runs.model == "forest"]
    order = ["stats", "stats+body", "shape", "color", "sprite (color+shape)", "all"]
    g = runs.groupby(["features", "split"])["macro_f1"].agg(["mean", "std"]).unstack("split").loc[order]
    majority = pd.read_csv(C.RESULTS / "type_prediction_runs.csv").query("model == 'majority'")["macro_f1"].mean()

    fig, ax = plt.subplots(figsize=(7.5, 3.6))
    x = np.arange(len(order))
    w = 0.38
    for off, split, col, label in [(-w / 2, "random", BLUE, "random 5-fold"),
                                   (w / 2, "family", ORANGE, "grouped by evolution family")]:
        m, s = g[("mean", split)], g[("std", split)]
        bars = ax.bar(x + off, m, w - 0.03, color=col, label=label, yerr=s,
                      error_kw={"ecolor": INK2, "elinewidth": 1, "capsize": 2})
        for b, v in zip(bars, m):
            ax.text(b.get_x() + b.get_width() / 2, v + 0.012, f"{v:.2f}", ha="center", fontsize=8, color=INK)
    ax.axhline(majority, color=INK2, lw=1, ls="--", label="majority-class baseline")
    ax.set_xticks(x, order, rotation=0, fontsize=8.5)
    ax.set_ylabel("macro-F1 (primary type)")
    ax.set_ylim(0, 0.36)
    ax.grid(axis="x", visible=False)
    ax.legend(frameon=False, fontsize=8.5, loc="upper left")
    ax.set_title("Random forest, 5-fold CV x 3 seeds (error bars = 1 sd)", fontsize=10, color=INK, loc="left")
    save(fig, "leakage_by_feature_set.png")


def fig_per_type():
    pt = pd.read_csv(C.RESULTS / "per_type_f1_family.csv", index_col=0)
    pt = pt[["stats+body / forest", "sprite (color+shape) / forest"]]
    pt.columns = ["stats + body", "sprite"]
    pt = pt.sort_values("stats + body")
    fig, ax = plt.subplots(figsize=(6.5, 5.2))
    y = np.arange(len(pt))
    h = 0.4
    ax.barh(y + h / 2, pt["stats + body"], h - 0.04, color=BLUE, label="stats + body")
    ax.barh(y - h / 2, pt["sprite"], h - 0.04, color=AQUA, label="sprite (color + shape)")
    for yi, (a, b) in zip(y, pt.values):
        ax.text(a + 0.008, yi + h / 2, f"{a:.2f}", va="center", fontsize=7, color=INK2)
        ax.text(b + 0.008, yi - h / 2, f"{b:.2f}", va="center", fontsize=7, color=INK2)
    ax.set_yticks(y, pt.index)
    ax.set_xlabel("F1 on held-out evolution families")
    ax.grid(axis="y", visible=False)
    ax.legend(frameon=False, fontsize=8.5, loc="lower right")
    save(fig, "per_type_f1.png")


def fig_stat_signature():
    df = pd.read_csv(C.PROCESSED)
    shares = df[C.STATS].div(df["bst"], axis=0)
    z = (shares - shares.mean()) / shares.std()
    sig = z.groupby(df["type1"]).mean().loc[C.TYPES]
    lim = np.abs(sig.values).max()
    fig, ax = plt.subplots(figsize=(5.2, 6.2))
    im = ax.imshow(sig.values, cmap="RdBu_r", vmin=-lim, vmax=lim, aspect="auto")
    ax.set_xticks(range(6), ["HP", "Atk", "Def", "SpA", "SpD", "Spe"])
    ax.set_yticks(range(len(sig)), [f"{t} ({(df.type1 == t).sum()})" for t in sig.index])
    for i in range(sig.shape[0]):
        for j in range(6):
            v = sig.values[i, j]
            ax.text(j, i, f"{v:+.1f}", ha="center", va="center", fontsize=7,
                    color="white" if abs(v) > lim * 0.55 else INK)
    ax.grid(False)
    cb = fig.colorbar(im, ax=ax, shrink=0.6)
    cb.set_label("mean z-score of stat share", color=INK2)
    ax.set_title("Stat 'signature' by primary type", fontsize=10, color=INK, loc="left")
    save(fig, "stat_signature_by_type.png")


def fig_power_creep():
    pc = json.loads((C.RESULTS / "power_creep.json").read_text())
    fig, ax = plt.subplots(figsize=(7, 3.6))
    for name, col, label in [("fully evolved, non-legendary", BLUE, "fully evolved, non-legendary"),
                             ("fully evolved, excl. UB + paradox", ORANGE, "... excluding Ultra Beasts & Paradox")]:
        d = pd.DataFrame(pc[name]["bst"]["by_gen"])
        off = -0.08 if col == BLUE else 0.08
        ax.errorbar(d.generation + off, d["median"], yerr=[d["median"] - d.ci_lo, d.ci_hi - d["median"]],
                    color=col, marker="o", ms=5, lw=2, capsize=3, label=label)
        t = pc[name]["bst"]["tests"]
        print(f"{name}: rho={t['spearman_rho']:.3f}")
    ax.set_xticks(range(1, 10), [f"Gen {i}" for i in range(1, 10)])
    ax.set_ylabel("median BST (95% bootstrap CI)")
    ax.legend(frameon=False, fontsize=8.5, loc="upper left")
    ax.grid(axis="x", visible=False)
    save(fig, "power_creep.png")


def fig_confusion():
    cm = pd.read_csv(C.RESULTS / "confusion_all_forest_family.csv", index_col=0)
    fig, ax = plt.subplots(figsize=(6.4, 5.6))
    im = ax.imshow(cm.values, cmap="Blues", vmin=0, vmax=1)
    ax.set_xticks(range(len(cm)), cm.columns, rotation=60, ha="right", fontsize=8)
    ax.set_yticks(range(len(cm)), cm.index, fontsize=8)
    ax.set_xlabel("predicted")
    ax.set_ylabel("true primary type")
    ax.grid(False)
    fig.colorbar(im, ax=ax, shrink=0.7).set_label("row-normalised", color=INK2)
    save(fig, "confusion_all_features.png")


def main():
    fig_leakage()
    fig_per_type()
    fig_stat_signature()
    fig_power_creep()
    fig_confusion()


if __name__ == "__main__":
    main()
