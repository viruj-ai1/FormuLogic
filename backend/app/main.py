"""FastAPI application entrypoint."""

import json
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import cmobo, doe, health, jobs, products, projects, qbd
from app.core.config import get_settings
from app.database.connection import DB_PATH, init_db


class _JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        return json.dumps(
            {
                "level": record.levelname,
                "logger": record.name,
                "message": record.getMessage(),
            }
        )


_handler = logging.StreamHandler()
_handler.setFormatter(_JsonFormatter())
logging.basicConfig(level=logging.INFO, handlers=[_handler])

_settings = get_settings()
_is_prod = _settings.environment.lower() == "production"

app = FastAPI(
    title="API QbD & DOE Platform",
    version="0.2.0",
    docs_url=None if _is_prod else "/docs",
    redoc_url=None if _is_prod else "/redoc",
)

_origins = [o.strip() for o in _settings.allowed_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db(DB_PATH)


for _router in (health.router, products.router, projects.router, qbd.router, doe.router, jobs.router, cmobo.router):
    app.include_router(_router)
    app.include_router(_router, prefix="/api/v1")
