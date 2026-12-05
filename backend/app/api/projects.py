import csv
import io
import json
import random
from typing import List

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from app.core.utils import now_iso as _now_iso
import database
from app.database.connection import get_connection
from app.services.qbd_library import UNIT_OPERATION_LIBRARY
from app.services.doe_service import (
    evaluate_design,
    generate_coded_matrix,
    estimate_model_coefficients,
    recommend_designs,
    eval_model_row as _eval_model_row,
    optimize_desirability,
    run_monte_carlo_robustness,
    run_statistical_analysis,
)
from app.schemas import (
    CqaCreate, CqaOut, CqaUpdate,
    DesignReviewRequest,
    DoeFactorCreate, DoeFactorOut,
    DoeModelOut, DoeModelUpsert,
    DoeResponseCreate, DoeResponseOut,
    DoeRunOut, DoeRunUpdate,
    DoeStudyCreate, DoeStudyOut, DoeStudyUpdate,
    ProcessParamCreate, ProcessParamOut, ProcessParamUpdate,
    ProductCreate, ProductOut,
    ProjectCreate, ProjectOut, ProjectUpdate,
    QtppCreate, QtppOut, QtppUpdate,
    RiskAssessmentCreate, RiskAssessmentOut, RiskAssessmentUpdate,
    UnitOperationCreate, UnitOperationOut, UnitOperationReorder, UnitOperationUpdate,
)

router = APIRouter()

@router.get("/api/products/{product_id}/projects", response_model=List[ProjectOut])
def list_projects(product_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        prod = conn.execute("SELECT id FROM products WHERE id = ?", (product_id,)).fetchone()
        if not prod:
            raise HTTPException(status_code=404, detail="Product not found")
        rows = conn.execute(
            """
            SELECT pr.*, COUNT(uo.id) AS unit_operation_count
            FROM projects pr
            LEFT JOIN unit_operations uo ON uo.project_id = pr.id
            WHERE pr.product_id = ?
            GROUP BY pr.id
            ORDER BY pr.id DESC
            """,
            (product_id,),
        ).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            d["process_flow_approved"] = bool(d["process_flow_approved"])
            result.append(d)
        return result
    finally:
        conn.close()


@router.post("/api/products/{product_id}/projects", response_model=ProjectOut, status_code=201)
def create_project(product_id: int, payload: ProjectCreate):
    conn = get_connection(database.DB_PATH)
    try:
        prod = conn.execute("SELECT id FROM products WHERE id = ?", (product_id,)).fetchone()
        if not prod:
            raise HTTPException(status_code=404, detail="Product not found")
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO projects (
                product_id, name, development_stage, objective, dosage_form,
                scale, owner, version, process_flow_approved, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (
                product_id,
                payload.name,
                payload.development_stage,
                payload.objective,
                payload.dosage_form,
                payload.scale,
                payload.owner,
                payload.version,
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (cur.lastrowid,)).fetchone()
        d = dict(row)
        d["process_flow_approved"] = bool(d["process_flow_approved"])
        d["unit_operation_count"] = 0
        return d
    finally:
        conn.close()


@router.get("/api/projects/{project_id}", response_model=ProjectOut)
def get_project(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        row = conn.execute(
            """
            SELECT pr.*, COUNT(uo.id) AS unit_operation_count
            FROM projects pr
            LEFT JOIN unit_operations uo ON uo.project_id = pr.id
            WHERE pr.id = ?
            GROUP BY pr.id
            """,
            (project_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Project not found")
        d = dict(row)
        d["process_flow_approved"] = bool(d["process_flow_approved"])
        return d
    finally:
        conn.close()


@router.patch("/api/projects/{project_id}", response_model=ProjectOut)
def update_project(project_id: int, payload: ProjectUpdate):
    conn = get_connection(database.DB_PATH)
    try:
        existing = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Project not found")
        updates = payload.model_dump(exclude_unset=True)
        if "process_flow_approved" in updates:
            updates["process_flow_approved"] = int(bool(updates["process_flow_approved"]))
        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(
                f"UPDATE projects SET {set_clause} WHERE id = ?",
                (*updates.values(), project_id),
            )
            conn.commit()
        return get_project(project_id)
    finally:
        conn.close()


@router.delete("/api/projects/{project_id}", status_code=204)
def delete_project(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        cur = conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Project not found")
    finally:
        conn.close()


# --- Unit Operations ---
def _row_to_uo(row) -> dict:
    d = dict(row)
    d["suggested_factors"] = json.loads(d["suggested_factors"])
    d["suggested_responses"] = json.loads(d["suggested_responses"])
    return d




@router.get("/api/projects/{project_id}/dashboard")
def get_project_dashboard(project_id: int):
    """Return counts of unit operations, DOE studies, experiments (runs), and history."""
    from app.services.audit_service import list_audit_logs

    conn = get_connection(database.DB_PATH)
    try:
        proj = conn.execute("SELECT id, name FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        uo_count = conn.execute("SELECT COUNT(*) AS c FROM unit_operations WHERE project_id = ?", (project_id,)).fetchone()["c"]
        study_count = conn.execute("SELECT COUNT(*) AS c FROM doe_studies WHERE project_id = ?", (project_id,)).fetchone()["c"]
        run_count = conn.execute(
            "SELECT COUNT(*) AS c FROM doe_runs r JOIN doe_studies s ON r.study_id = s.id WHERE s.project_id = ?",
            (project_id,),
        ).fetchone()["c"]
    finally:
        conn.close()

    return {
        "project_id": project_id,
        "project_name": proj["name"],
        "unit_operations_count": uo_count,
        "doe_studies_count": study_count,
        "experiments_count": run_count,
        "history": list_audit_logs()[:20],
    }
