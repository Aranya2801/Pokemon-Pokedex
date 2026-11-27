"""RQ1/RQ2: how much of a Pokemon's type is recoverable from stats vs. sprite?

    python -m pokestudy.experiments

Everything is evaluated twice:
  random  - plain stratified 5-fold
  family  - stratified *group* 5-fold, grouped by evolution chain, so
            Charmander/Charmeleon/Charizard always land in the same fold.
The gap between the two is the leakage you get from evolution families.
"""
import json
import time
import warnings

import numpy as np
import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedGroupKFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from . import config as C
from .features import all_feature_sets

warnings.filterwarnings("ignore", category=UserWarning)

FEATURE_SETS = {
    "stats": ["stats"],
    "stats+body": ["stats", "body"],
    "color": ["color"],
    "shape": ["shape"],
    "sprite (color+shape)": ["color", "shape"],
    "all": ["stats", "body", "color", "shape"],
}

SEEDS = [0, 1, 2]
N_FOLDS = 5


def make_model(name, seed):
    if name == "majority":
        return DummyClassifier(strategy="most_frequent")
    if name == "logreg":
        return make_pipeline(StandardScaler(),
                             LogisticRegression(C=0.5, max_iter=3000, class_weight="balanced"))
    if name == "forest":
        # HistGradientBoosting fits one tree per class per round - way too slow for 18 classes on CPU
        return RandomForestClassifier(n_estimators=400, min_samples_leaf=2, max_features="sqrt",
                                      class_weight="balanced_subsample", n_jobs=-1, random_state=seed)
    raise ValueError(name)


def folds(split, y, groups, seed):
    if split == "random":
        return StratifiedKFold(N_FOLDS, shuffle=True, random_state=seed).split(y, y)
    return StratifiedGroupKFold(N_FOLDS, shuffle=True, random_state=seed).split(y, y, groups)


def oof_proba(model_name, X, y, groups, split, seed, classes):
    """Out-of-fold class probabilities, columns ordered like `classes`."""
    P = np.zeros((len(y), len(classes)))
    for tr, te in folds(split, y, groups, seed):
        m = make_model(model_name, seed).fit(X[tr], y[tr])
        cols = [list(classes).index(c) for c in m.classes_]
        P[np.ix_(te, cols)] = m.predict_proba(X[te])
    return P


def score(P, y, y2, classes):
    pred = classes[P.argmax(1)]
    top3 = np.argsort(-P, 1)[:, :3]
    yi = np.searchsorted(classes, y)
    return {
        "accuracy": accuracy_score(y, pred),
        "macro_f1": f1_score(y, pred, average="macro", labels=classes, zero_division=0),
        "top3": float(np.mean([yi[i] in top3[i] for i in range(len(y))])),
        # primary vs secondary slot is often arbitrary (normal/flying birds etc)
        "either_type": float(np.mean((pred == y) | (pred == y2))),
    }


def family_bootstrap_f1(P, y, groups, classes, n=1000, seed=C.SEED):
    """95% CI for macro-F1, resampling whole evolution families."""
    rng = np.random.default_rng(seed)
    pred = classes[P.argmax(1)]
    fams = np.unique(groups)
    idx_by_fam = {f: np.where(groups == f)[0] for f in fams}
    vals = []
    for _ in range(n):
        idx = np.concatenate([idx_by_fam[f] for f in rng.choice(fams, len(fams))])
        vals.append(f1_score(y[idx], pred[idx], average="macro", labels=classes, zero_division=0))
    return np.percentile(vals, [2.5, 97.5]).round(4).tolist()


def run():
    df = pd.read_csv(C.PROCESSED).fillna({"type2": ""})
    feats = all_feature_sets(df)
    y = df["type1"].to_numpy()
    y2 = df["type2"].to_numpy()
    groups = df["evolution_chain_id"].to_numpy()
    classes = np.array(sorted(C.TYPES))

    rows, keep = [], {}
    for fs_name, parts in FEATURE_SETS.items():
        X = pd.concat([feats[p] for p in parts], axis=1).to_numpy(dtype=float)
        for model in ["majority", "logreg", "forest"]:
            if model == "majority" and fs_name != "stats":
                continue  # same for every feature set
            for split in ["random", "family"]:
                t0 = time.time()
                for seed in SEEDS:
                    P = oof_proba(model, X, y, groups, split, seed, classes)
                    rows.append({"features": fs_name, "model": model, "split": split,
                                 "seed": seed, **score(P, y, y2, classes)})
                    if seed == 0:
                        keep[(fs_name, model, split)] = P
                print(f"{fs_name:22s} {model:9s} {split:7s} "
                      f"f1={np.mean([r['macro_f1'] for r in rows[-len(SEEDS):]]):.3f} "
                      f"({time.time() - t0:.0f}s)")

    res = pd.DataFrame(rows)
    C.RESULTS.mkdir(parents=True, exist_ok=True)
    res.to_csv(C.RESULTS / "type_prediction_runs.csv", index=False)

    summary = (res.groupby(["features", "model", "split"])
               [["accuracy", "macro_f1", "top3", "either_type"]]
               .agg(["mean", "std"]).round(4))
    summary.to_csv(C.RESULTS / "type_prediction_summary.csv")

    cis = {f"{k[0]} | {k[1]} | {k[2]}": family_bootstrap_f1(P, y, groups, classes)
           for k, P in keep.items() if k[1] != "majority"}
    (C.RESULTS / "macro_f1_family_bootstrap_ci.json").write_text(json.dumps(cis, indent=2))

    # per-type breakdown for the family-split forest of each modality
    per_type = {}
    for key in [("stats+body", "forest"), ("sprite (color+shape)", "forest"), ("all", "forest")]:
        P = keep[key + ("family",)]
        pred = classes[P.argmax(1)]
        f1s = f1_score(y, pred, average=None, labels=classes, zero_division=0)
        per_type[" / ".join(key)] = dict(zip(classes, np.round(f1s, 3).tolist()))
        if key[0] == "all":
            cm = confusion_matrix(y, pred, labels=classes, normalize="true")
            pd.DataFrame(cm, index=classes, columns=classes).round(3).to_csv(
                C.RESULTS / "confusion_all_forest_family.csv")
    pd.DataFrame(per_type).to_csv(C.RESULTS / "per_type_f1_family.csv")

    meta = {"n": int(len(df)), "n_families": int(df.evolution_chain_id.nunique()),
            "folds": N_FOLDS, "seeds": SEEDS, "pokeapi_sha": C.POKEAPI_SHA}
    (C.RESULTS / "type_prediction_meta.json").write_text(json.dumps(meta, indent=2))
    print(summary.xs("family", level="split"))


if __name__ == "__main__":
    run()
