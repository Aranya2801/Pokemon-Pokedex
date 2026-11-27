"""Feature sets used in the experiments.

stats  - the six base stats, each as a share of BST, plus BST itself.
         Using shares separates "what is this mon good at" from "how strong is it",
         which otherwise gets dominated by evolution stage.
body   - log height / log weight / BMI-ish density. Kept separate on purpose.
color  - hue histogram weighted by saturation, plus sat/value histograms,
         over the opaque pixels of the 96x96 front sprite.
shape  - HOG over the alpha silhouette + a few simple mask stats.
"""
import numpy as np
import pandas as pd
from PIL import Image
from skimage.feature import hog
from skimage.transform import resize

from . import config as C

HUE_BINS = 18


def stat_features(df):
    shares = df[C.STATS].div(df["bst"], axis=0)
    shares.columns = [f"{s}_share" for s in C.STATS]
    out = shares.assign(bst=df["bst"])
    return out


def body_features(df):
    h = df["height_m"].clip(lower=0.1)
    w = df["weight_kg"].clip(lower=0.1)
    return pd.DataFrame({
        "log_height": np.log(h),
        "log_weight": np.log(w),
        "log_density": np.log(w / h ** 3),
    }, index=df.index)


def load_sprite(pid):
    im = Image.open(C.SPRITE_DIR / f"{pid}.png").convert("RGBA")
    arr = np.asarray(im, dtype=np.float32) / 255.0
    return arr[..., :3], arr[..., 3] > 0.5


def crop_to_mask(rgb, mask):
    ys, xs = np.where(mask)
    if len(ys) == 0:
        return rgb, mask
    return rgb[ys.min():ys.max() + 1, xs.min():xs.max() + 1], mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def color_vector(rgb, mask):
    px = rgb[mask]
    if len(px) == 0:
        return np.zeros(HUE_BINS + 8 + 3)
    hsv = np.asarray(Image.fromarray((px[None] * 255).astype(np.uint8)).convert("HSV"),
                     dtype=np.float32)[0] / 255.0
    h, s, v = hsv.T
    # weight hue by saturation so greys/blacks/whites don't vote for red
    hue_hist, _ = np.histogram(h, bins=HUE_BINS, range=(0, 1), weights=s)
    hue_hist = hue_hist / (s.sum() + 1e-6)
    sat_hist, _ = np.histogram(s, bins=4, range=(0, 1))
    val_hist, _ = np.histogram(v, bins=4, range=(0, 1))
    n = len(px)
    return np.concatenate([hue_hist, sat_hist / n, val_hist / n, px.mean(0)])


def shape_vector(mask):
    _, m = crop_to_mask(np.zeros(mask.shape + (3,)), mask)
    hgt, wid = m.shape
    side = max(hgt, wid)
    sq = np.zeros((side, side), dtype=np.float32)  # pad to square, keep aspect
    y0, x0 = (side - hgt) // 2, (side - wid) // 2
    sq[y0:y0 + hgt, x0:x0 + wid] = m
    sq = resize(sq, (48, 48), anti_aliasing=True)
    h = hog(sq, orientations=8, pixels_per_cell=(12, 12), cells_per_block=(1, 1))
    extra = [mask.mean(), m.mean(), hgt / max(wid, 1), hgt / 96, wid / 96]
    return np.concatenate([h, extra])


def sprite_features(ids):
    color, shape = [], []
    for pid in ids:
        rgb, mask = load_sprite(pid)
        color.append(color_vector(rgb, mask))
        shape.append(shape_vector(mask))
    color = pd.DataFrame(np.array(color)).add_prefix("col_")
    shape = pd.DataFrame(np.array(shape)).add_prefix("shp_")
    return color, shape


def all_feature_sets(df, cache=True):
    path = C.ROOT / "data" / "sprite_features.parquet"
    if cache and path.exists():
        sprite = pd.read_parquet(path)
    else:
        col, shp = sprite_features(df["id"])
        sprite = pd.concat([col, shp], axis=1)
        try:
            sprite.to_parquet(path)
        except ImportError:  # no pyarrow, just skip the cache
            pass
    sprite.index = df.index
    return {
        "stats": stat_features(df),
        "body": body_features(df),
        "color": sprite.filter(like="col_"),
        "shape": sprite.filter(like="shp_"),
    }
