"""Database configuration and SQLAlchemy 2.x initialization."""

import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).parent / "qbd_doe.db"


def get_connection(db_path: Path = DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db(db_path: Path = DB_PATH) -> None:
    import app.models  # noqa: F401 - register all ORM models on Base.metadata
    from app.database.base import Base, get_engine

    engine = get_engine(db_path)
    Base.metadata.create_all(bind=engine)
