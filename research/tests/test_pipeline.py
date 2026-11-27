import json

import numpy as np
import pandas as pd
import pytest

from pokestudy import config as C
from pokestudy.experiments import folds
from pokestudy.features import all_feature_sets, color_vector, shape_vector

pytestmark = pytest.mark.skipif(not C.PROCESSED.exists(), reason="run `python -m pokestudy.data` first")


@pytest.fixture(scope="module")
def df():
    return pd.read_csv(C.PROCESSED).fillna({"type2": ""})


def test_table_is_clean(df):
    assert len(df) == 1025 and df["id"].is_unique
    assert set(df["type1"]) <= set(C.TYPES)
    assert set(df["type2"]) - {""} <= set(C.TYPES)
    assert (df["type1"] != df["type2"]).all()
    assert (df[C.STATS].sum(axis=1) == df["bst"]).all()
    assert df["generation"].between(1, 9).all()


def test_known_rows(df):
    char = df.set_index("name").loc["charizard"]
    assert (char.type1, char.type2, char.bst) == ("fire", "flying", 534)
    assert char.is_final and char.evo_stage == 2


def test_family_folds_never_split_a_family(df):
    y, g = df["type1"].to_numpy(), df["evolution_chain_id"].to_numpy()
    for tr, te in folds("family", y, g, seed=0):
        assert not set(g[tr]) & set(g[te])


def test_feature_shapes(df):
    f = all_feature_sets(df)
    assert all(len(v) == len(df) for v in f.values())
    assert not any(v.isna().any().any() for v in f.values())


def test_color_histogram_on_a_red_square():
    rgb = np.zeros((10, 10, 3), dtype=np.float32)
    rgb[..., 0] = 1.0
    v = color_vector(rgb, np.ones((10, 10), bool))
    assert v[0] == pytest.approx(1.0)   # all hue mass in the first (red) bin
    assert v[1:18].sum() == pytest.approx(0)


def test_shape_vector_is_size_invariant_ish():
    small = np.zeros((96, 96), bool); small[40:56, 40:56] = True
    big = np.zeros((96, 96), bool); big[16:80, 16:80] = True
    a, b = shape_vector(small), shape_vector(big)
    assert np.allclose(a[:-5], b[:-5], atol=0.05)  # HOG part, after crop + resize


def test_app_type_chart_matches_pokeapi():
    from pokestudy.data import type_chart
    chart = type_chart()
    app = json.loads((C.APP_SRC_DATA / "typeChart.json").read_text())
    for atk in C.TYPES:
        for dfn in C.TYPES:
            assert app[atk].get(dfn, 1.0) == chart.loc[atk, dfn], (atk, dfn)
