"""Write the small JSON files the web app uses.

    python -m pokestudy.export

  src/data/typeChart.json     attacker -> defender multipliers (from PokeAPI's type_efficacy)
  public/data/pokedex.json    compact index of all 1025 species for the grid view
  public/data/moves.json      every move with type / category / power / accuracy / pp
  src/data/statModel.json     logistic regression on stats+body, for the "what type do
                              its stats suggest" panel
  src/data/insights.json      numbers for the Research page
"""
import json

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

from . import config as C
from .data import type_chart
from .features import body_features, stat_features


def dump(obj, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, separators=(",", ":")) + "\n")
    print(f"wrote {path.relative_to(C.ROOT.parent)} ({path.stat().st_size / 1024:.1f} KB)")


def export_type_chart():
    chart = type_chart()
    # only store non-neutral entries, same shape the app used before
    out = {atk: {dfn: float(v) for dfn, v in row.items() if v != 1} for atk, row in chart.iterrows()}
    dump(out, C.APP_SRC_DATA / "typeChart.json")


def export_index(df):
    rows = []
    stats = df[C.STATS].astype(int).values.tolist()
    for r, st in zip(df.itertuples(), stats):
        types = [r.type1] + ([r.type2] if r.type2 else [])
        rows.append([r.id, r.name, types, st, int(r.generation), int(r.is_legendary or r.is_mythical)])
    dump({"fields": ["id", "name", "types", "stats", "generation", "legendary"],
          "stats": C.STATS, "rows": rows}, C.APP_DATA / "pokedex.json")


def export_moves():
    from .data import fetch_csv
    mv = fetch_csv("moves").query("id < 10000")  # 10000+ are Colosseum shadow moves
    types = fetch_csv("types").set_index("id")["identifier"]
    cls = {1: "status", 2: "physical", 3: "special"}
    rows = [[int(r.id), r.identifier, types[r.type_id], cls.get(r.damage_class_id, "status"),
             None if pd.isna(r.power) else int(r.power),
             None if pd.isna(r.accuracy) else int(r.accuracy),
             None if pd.isna(r.pp) else int(r.pp), int(r.generation_id)]
            for r in mv.itertuples()]
    dump({"fields": ["id", "name", "type", "category", "power", "accuracy", "pp", "generation"], "rows": rows},
         C.APP_DATA / "moves.json")


def export_stat_model(df):
    X = pd.concat([stat_features(df), body_features(df)], axis=1)
    sc = StandardScaler().fit(X)
    m = LogisticRegression(C=0.5, max_iter=3000, class_weight="balanced").fit(sc.transform(X), df["type1"])
    dump({
        "features": list(X.columns),
        "mean": np.round(sc.mean_, 6).tolist(),
        "scale": np.round(sc.scale_, 6).tolist(),
        "classes": m.classes_.tolist(),
        "coef": np.round(m.coef_, 5).tolist(),
        "intercept": np.round(m.intercept_, 5).tolist(),
        "note": "trained on all 1025 species; see research/REPORT.md for held-out accuracy",
    }, C.APP_SRC_DATA / "statModel.json")


def export_insights():
    s = pd.read_csv(C.RESULTS / "type_prediction_summary.csv", header=[0, 1], index_col=[0, 1, 2])
    pc = json.loads((C.RESULTS / "power_creep.json").read_text())
    per_type = pd.read_csv(C.RESULTS / "per_type_f1_family.csv", index_col=0)

    pred = []
    for (feat, model, split), row in s.iterrows():
        pred.append({"features": feat, "model": model, "split": split,
                     "macro_f1": row[("macro_f1", "mean")], "macro_f1_sd": row[("macro_f1", "std")],
                     "accuracy": row[("accuracy", "mean")], "top3": row[("top3", "mean")],
                     "either_type": row[("either_type", "mean")]})

    keep = ["fully evolved, non-legendary", "fully evolved, excl. UB + paradox", "legendary + mythical"]
    dump({
        "typePrediction": pred,
        "perTypeF1": per_type.reset_index().rename(columns={"index": "type"}).to_dict(orient="records"),
        "powerCreep": {k: {"bst": pc[k]["bst"]} for k in keep},
    }, C.APP_SRC_DATA / "insights.json")


def main(skip_insights=False):
    df = pd.read_csv(C.PROCESSED).fillna({"type2": ""})
    export_type_chart()
    export_index(df)
    export_stat_model(df)
    export_moves()
    if not skip_insights:
        export_insights()


if __name__ == "__main__":
    import sys
    main(skip_insights="--no-insights" in sys.argv)
