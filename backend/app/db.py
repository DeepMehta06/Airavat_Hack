import sqlite3
from pathlib import Path
from typing import Any

from .config import DATABASE_PATH


SCHEMA_PATH = Path(__file__).resolve().parents[1] / "schema.sql"


def get_connection() -> sqlite3.Connection:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))


def execute(sql: str, params: list[Any] | tuple[Any, ...] = ()) -> sqlite3.Cursor:
    with get_connection() as conn:
        cursor = conn.execute(sql, params)
        conn.commit()
        return cursor


def fetch_one(sql: str, params: list[Any] | tuple[Any, ...] = ()) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute(sql, params).fetchone()
        return dict(row) if row else None


def fetch_all(sql: str, params: list[Any] | tuple[Any, ...] = ()) -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(sql, params).fetchall()
        return [dict(row) for row in rows]
