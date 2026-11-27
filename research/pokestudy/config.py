from pathlib import Path

# Pin both PokeAPI repos to a commit so the dataset doesn't drift when
# they push new data. Bump these deliberately and re-run everything.
POKEAPI_SHA = "de6760be38b60a3024f1d9054330ff265f0dc619"
SPRITES_SHA = "c0542f7c51215d9672439012838c99f520596cbd"

CSV_URL = f"https://raw.githubusercontent.com/PokeAPI/pokeapi/{POKEAPI_SHA}/data/v2/csv/{{name}}.csv"
SPRITE_URL = f"https://raw.githubusercontent.com/PokeAPI/sprites/{SPRITES_SHA}/sprites/pokemon/{{id}}.png"

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "data" / "raw"
SPRITE_DIR = RAW_DIR / "sprites"
PROCESSED = ROOT / "data" / "pokemon.csv"
RESULTS = ROOT / "results"
FIGURES = RESULTS / "figures"
APP_DATA = ROOT.parent / "public" / "data"
APP_SRC_DATA = ROOT.parent / "src" / "data"

N_SPECIES = 1025  # Gen I-IX
SEED = 2801

STATS = ["hp", "attack", "defense", "special-attack", "special-defense", "speed"]
TYPES = [
    "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison",
    "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark",
    "steel", "fairy",
]
