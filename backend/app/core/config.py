import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_DIR = BACKEND_DIR.parent
DATA_DIR = BACKEND_DIR / "data" / "twiggy_genie_v1"
RESTAURANTS_FILE = DATA_DIR / "restaurants.json"
DISHES_FILE = DATA_DIR / "dishes.json"
INTENTS_FILE = DATA_DIR / "intents.json"
DATABASE_PATH = Path(os.getenv("TWIGGY_DATABASE_PATH", BACKEND_DIR / "twiggy.sqlite3"))
TOKEN_TTL_SECONDS = int(os.getenv("TWIGGY_TOKEN_TTL_SECONDS", "604800"))
PREVIEW_TTL_SECONDS = int(os.getenv("TWIGGY_PREVIEW_TTL_SECONDS", "300"))
TRAVEL_MINUTES_PER_KM = float(os.getenv("TWIGGY_TRAVEL_MINUTES_PER_KM", "3"))
