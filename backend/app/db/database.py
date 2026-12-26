import json
import re
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager

from backend.app.core.config import DATABASE_PATH, DATABASE_URL, DISHES_FILE, RESTAURANTS_FILE


class PostgresRow(dict):
    def __getitem__(self, key):
        if isinstance(key, int):
            return tuple(self.values())[key]
        return super().__getitem__(key)


class PostgresCursor:
    def __init__(self, cursor):
        self._cursor = cursor

    def fetchone(self):
        row = self._cursor.fetchone()
        return PostgresRow(row) if row is not None else None

    def fetchall(self):
        return [PostgresRow(row) for row in self._cursor.fetchall()]


class PostgresConnection:
    def __init__(self, connection):
        self._connection = connection

    @staticmethod
    def _query(sql: str, parameters):
        ignored_insert = bool(re.match(r"\s*INSERT\s+OR\s+IGNORE\s+INTO\b", sql, re.IGNORECASE))
        if ignored_insert:
            sql = re.sub(r"(\s*INSERT)\s+OR\s+IGNORE(\s+INTO\b)", r"\1\2", sql, flags=re.IGNORECASE)
        if isinstance(parameters, dict):
            sql = re.sub(r":([A-Za-z_]\w*)", r"%(\1)s", sql)
        else:
            sql = sql.replace("?", "%s")
        if ignored_insert:
            sql = sql.rstrip().rstrip(";") + " ON CONFLICT DO NOTHING"
        return sql

    def execute(self, sql: str, parameters=()):
        return PostgresCursor(self._connection.execute(self._query(sql, parameters), parameters))

    def executemany(self, sql: str, parameters):
        cursor = self._connection.cursor()
        cursor.executemany(self._query(sql, parameters[0] if parameters else ()), parameters)
        return PostgresCursor(cursor)

    def executescript(self, script: str):
        for statement in script.split(";"):
            if statement.strip():
                self.execute(statement)

    def commit(self):
        self._connection.commit()

    def rollback(self):
        self._connection.rollback()

    def close(self):
        self._connection.close()


@contextmanager
def connect() -> Iterator:
    if DATABASE_URL:
        import psycopg
        from psycopg.rows import dict_row

        connection = PostgresConnection(
            psycopg.connect(DATABASE_URL, row_factory=dict_row, prepare_threshold=None)
        )
    else:
        DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(DATABASE_PATH, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA journal_mode = WAL")
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def database_integrity_errors():
    if DATABASE_URL:
        import psycopg

        return (sqlite3.IntegrityError, psycopg.IntegrityError)
    return (sqlite3.IntegrityError,)


def initialize_database() -> None:
    with connect() as connection:
        if DATABASE_URL:
            connection.execute("SELECT pg_advisory_xact_lock(748392105)")
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE,
                password_hash TEXT,
                name TEXT NOT NULL,
                diet TEXT NOT NULL CHECK (diet IN ('veg', 'nonveg', 'jain', 'eggetarian')),
                allergens_json TEXT NOT NULL DEFAULT '[]',
                city TEXT NOT NULL,
                budget INTEGER NOT NULL DEFAULT 500 CHECK (budget >= 0),
                address TEXT NOT NULL DEFAULT '',
                address_lat REAL,
                address_lng REAL,
                created_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS auth_tokens (
                token_hash TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at REAL NOT NULL,
                revoked INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS restaurants (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                city TEXT NOT NULL,
                cuisine TEXT NOT NULL,
                description TEXT NOT NULL,
                lat REAL NOT NULL,
                lng REAL NOT NULL,
                rating REAL NOT NULL,
                open_hours TEXT NOT NULL,
                is_open INTEGER NOT NULL,
                price_band INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS dishes (
                id TEXT PRIMARY KEY,
                restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
                name TEXT NOT NULL,
                veg_type TEXT NOT NULL CHECK (veg_type IN ('veg', 'egg', 'nonveg')),
                jain_friendly INTEGER NOT NULL,
                spice_level INTEGER NOT NULL CHECK (spice_level BETWEEN 0 AND 5),
                allergens_json TEXT NOT NULL,
                price INTEGER NOT NULL CHECK (price >= 0),
                prep_minutes INTEGER NOT NULL CHECK (prep_minutes >= 0),
                rating REAL NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants(city);
            CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON dishes(restaurant_id);
            CREATE TABLE IF NOT EXISTS carts (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                version INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS cart_items (
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                dish_id TEXT NOT NULL REFERENCES dishes(id),
                quantity INTEGER NOT NULL CHECK (quantity > 0),
                PRIMARY KEY (user_id, dish_id)
            );
            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id),
                restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
                status TEXT NOT NULL,
                total INTEGER NOT NULL,
                address TEXT NOT NULL,
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at DESC);
            CREATE TABLE IF NOT EXISTS order_items (
                order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
                dish_id TEXT NOT NULL REFERENCES dishes(id),
                dish_name TEXT NOT NULL,
                quantity INTEGER NOT NULL,
                unit_price INTEGER NOT NULL,
                PRIMARY KEY (order_id, dish_id)
            );
            CREATE TABLE IF NOT EXISTS order_confirmations (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                cart_version INTEGER NOT NULL,
                total INTEGER NOT NULL,
                address TEXT NOT NULL,
                expires_at REAL NOT NULL,
                used INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                pending_confirmation_id TEXT,
                waiting_budget_ack INTEGER NOT NULL DEFAULT 0,
                last_dish_id TEXT,
                updated_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS conversation_messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
                role TEXT NOT NULL,
                content TEXT NOT NULL DEFAULT '',
                tool_call_id TEXT,
                tool_calls_json TEXT,
                created_at REAL NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_conversation_messages
                ON conversation_messages(conversation_id, created_at);
            """
        )
        if connection.execute("SELECT COUNT(*) FROM restaurants").fetchone()[0] == 0:
            seed_catalog(connection)
        if DATABASE_URL:
            for table in (
                "users", "auth_tokens", "restaurants", "dishes", "carts", "cart_items",
                "orders", "order_items", "order_confirmations", "conversations", "conversation_messages",
            ):
                connection.execute(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY')


def seed_catalog(connection) -> None:
    restaurants = json.loads(RESTAURANTS_FILE.read_text(encoding="utf-8"))
    dishes = json.loads(DISHES_FILE.read_text(encoding="utf-8"))
    connection.executemany(
        """INSERT INTO restaurants
           (id,name,city,cuisine,description,lat,lng,rating,open_hours,is_open,price_band)
           VALUES (:id,:name,:city,:cuisine,:description,:lat,:lng,:rating,:open_hours,:is_open,:price_band)""",
        [{**row, "is_open": int(row["is_open"])} for row in restaurants],
    )
    connection.executemany(
        """INSERT INTO dishes
           (id,restaurant_id,name,veg_type,jain_friendly,spice_level,allergens_json,price,prep_minutes,rating)
           VALUES (:id,:restaurant_id,:name,:veg_type,:jain_friendly,:spice_level,:allergens_json,:price,:prep_minutes,:rating)""",
        [
            {
                **row,
                "jain_friendly": int(row["jain_friendly"]),
                "allergens_json": json.dumps(row["allergens"], separators=(",", ":")),
            }
            for row in dishes
        ],
    )
