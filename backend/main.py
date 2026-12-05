"""Thin shim re-exporting FastAPI app from app.main."""

import app.main as _app_main
from app.main import DB_PATH, app

__all__ = ["app", "DB_PATH", "_app_main"]
