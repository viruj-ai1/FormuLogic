"""Product API router."""

from typing import List
from fastapi import APIRouter, HTTPException

import database
from app.core.utils import now_iso as _now_iso
from app.database.connection import get_connection
from app.repositories.product_repo import ProductRepository
from app.schemas import ProductCreate, ProductOut

router = APIRouter()
_repo = ProductRepository()


@router.get("/api/products", response_model=List[ProductOut])
def list_products():
    rows = _repo.list_all()
    counts = _repo.count_projects_by_product()
    return [
        {
            "id": r.id,
            "name": r.name,
            "api_name": r.api_name,
            "therapeutic_area": r.therapeutic_area,
            "description": r.description,
            "created_at": r.created_at,
            "project_count": counts.get(r.id, 0),
        }
        for r in rows
    ]


@router.post("/api/products", response_model=ProductOut, status_code=201)
def create_product(payload: ProductCreate):
    r = _repo.create(
        name=payload.name,
        api_name=payload.api_name,
        therapeutic_area=payload.therapeutic_area,
        description=payload.description,
        created_at=_now_iso(),
    )
    return {
        "id": r.id,
        "name": r.name,
        "api_name": r.api_name,
        "therapeutic_area": r.therapeutic_area,
        "description": r.description,
        "created_at": r.created_at,
    }


@router.get("/api/products/{product_id}", response_model=ProductOut)
def get_product(product_id: int):
    r = _repo.get_by_id(product_id)
    if not r:
        raise HTTPException(status_code=404, detail="Product not found")
    return {
        "id": r.id,
        "name": r.name,
        "api_name": r.api_name,
        "therapeutic_area": r.therapeutic_area,
        "description": r.description,
        "created_at": r.created_at,
        "project_count": _repo.count_projects(product_id),
    }


def _count_in(conn, table: str, column: str, ids: List[int]) -> int:
    if not ids:
        return 0
    placeholders = ",".join("?" for _ in ids)
    row = conn.execute(
        f"SELECT COUNT(*) AS cnt FROM {table} WHERE {column} IN ({placeholders})",
        tuple(ids),
    ).fetchone()
    return int(row["cnt"] if row else 0)


@router.get("/api/products/{product_id}/delete-summary")
def get_product_delete_summary(product_id: int):
    r = _repo.get_by_id(product_id)
    if not r:
        raise HTTPException(status_code=404, detail="Product not found")

    conn = get_connection(database.DB_PATH)
    try:
        project_ids = [
            int(row["id"])
            for row in conn.execute(
                "SELECT id FROM projects WHERE product_id = ?", (product_id,)
            ).fetchall()
        ]
        study_ids: List[int] = []
        uo_ids: List[int] = []
        if project_ids:
            placeholders = ",".join("?" for _ in project_ids)
            study_ids = [
                int(row["id"])
                for row in conn.execute(
                    f"SELECT id FROM doe_studies WHERE project_id IN ({placeholders})",
                    tuple(project_ids),
                ).fetchall()
            ]
            uo_ids = [
                int(row["id"])
                for row in conn.execute(
                    f"SELECT id FROM unit_operations WHERE project_id IN ({placeholders})",
                    tuple(project_ids),
                ).fetchall()
            ]

        data_records = 0
        for tbl in ("ds_qtpp_items", "cqas"):
            row = conn.execute(
                f"SELECT COUNT(*) AS cnt FROM {tbl} WHERE product_id = ?",
                (product_id,),
            ).fetchone()
            data_records += int(row["cnt"] if row else 0)

        data_records += _count_in(conn, "unit_operations", "project_id", project_ids)
        data_records += _count_in(conn, "process_edges", "project_id", project_ids)
        data_records += _count_in(conn, "risk_assessments", "project_id", project_ids)
        data_records += _count_in(conn, "control_strategies", "project_id", project_ids)
        data_records += _count_in(conn, "process_parameters", "unit_operation_id", uo_ids)

        for tbl in (
            "doe_factors",
            "doe_responses",
            "doe_models",
            "doe_runs",
            "doe_analyses",
            "confirmation_runs",
            "doe_study_versions",
        ):
            data_records += _count_in(conn, tbl, "study_id", study_ids)

        data_records += _count_in(conn, "cmobo_suggestion_rounds", "experiment_id", study_ids)

        return {
            "product_id": product_id,
            "projects": len(project_ids),
            "studies": len(study_ids),
            "data_records": data_records,
        }
    finally:
        conn.close()


@router.delete("/api/products/{product_id}", status_code=204)
def delete_product(product_id: int):
    if not _repo.delete(product_id):
        raise HTTPException(status_code=404, detail="Product not found")
    return None
