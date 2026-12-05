"""Migrate data from local SQLite qbd_doe.db into PostgreSQL (DATABASE_URL)."""

import os
import sqlite3
import sys
import uuid
from pathlib import Path

from sqlalchemy import create_engine, text

TABLES_IN_ORDER = [
    "products",
    "projects",
    "unit_operations",
    "ds_qtpp_items",
    "cqas",
    "process_parameters",
    "risk_assessments",
    "doe_studies",
    "doe_factors",
    "doe_responses",
    "doe_models",
    "doe_runs",
    "doe_analyses",
    "confirmation_runs",
    "control_strategies",
]


def migrate(sqlite_path: Path, pg_url: str) -> None:
    if pg_url.startswith("postgres://"):
        pg_url = "postgresql://" + pg_url[len("postgres://"):]

    src = sqlite3.connect(str(sqlite_path))
    src.row_factory = sqlite3.Row
    dst_engine = create_engine(pg_url)

    id_maps: dict[str, dict[int, str]] = {t: {} for t in TABLES_IN_ORDER}

    with dst_engine.begin() as conn:
        for table in TABLES_IN_ORDER:
            rows = src.execute(f"SELECT * FROM {table}").fetchall()
            if not rows:
                continue
            cols = list(rows[0].keys())
            placeholders = ", ".join(f":{c}" for c in cols)
            col_list = ", ".join(cols)
            for row in rows:
                data = dict(row)
                if "id" in data and isinstance(data["id"], int):
                    id_maps[table][data["id"]] = str(uuid.uuid4())
                conn.execute(text(f"INSERT INTO {table} ({col_list}) VALUES ({placeholders}) ON CONFLICT DO NOTHING"), data)
            print(f"Migrated {len(rows)} rows into {table}")

    src.close()


if __name__ == "__main__":
    db_url = os.environ.get("DATABASE_URL")
    if not db_url:
        print("Error: DATABASE_URL environment variable is required.", file=sys.stderr)
        sys.exit(1)
    sqlite_file = Path(__file__).resolve().parents[1] / "qbd_doe.db"
    migrate(sqlite_file, db_url)
