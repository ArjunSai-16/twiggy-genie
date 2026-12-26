import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_DIR = BACKEND_DIR.parent
DATA_DIR = BACKEND_DIR / "data" / "twiggy_genie_v1"
RESTAURANTS_FILE = DATA_DIR / "restaurants.json"
DISHES_FILE = DATA_DIR / "dishes.json"
INTENTS_FILE = DATA_DIR / "intents.json"
DATABASE_PATH = Path(os.getenv("TWIGGY_DATABASE_PATH", BACKEND_DIR / "twiggy.sqlite3"))
DATABASE_URL = os.getenv("SUPABASE_DB_URL") or os.getenv("DATABASE_URL")
TOKEN_TTL_SECONDS = int(os.getenv("TWIGGY_TOKEN_TTL_SECONDS", "604800"))
PREVIEW_TTL_SECONDS = int(os.getenv("TWIGGY_PREVIEW_TTL_SECONDS", "300"))
TRAVEL_MINUTES_PER_KM = float(os.getenv("TWIGGY_TRAVEL_MINUTES_PER_KM", "3"))
ORDER_SIMULATOR_INTERVAL_SECONDS = float(os.getenv("TWIGGY_ORDER_SIMULATOR_INTERVAL_SECONDS", "5"))
GENIE_API_KEY = os.getenv("GENIE_API_KEY", "")
GENIE_BASE_URL = os.getenv("GENIE_BASE_URL", "https://api.openai.com/v1")
GENIE_MODEL = os.getenv("GENIE_MODEL", "gemini-3.5-flash-lite")
GENIE_INPUT_COST_PER_MILLION = float(os.getenv("GENIE_INPUT_COST_PER_MILLION", "0"))
GENIE_OUTPUT_COST_PER_MILLION = float(os.getenv("GENIE_OUTPUT_COST_PER_MILLION", "0"))
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("TWIGGY_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if origin.strip()
]
