import csv
import io
import json
import random
from typing import List

from fastapi import APIRouter, HTTPException
from app.api.projects import _row_to_uo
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

@router.get("/api/projects/{project_id}/unit-operations", response_model=List[UnitOperationOut])
def list_unit_operations(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        rows = conn.execute(
            "SELECT * FROM unit_operations WHERE project_id = ? ORDER BY sequence_order ASC, id ASC",
            (project_id,),
        ).fetchall()
        return [_row_to_uo(r) for r in rows]
    finally:
        conn.close()


@router.post("/api/projects/{project_id}/unit-operations", response_model=UnitOperationOut, status_code=201)
def create_unit_operation(project_id: int, payload: UnitOperationCreate):
    conn = get_connection(database.DB_PATH)
    try:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        max_row = conn.execute(
            "SELECT COALESCE(MAX(sequence_order), 0) AS max_seq FROM unit_operations WHERE project_id = ?",
            (project_id,),
        ).fetchone()
        next_seq = max_row["max_seq"] + 1
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO unit_operations (
                project_id, name, operation_type, sequence_order, description,
                suggested_factors, suggested_responses, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                project_id,
                payload.name,
                payload.operation_type,
                next_seq,
                payload.description,
                json.dumps(payload.suggested_factors),
                json.dumps(payload.suggested_responses),
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM unit_operations WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _row_to_uo(row)
    finally:
        conn.close()


@router.patch("/api/unit-operations/{uo_id}", response_model=UnitOperationOut)
def update_unit_operation(uo_id: int, payload: UnitOperationUpdate):
    conn = get_connection(database.DB_PATH)
    try:
        existing = conn.execute("SELECT * FROM unit_operations WHERE id = ?", (uo_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Unit operation not found")
        updates = payload.model_dump(exclude_unset=True)
        if "suggested_factors" in updates:
            updates["suggested_factors"] = json.dumps(updates["suggested_factors"])
        if "suggested_responses" in updates:
            updates["suggested_responses"] = json.dumps(updates["suggested_responses"])
        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(
                f"UPDATE unit_operations SET {set_clause} WHERE id = ?",
                (*updates.values(), uo_id),
            )
            conn.commit()
        row = conn.execute("SELECT * FROM unit_operations WHERE id = ?", (uo_id,)).fetchone()
        return _row_to_uo(row)
    finally:
        conn.close()


@router.put("/api/projects/{project_id}/unit-operations/reorder", response_model=List[UnitOperationOut])
def reorder_unit_operations(project_id: int, payload: UnitOperationReorder):
    conn = get_connection(database.DB_PATH)
    try:
        for idx, uo_id in enumerate(payload.ordered_ids, start=1):
            conn.execute(
                "UPDATE unit_operations SET sequence_order = ? WHERE id = ? AND project_id = ?",
                (idx, uo_id, project_id),
            )
        conn.commit()
        rows = conn.execute(
            "SELECT * FROM unit_operations WHERE project_id = ? ORDER BY sequence_order ASC",
            (project_id,),
        ).fetchall()
        return [_row_to_uo(r) for r in rows]
    finally:
        conn.close()


@router.delete("/api/unit-operations/{uo_id}", status_code=204)
def delete_unit_operation(uo_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        cur = conn.execute("DELETE FROM unit_operations WHERE id = ?", (uo_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Unit operation not found")
    finally:
        conn.close()


# --- Phase 2, Step 3: Drug Substance Quality Targets (DS-QTPP) ---
@router.get("/api/products/{product_id}/qtpp", response_model=List[QtppOut])
def list_qtpp(product_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT * FROM ds_qtpp_items WHERE product_id = ? ORDER BY id ASC",
            (product_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.post("/api/products/{product_id}/qtpp", response_model=QtppOut, status_code=201)
def create_qtpp(product_id: int, payload: QtppCreate):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO ds_qtpp_items (
                product_id, quality_attribute, target_criteria, unit,
                analytical_method, scientific_justification, source_reference,
                approval_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                product_id,
                payload.quality_attribute,
                payload.target_criteria,
                payload.unit,
                payload.analytical_method,
                payload.scientific_justification,
                payload.source_reference,
                payload.approval_status,
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM ds_qtpp_items WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)
    finally:
        conn.close()


@router.patch("/api/qtpp/{qtpp_id}", response_model=QtppOut)
def update_qtpp(qtpp_id: int, payload: QtppUpdate):
    conn = get_connection(database.DB_PATH)
    try:
        updates = payload.model_dump(exclude_unset=True)
        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(f"UPDATE ds_qtpp_items SET {set_clause} WHERE id = ?", (*updates.values(), qtpp_id))
            conn.commit()
        row = conn.execute("SELECT * FROM ds_qtpp_items WHERE id = ?", (qtpp_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="QTPP item not found")
        return dict(row)
    finally:
        conn.close()


@router.delete("/api/qtpp/{qtpp_id}", status_code=204)
def delete_qtpp(qtpp_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        cur = conn.execute("DELETE FROM ds_qtpp_items WHERE id = ?", (qtpp_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="QTPP item not found")
    finally:
        conn.close()


# --- Phase 2, Step 4: Derive CQAs ---
def _row_to_cqa(row) -> dict:
    d = dict(row)
    d["approval_history"] = json.loads(d["approval_history"])
    return d


@router.get("/api/products/{product_id}/cqas", response_model=List[CqaOut])
def list_cqas(product_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT * FROM cqas WHERE product_id = ? ORDER BY id ASC",
            (product_id,),
        ).fetchall()
        return [_row_to_cqa(r) for r in rows]
    finally:
        conn.close()


@router.post("/api/products/{product_id}/cqas", response_model=CqaOut, status_code=201)
def create_cqa(product_id: int, payload: CqaCreate):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        history = [{"decision": payload.criticality_decision, "timestamp": now, "note": "Initial derivation"}]
        cur = conn.execute(
            """
            INSERT INTO cqas (
                product_id, qtpp_id, attribute_name, quality_impact, acceptance_criteria,
                severity, scientific_justification, source, criticality_decision,
                approval_history, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                product_id,
                payload.qtpp_id,
                payload.attribute_name,
                payload.quality_impact,
                payload.acceptance_criteria,
                payload.severity,
                payload.scientific_justification,
                payload.source,
                payload.criticality_decision,
                json.dumps(history),
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM cqas WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _row_to_cqa(row)
    finally:
        conn.close()


@router.patch("/api/cqas/{cqa_id}", response_model=CqaOut)
def update_cqa(cqa_id: int, payload: CqaUpdate):
    conn = get_connection(database.DB_PATH)
    try:
        existing = conn.execute("SELECT * FROM cqas WHERE id = ?", (cqa_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="CQA not found")
        updates = payload.model_dump(exclude_unset=True)
        note = updates.pop("approval_note", None)
        if "criticality_decision" in updates or note:
            history = json.loads(existing["approval_history"])
            history.append(
                {
                    "decision": updates.get("criticality_decision", existing["criticality_decision"]),
                    "timestamp": _now_iso(),
                    "note": note or "Updated criticality decision",
                }
            )
            updates["approval_history"] = json.dumps(history)
        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(f"UPDATE cqas SET {set_clause} WHERE id = ?", (*updates.values(), cqa_id))
            conn.commit()
        row = conn.execute("SELECT * FROM cqas WHERE id = ?", (cqa_id,)).fetchone()
        return _row_to_cqa(row)
    finally:
        conn.close()


@router.delete("/api/cqas/{cqa_id}", status_code=204)
def delete_cqa(cqa_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        cur = conn.execute("DELETE FROM cqas WHERE id = ?", (cqa_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="CQA not found")
    finally:
        conn.close()


# --- Phase 2, Step 5: CMAs & CPP Candidates ---
def _row_to_param(row) -> dict:
    d = dict(row)
    d["classification_history"] = json.loads(d["classification_history"])
    return d


@router.get("/api/unit-operations/{uo_id}/parameters", response_model=List[ProcessParamOut])
def list_parameters(uo_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT * FROM process_parameters WHERE unit_operation_id = ? ORDER BY id ASC",
            (uo_id,),
        ).fetchall()
        return [_row_to_param(r) for r in rows]
    finally:
        conn.close()


@router.post("/api/unit-operations/{uo_id}/parameters", response_model=ProcessParamOut, status_code=201)
def create_parameter(uo_id: int, payload: ProcessParamCreate):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        history = [
            {
                "classification": payload.category,
                "timestamp": now,
                "reason": "Initial classification",
            }
        ]
        cur = conn.execute(
            """
            INSERT INTO process_parameters (
                unit_operation_id, name, category, original_classification,
                current_classification, classification_history, unit,
                operating_range, scientific_rationale, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                uo_id,
                payload.name,
                payload.category,
                payload.category,
                payload.category,
                json.dumps(history),
                payload.unit,
                payload.operating_range,
                payload.scientific_rationale,
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM process_parameters WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _row_to_param(row)
    finally:
        conn.close()


@router.patch("/api/parameters/{param_id}", response_model=ProcessParamOut)
def update_parameter(param_id: int, payload: ProcessParamUpdate):
    conn = get_connection(database.DB_PATH)
    try:
        existing = conn.execute("SELECT * FROM process_parameters WHERE id = ?", (param_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Parameter not found")
        updates = payload.model_dump(exclude_unset=True)
        reason = updates.pop("change_reason", None)
        if "current_classification" in updates:
            history = json.loads(existing["classification_history"])
            history.append(
                {
                    "classification": updates["current_classification"],
                    "timestamp": _now_iso(),
                    "reason": reason or "Classification updated",
                }
            )
            updates["classification_history"] = json.dumps(history)
        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(f"UPDATE process_parameters SET {set_clause} WHERE id = ?", (*updates.values(), param_id))
            conn.commit()
        row = conn.execute("SELECT * FROM process_parameters WHERE id = ?", (param_id,)).fetchone()
        return _row_to_param(row)
    finally:
        conn.close()


@router.delete("/api/parameters/{param_id}", status_code=204)
def delete_parameter(param_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        cur = conn.execute("DELETE FROM process_parameters WHERE id = ?", (param_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Parameter not found")
    finally:
        conn.close()


# --- Phase 2, Step 6: FMEA Risk Assessment ---
@router.get("/api/projects/{project_id}/risk-assessments", response_model=List[RiskAssessmentOut])
def list_risk_assessments(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            """
            SELECT ra.*,
                   pp.name AS parameter_name,
                   uo.name AS unit_operation_name,
                   c.attribute_name AS cqa_name
            FROM risk_assessments ra
            JOIN process_parameters pp ON pp.id = ra.process_parameter_id
            JOIN unit_operations uo ON uo.id = ra.unit_operation_id
            LEFT JOIN cqas c ON c.id = ra.cqa_id
            WHERE ra.project_id = ?
            ORDER BY ra.rpn DESC, ra.id ASC
            """,
            (project_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.post("/api/projects/{project_id}/risk-assessments", response_model=RiskAssessmentOut, status_code=201)
def create_risk_assessment(project_id: int, payload: RiskAssessmentCreate):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        rpn = payload.severity * payload.occurrence * payload.detectability
        cur = conn.execute(
            """
            INSERT INTO risk_assessments (
                project_id, unit_operation_id, process_parameter_id, cqa_id,
                severity, occurrence, detectability, rpn, uncertainty_level,
                scientific_evidence, risk_priority_decision, rationale, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                project_id,
                payload.unit_operation_id,
                payload.process_parameter_id,
                payload.cqa_id,
                payload.severity,
                payload.occurrence,
                payload.detectability,
                rpn,
                payload.uncertainty_level,
                payload.scientific_evidence,
                payload.risk_priority_decision,
                payload.rationale,
                now,
            ),
        )
        conn.commit()
        row = conn.execute(
            """
            SELECT ra.*,
                   pp.name AS parameter_name,
                   uo.name AS unit_operation_name,
                   c.attribute_name AS cqa_name
            FROM risk_assessments ra
            JOIN process_parameters pp ON pp.id = ra.process_parameter_id
            JOIN unit_operations uo ON uo.id = ra.unit_operation_id
            LEFT JOIN cqas c ON c.id = ra.cqa_id
            WHERE ra.id = ?
            """,
            (cur.lastrowid,),
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


@router.patch("/api/risk-assessments/{ra_id}", response_model=RiskAssessmentOut)
def update_risk_assessment(ra_id: int, payload: RiskAssessmentUpdate):
    conn = get_connection(database.DB_PATH)
    try:
        existing = conn.execute("SELECT * FROM risk_assessments WHERE id = ?", (ra_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Risk assessment not found")
        updates = payload.model_dump(exclude_unset=True)
        s = updates.get("severity", existing["severity"])
        o = updates.get("occurrence", existing["occurrence"])
        d = updates.get("detectability", existing["detectability"])
        updates["rpn"] = s * o * d
        set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
        conn.execute(f"UPDATE risk_assessments SET {set_clause} WHERE id = ?", (*updates.values(), ra_id))
        conn.commit()
        row = conn.execute(
            """
            SELECT ra.*,
                   pp.name AS parameter_name,
                   uo.name AS unit_operation_name,
                   c.attribute_name AS cqa_name
            FROM risk_assessments ra
            JOIN process_parameters pp ON pp.id = ra.process_parameter_id
            JOIN unit_operations uo ON uo.id = ra.unit_operation_id
            LEFT JOIN cqas c ON c.id = ra.cqa_id
            WHERE ra.id = ?
            """,
            (ra_id,),
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


@router.delete("/api/risk-assessments/{ra_id}", status_code=204)
def delete_risk_assessment(ra_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        cur = conn.execute("DELETE FROM risk_assessments WHERE id = ?", (ra_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Risk assessment not found")
    finally:
        conn.close()


# --- Phase 3: DOE Study Creation (Steps 7-12) ---
def _row_to_study(row) -> dict:
    d = dict(row)
    d["related_cqa_ids"] = json.loads(d["related_cqa_ids"])
    d["related_param_ids"] = json.loads(d["related_param_ids"])
    d["experimental_history"] = json.loads(d["experimental_history"])
    d["design_evaluation"] = json.loads(d.get("design_evaluation") or "{}")
    d["has_constraints"] = bool(d["has_constraints"])
    d["has_hard_to_change"] = bool(d["has_hard_to_change"])
    d["dataset_locked"] = bool(d.get("dataset_locked", 0))
    return d




# --- QbD CQA Suggest / Approve & Process Graph Edges ---

@router.post("/api/products/{product_id}/cqas/suggest", status_code=201)
def suggest_cqas(product_id: int, items: List[CqaCreate]):
    """Save AI-suggested CQAs with approval_history marked as 'suggested' (never auto-approved)."""
    conn = get_connection(database.DB_PATH)
    try:
        prod = conn.execute("SELECT id FROM products WHERE id = ?", (product_id,)).fetchone()
        if not prod:
            raise HTTPException(status_code=404, detail="Product not found")
        now = _now_iso()
        created = []
        for payload in items:
            history = [{"decision": "suggested", "source": "AI", "timestamp": now}]
            cur = conn.execute(
                """
                INSERT INTO cqas (
                    product_id, qtpp_id, attribute_name, quality_impact, acceptance_criteria,
                    severity, scientific_justification, source, criticality_decision,
                    approval_history, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Potential CQA', ?, ?)
                """,
                (
                    product_id,
                    payload.qtpp_id,
                    payload.attribute_name,
                    payload.quality_impact,
                    payload.acceptance_criteria,
                    payload.severity,
                    payload.scientific_justification,
                    payload.source or "AI Suggested",
                    json.dumps(history),
                    now,
                ),
            )
            row = conn.execute("SELECT * FROM cqas WHERE id = ?", (cur.lastrowid,)).fetchone()
            item = dict(row)
            item["approval_history"] = json.loads(item["approval_history"])
            item["approval_status"] = "suggested"
            created.append(item)
        conn.commit()
        return created
    finally:
        conn.close()


@router.post("/api/cqas/{cqa_id}/approve")
def approve_cqa(cqa_id: int):
    """Approve a CQA and record approval in approval_history."""
    conn = get_connection(database.DB_PATH)
    try:
        row = conn.execute("SELECT * FROM cqas WHERE id = ?", (cqa_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="CQA not found")
        history = json.loads(row["approval_history"] or "[]")
        history.append({"decision": "approved", "timestamp": _now_iso()})
        conn.execute("UPDATE cqas SET approval_history = ? WHERE id = ?", (json.dumps(history), cqa_id))
        conn.commit()
        return {"id": cqa_id, "approval_status": "approved", "approval_history": history}
    finally:
        conn.close()


@router.get("/api/projects/{project_id}/process-graph")
def get_process_graph(project_id: int):
    from sqlalchemy import select
    from app.database.base import get_session
    from app.models.qbd import ProcessEdge

    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT * FROM unit_operations WHERE project_id = ? ORDER BY sequence_order ASC",
            (project_id,),
        ).fetchall()
        nodes = [_row_to_uo(r) for r in rows]
    finally:
        conn.close()

    session = get_session()
    try:
        edges = list(
            session.scalars(select(ProcessEdge).where(ProcessEdge.project_id == project_id))
        )
        return {
            "nodes": nodes,
            "edges": [
                {
                    "id": e.id,
                    "source_uo_id": e.source_uo_id,
                    "target_uo_id": e.target_uo_id,
                    "edge_type": e.edge_type,
                    "label": e.label,
                }
                for e in edges
            ],
        }
    finally:
        session.close()


@router.put("/api/projects/{project_id}/process-graph")
def save_process_graph(project_id: int, payload: dict):
    from sqlalchemy import delete
    from app.database.base import get_session
    from app.models.qbd import ProcessEdge

    edges_in = payload.get("edges", [])
    session = get_session()
    try:
        session.execute(delete(ProcessEdge).where(ProcessEdge.project_id == project_id))
        created = []
        for e in edges_in:
            edge = ProcessEdge(
                project_id=project_id,
                source_uo_id=int(e["source_uo_id"]),
                target_uo_id=int(e["target_uo_id"]),
                edge_type=e.get("edge_type", "normal"),
                label=e.get("label", ""),
            )
            session.add(edge)
            session.flush()
            created.append(
                {
                    "id": edge.id,
                    "source_uo_id": edge.source_uo_id,
                    "target_uo_id": edge.target_uo_id,
                    "edge_type": edge.edge_type,
                    "label": edge.label,
                }
            )
        session.commit()
        return {"project_id": project_id, "edges": created}
    finally:
        session.close()


@router.post("/api/qbd/suggest-factors")
def suggest_qbd_factors(payload: dict):
    """Suggest candidate factors grounded in the QbD knowledge base + reasoning service."""
    from app.services.reasoning_service import generate_factor_recommendations

    out = generate_factor_recommendations(
        qtpp_items=payload.get("qtpp_items", []),
        cqas=payload.get("cqas", []),
        unit_operations=payload.get("unit_operations", []),
        notes=payload.get("notes", ""),
    )
    return out.model_dump()


@router.post("/api/qbd/suggestions/feedback", status_code=201)
def log_suggestion_feedback(payload: dict):
    """Log every accept, edit, and reject of a suggestion with the chemist's comment."""
    from app.services.audit_service import record_audit_log

    decision = payload.get("decision", "accepted")  # accepted | edited | rejected
    rule_id = payload.get("source", payload.get("factor", "unknown"))
    log_id = record_audit_log(
        actor=payload.get("actor", "local-user"),
        action=f"suggestion_{decision}",
        entity_type="kb_rule",
        entity_id=rule_id,
        old_value={"range": payload.get("old_range")},
        new_value={
            "factor": payload.get("factor"),
            "range": payload.get("new_range"),
            "comment": payload.get("comment", ""),
            "kb_version": payload.get("kb_version", "1.0.0"),
        },
    )
    return {"id": log_id, "decision": decision, "rule_id": rule_id}


@router.get("/api/qbd/kb-review")
def get_kb_review_summary():
    """Return KB rules ranked by how often they were rejected or edited."""
    from collections import defaultdict
    from app.services.audit_service import list_audit_logs

    counts: dict[str, dict] = defaultdict(lambda: {"rule_id": "", "rejected": 0, "edited": 0, "total_flagged": 0, "comments": []})
    for entry in list_audit_logs():
        if entry["entity_type"] != "kb_rule":
            continue
        act = entry["action"]
        if act not in ("suggestion_rejected", "suggestion_edited"):
            continue
        rid = entry["entity_id"]
        counts[rid]["rule_id"] = rid
        if act == "suggestion_rejected":
            counts[rid]["rejected"] += 1
        else:
            counts[rid]["edited"] += 1
        counts[rid]["total_flagged"] += 1
        cmt = entry["new_value"].get("comment")
        if cmt:
            counts[rid]["comments"].append(cmt)

    ranked = sorted(counts.values(), key=lambda x: x["total_flagged"], reverse=True)
    return {"rules": ranked}


@router.get("/api/projects/{project_id}/traceability")
def get_project_traceability(project_id: int):
    """Return QTPP -> CQA -> Process Parameter (CMA/CPP) -> Unit Operation traceability links."""
    conn = get_connection(database.DB_PATH)
    try:
        proj = conn.execute("SELECT id, product_id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        product_id = proj["product_id"]
        qtpps = {r["id"]: dict(r) for r in conn.execute("SELECT * FROM ds_qtpp_items WHERE product_id = ?", (product_id,)).fetchall()}
        cqas = [dict(r) for r in conn.execute("SELECT * FROM cqas WHERE product_id = ?", (product_id,)).fetchall()]
        uos = {r["id"]: dict(r) for r in conn.execute("SELECT * FROM unit_operations WHERE project_id = ?", (project_id,)).fetchall()}
        risks = [dict(r) for r in conn.execute("SELECT * FROM risk_assessments WHERE project_id = ?", (project_id,)).fetchall()]

        params_by_id = {}
        for uo_id in uos:
            for p in conn.execute("SELECT * FROM process_parameters WHERE unit_operation_id = ?", (uo_id,)).fetchall():
                params_by_id[p["id"]] = dict(p)

        links = []
        for r in risks:
            cqa = next((c for c in cqas if c["id"] == r.get("cqa_id")), None)
            qtpp = qtpps.get(cqa["qtpp_id"]) if cqa and cqa.get("qtpp_id") else None
            param = params_by_id.get(r["process_parameter_id"])
            uo = uos.get(r["unit_operation_id"])
            links.append(
                {
                    "qtpp": qtpp["quality_attribute"] if qtpp else None,
                    "cqa": cqa["attribute_name"] if cqa else None,
                    "factor": param["name"] if param else None,
                    "operation": uo["name"] if uo else None,
                    "severity": r["severity"],
                    "occurrence": r["occurrence"],
                    "detectability": r["detectability"],
                    "rpn_aid": r["rpn"],
                    "risk_control_decision": r["risk_priority_decision"],
                }
            )
        return {"project_id": project_id, "traceability": links}
    finally:
        conn.close()
