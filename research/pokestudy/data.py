"""Download the pinned PokeAPI CSV dump + sprites and build one tidy table.

    python -m pokestudy.data

One row per species (default form only, so no megas / regional forms).
"""
import io
from concurrent.futures import ThreadPoolExecutor

import pandas as pd
import requests

from . import config as C

TABLES = ["pokemon", "pokemon_species", "pokemon_stats", "pokemon_types",
          "types", "stats", "type_efficacy"]


def fetch_csv(name, session=None):
    path = C.RAW_DIR / f"{name}.csv"
    if not path.exists():
        C.RAW_DIR.mkdir(parents=True, exist_ok=True)
        s = session or requests
        r = s.get(C.CSV_URL.format(name=name), timeout=60)
        r.raise_for_status()
        path.write_bytes(r.content)
    return pd.read_csv(path)


def _evo_stage(species):
    parent = species.set_index("id")["evolves_from_species_id"].to_dict()

    def depth(sid):
        d = 0
        while pd.notna(parent.get(sid)):
            sid = int(parent[sid])
            d += 1
        return d

    return species["id"].map(depth)


def build_table():
    t = {name: fetch_csv(name) for name in TABLES}

    mons = t["pokemon"].query("is_default == 1 and species_id <= @C.N_SPECIES")
    sp = t["pokemon_species"]

    stat_names = t["stats"].set_index("id")["identifier"]
    stats = (t["pokemon_stats"].assign(stat=lambda d: d.stat_id.map(stat_names))
             .pivot(index="pokemon_id", columns="stat", values="base_stat")[C.STATS])

    type_names = t["types"].set_index("id")["identifier"]
    ty = (t["pokemon_types"].assign(type=lambda d: d.type_id.map(type_names))
          .pivot(index="pokemon_id", columns="slot", values="type"))
    ty.columns = [f"type{c}" for c in ty.columns]

    has_child = set(sp["evolves_from_species_id"].dropna().astype(int))

    df = (mons[["id", "identifier", "species_id", "height", "weight"]]
          .merge(stats, left_on="id", right_index=True)
          .merge(ty, left_on="id", right_index=True)
          .merge(sp[["id", "generation_id", "evolution_chain_id", "is_legendary",
                     "is_mythical", "is_baby", "capture_rate"]]
                 .rename(columns={"id": "species_id"}), on="species_id"))

    df = df.rename(columns={"identifier": "name", "generation_id": "generation"})
    df["height_m"] = df.pop("height") / 10
    df["weight_kg"] = df.pop("weight") / 10
    df["bst"] = df[C.STATS].sum(axis=1)
    df["evo_stage"] = _evo_stage(sp).reindex(df["species_id"] - 1).values
    df["is_final"] = ~df["species_id"].isin(has_child)
    df["type2"] = df["type2"].fillna("")
    df = df.drop(columns="species_id").sort_values("id").reset_index(drop=True)

    assert len(df) == C.N_SPECIES, len(df)
    assert df["id"].tolist() == list(range(1, C.N_SPECIES + 1))
    return df


def fetch_sprites(ids, workers=16):
    C.SPRITE_DIR.mkdir(parents=True, exist_ok=True)
    session = requests.Session()

    def get(i):
        path = C.SPRITE_DIR / f"{i}.png"
        if path.exists():
            return None
        r = session.get(C.SPRITE_URL.format(id=i), timeout=60)
        if r.status_code != 200:
            return i
        path.write_bytes(r.content)
        return None

    with ThreadPoolExecutor(workers) as ex:
        missing = [i for i in ex.map(get, ids) if i is not None]
    return missing


def type_chart():
    """18x18 attacker -> defender multipliers straight from type_efficacy.csv."""
    eff = fetch_csv("type_efficacy")
    names = fetch_csv("types").set_index("id")["identifier"]
    eff = eff.assign(atk=eff.damage_type_id.map(names), dfn=eff.target_type_id.map(names))
    chart = eff.pivot(index="atk", columns="dfn", values="damage_factor") / 100
    return chart.loc[C.TYPES, C.TYPES]


def main():
    df = build_table()
    C.PROCESSED.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(C.PROCESSED, index=False)
    print(f"wrote {C.PROCESSED} ({len(df)} rows)")
    missing = fetch_sprites(df["id"].tolist())
    print(f"sprites ok, missing: {missing or 'none'}")


if __name__ == "__main__":
    main()
