"""SQLAlchemy 2.x engine, session, and DeclarativeBase."""

from pathlib import Path
from typing import Optional

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""


def get_engine(db_path: Optional[Path] = None) -> Engine:
    import database

    settings = get_settings()
    if db_path is not None:
        url = f"sqlite:///{db_path}"
    elif settings.database_url:
        url = settings.get_sqlalchemy_url()
    else:
        url = f"sqlite:///{database.DB_PATH}"

    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    engine = create_engine(url, connect_args=connect_args)

    if url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON;")
            cursor.close()

    return engine


def get_session(db_path: Optional[Path] = None) -> Session:
    engine = get_engine(db_path)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    return SessionLocal()
