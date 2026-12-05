"""Base repository providing SQLAlchemy 2.x Session management."""

from contextlib import contextmanager
from typing import Iterator

from sqlalchemy.orm import Session

from app.database.base import get_session


class BaseRepository:
    """Base class for domain repositories using SQLAlchemy 2.x."""

    @contextmanager
    def session_scope(self) -> Iterator[Session]:
        session = get_session()
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise
        finally:
            session.close()
