"""Health and reference library API router."""

from fastapi import APIRouter, HTTPException
from sqlalchemy import text

from app.database.base import get_session
from app.services.qbd_library import UNIT_OPERATION_LIBRARY

router = APIRouter()


@router.get("/api/health")
@router.get("/health")
def health():
    try:
        session = get_session()
        try:
            session.execute(text("SELECT 1"))
        finally:
            session.close()
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {exc}") from exc
    return {"status": "ok", "database": "ok"}


@router.get("/api/library/unit-operations")
def get_unit_operation_library():
    return UNIT_OPERATION_LIBRARY
