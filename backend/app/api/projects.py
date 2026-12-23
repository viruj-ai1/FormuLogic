import csv
import io
import json
import random
from typing import List

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from app.core.constants import (
    DEFAULT_PROJECT_DOSAGE_FORM,
    DEFAULT_PROJECT_SCALE,
    DEFAULT_PROJECT_VERSION,
)
from app.core.utils import now_iso as _now_iso
from stats_engine import compute_model_diagnostics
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

@router.get("/api/products/{product_id}/projects")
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
        cqa_count = conn.execute(
            "SELECT COUNT(*) AS cnt FROM cqas WHERE product_id = ?", (product_id,)
        ).fetchone()["cnt"]

        result = []
        for r in rows:
            d = dict(r)
            d["process_flow_approved"] = bool(d["process_flow_approved"])
            d["cqa_count"] = cqa_count
            pid = d["id"]
            studies = conn.execute(
                "SELECT id, selected_design FROM doe_studies WHERE project_id = ?", (pid,)
            ).fetchall()
            d["doe_study_count"] = len(studies)
            best_steps = 0
            best_step_name = None
            best_desirability = None
            step_names = [
                "Step 8 · Factors",
                "Step 9 · Responses",
                "Step 10 · Plan & Design",
                "Step 11 · Matrix",
                "Step 12 · Execution",
                "Step 13 · Analysis",
                "Step 14 · Optimize",
            ]
            for st in studies:
                sid = st["id"]
                has_f = conn.execute("SELECT 1 FROM doe_factors WHERE study_id = ? LIMIT 1", (sid,)).fetchone() is not None
                has_r = conn.execute("SELECT 1 FROM doe_responses WHERE study_id = ? LIMIT 1", (sid,)).fetchone() is not None
                has_d = bool(st["selected_design"])
                has_m = conn.execute("SELECT 1 FROM doe_runs WHERE study_id = ? LIMIT 1", (sid,)).fetchone() is not None
                has_e = conn.execute("SELECT 1 FROM doe_runs WHERE study_id = ? AND run_status = 'Completed' LIMIT 1", (sid,)).fetchone() is not None
                has_a = conn.execute("SELECT 1 FROM doe_analyses WHERE study_id = ? LIMIT 1", (sid,)).fetchone() is not None
                try:
                    opt_row = conn.execute(
                        "SELECT results_json FROM optimization_results WHERE study_id = ? ORDER BY id DESC LIMIT 1",
                        (sid,),
                    ).fetchone()
                except Exception:
                    opt_row = None
                has_o = opt_row is not None
                if opt_row and opt_row["results_json"]:
                    try:
                        opt_data = json.loads(opt_row["results_json"])
                        des = opt_data.get("overall_desirability")
                        if isinstance(des, (int, float)):
                            best_desirability = max(best_desirability, float(des)) if best_desirability is not None else float(des)
                    except (TypeError, ValueError):
                        pass
                flags = [has_f, has_r, has_d, has_m, has_e, has_a, has_o]
                completed = sum(1 for f in flags if f)
                if completed >= best_steps:
                    best_steps = completed
                    next_idx = next((i for i, f in enumerate(flags) if not f), 6)
                    best_step_name = step_names[next_idx]
            d["doe_steps_completed"] = best_steps
            d["doe_current_step"] = best_step_name
            d["overall_desirability"] = round(best_desirability, 3) if best_desirability is not None else None
            d["updated_at"] = d.get("updated_at") or d.get("created_at")
            result.append(d)
        return result
    finally:
        conn.close()


@router.get("/api/products/{product_id}/insights")
def get_product_insights(product_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        prod = conn.execute("SELECT id, name FROM products WHERE id = ?", (product_id,)).fetchone()
        if not prod:
            raise HTTPException(status_code=404, detail="Product not found")

        pr = conn.execute(
            "SELECT * FROM projects WHERE product_id = ? ORDER BY id DESC LIMIT 1",
            (product_id,),
        ).fetchone()
        if not pr:
            return {"project": None}

        pid = pr["id"]
        def _safe_count(sql, params):
            try:
                return conn.execute(sql, params).fetchone()["c"]
            except Exception:
                return 0
        qtpp_cnt = _safe_count("SELECT COUNT(*) AS c FROM qtpp_elements WHERE product_id = ?", (product_id,))
        cqa_cnt = _safe_count("SELECT COUNT(*) AS c FROM cqas WHERE product_id = ?", (product_id,))
        risk_cnt = _safe_count("SELECT COUNT(*) AS c FROM risk_assessments WHERE project_id = ?", (pid,))
        studies = conn.execute("SELECT * FROM doe_studies WHERE project_id = ? ORDER BY id DESC", (pid,)).fetchall()
        latest_study = studies[0] if studies else None

        has_design = bool(latest_study and latest_study["selected_design"])
        has_runs = False
        has_completed_runs = False
        has_analyses = False
        has_opt = False
        models_out = []
        flags = []

        if latest_study:
            sid = latest_study["id"]
            runs_raw = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (sid,)).fetchall()
            has_runs = len(runs_raw) > 0
            has_completed_runs = any(r["run_status"] == "Completed" for r in runs_raw)
            has_analyses = conn.execute("SELECT 1 FROM doe_analyses WHERE study_id = ? LIMIT 1", (sid,)).fetchone() is not None
            try:
                opt_row = conn.execute("SELECT results_json FROM optimization_results WHERE study_id = ? ORDER BY id DESC LIMIT 1", (sid,)).fetchone()
            except Exception:
                opt_row = None
            has_opt = opt_row is not None

            if has_completed_runs:
                factors = conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (sid,)).fetchall()
                responses = conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (sid,)).fetchall()
                model_row = conn.execute("SELECT * FROM doe_models WHERE study_id = ?", (sid,)).fetchone()
                factor_codes = [f["code"] for f in factors]
                runs = [
                    {
                        "run_identifier": r["run_identifier"],
                        "run_order": r["run_order"],
                        "is_center_point": bool(r["is_center_point"]),
                        "coded_values": json.loads(r["coded_values"] or "{}"),
                        "response_values": json.loads(r["response_values"] or "{}"),
                        "run_status": r["run_status"],
                    }
                    for r in runs_raw
                ]
                main_eff = bool(model_row["main_effects"]) if model_row else True
                two_fi = bool(model_row["two_factor_interactions"]) if model_row else True
                quad = bool(model_row["quadratic_effects"]) if model_row else False

                any_perfect = False
                any_gap = False
                any_zero_pe = False
                for resp in responses:
                    diag = compute_model_diagnostics(
                        runs=runs,
                        factor_codes=factor_codes,
                        response_meta=dict(resp),
                        main_effects=main_eff,
                        two_factor_interactions=two_fi,
                        quadratic_effects=quad,
                    )
                    fit = diag["fit"]
                    r2 = fit.get("r2")
                    adj_r2 = fit.get("adj_r2")
                    pred_r2 = fit.get("pred_r2")
                    rmse = fit.get("rmse")
                    if r2 is None:
                        continue
                    perfect_fit = (r2 >= 0.9999) or (rmse is not None and rmse <= 1e-6)
                    gap = (adj_r2 - pred_r2) if (adj_r2 is not None and pred_r2 is not None) else None
                    if perfect_fit:
                        any_perfect = True
                    if gap is not None and gap > 0.20:
                        any_gap = True
                    if any("Zero pure error" in w for w in diag["warnings"]):
                        any_zero_pe = True

                    from stats_engine import validate_model as _validate_model

                    val_res = _validate_model(diag)
                    verdict = val_res["verdict"]

                    models_out.append({
                        "code": resp["code"],
                        "name": resp["name"],
                        "r2": r2,
                        "adj_r2": adj_r2,
                        "pred_r2": pred_r2,
                        "adequate_precision": fit.get("adequate_precision"),
                        "rmse": rmse,
                        "perfect_fit": perfect_fit,
                        "verdict": verdict,
                        "checks": val_res["checks"],
                    })

                if opt_row and opt_row["results_json"]:
                    try:
                        opt_data = json.loads(opt_row["results_json"])
                        preds = opt_data.get("predicted_responses") or {}
                        for resp in responses:
                            pval = preds.get(resp["code"])
                            if pval is not None:
                                if (resp["lower_spec"] is not None and pval < resp["lower_spec"]) or (
                                    resp["upper_spec"] is not None and pval > resp["upper_spec"]
                                ):
                                    flags.append({
                                        "severity": "error",
                                        "message": f"Optimum {resp['name']} ({pval}) is outside specification",
                                        "route": f"/doe-studies?productId={product_id}&projectId={pid}",
                                    })
                                    break
                    except (TypeError, ValueError):
                        pass

                if any_gap:
                    flags.append({
                        "severity": "warning",
                        "message": "Large Adj R² − Pred R² gap (> 0.20) suggests overfitting",
                        "route": f"/doe-studies?productId={product_id}&projectId={pid}",
                    })
                if any_perfect:
                    flags.append({
                        "severity": "warning",
                        "message": "Perfect fit detected (R² ≥ 0.9999 or RMSE ≈ 0) — check raw lab data",
                        "route": f"/doe-studies?productId={product_id}&projectId={pid}",
                    })
                if any_zero_pe:
                    flags.append({
                        "severity": "warning",
                        "message": "Zero pure error degrees of freedom; Lack of Fit cannot be tested",
                        "route": f"/doe-studies?productId={product_id}&projectId={pid}",
                    })

        if not pr["process_flow_approved"]:
            flags.append({
                "severity": "info",
                "message": "Process flow is still in Draft and waiting for approval",
                "route": f"/process-flow?productId={product_id}&projectId={pid}",
            })

        readiness = [
            {"key": "qtpp", "label": "QTPP defined", "status": "done" if qtpp_cnt > 0 else "not_started", "route": f"/qtpp-cqas?productId={product_id}&projectId={pid}"},
            {"key": "cqa", "label": "CQAs derived", "status": "done" if cqa_cnt > 0 else "not_started", "route": f"/qtpp-cqas?productId={product_id}&projectId={pid}"},
            {"key": "risk", "label": "Risk assessment completed", "status": "done" if risk_cnt > 0 else "not_started", "route": f"/risk?productId={product_id}&projectId={pid}"},
            {"key": "doe_design", "label": "DOE designed", "status": "done" if has_design else ("in_progress" if latest_study else "not_started"), "route": f"/doe-studies?productId={product_id}&projectId={pid}"},
            {"key": "runs", "label": "Runs executed", "status": "done" if has_completed_runs else ("in_progress" if has_runs else "not_started"), "route": f"/doe-studies?productId={product_id}&projectId={pid}"},
            {"key": "model", "label": "Model validated", "status": "done" if (has_analyses or len(models_out) > 0) else "not_started", "route": f"/doe-studies?productId={product_id}&projectId={pid}"},
            {"key": "optimum", "label": "Optimum found", "status": "done" if has_opt else "not_started", "route": f"/doe-studies?productId={product_id}&projectId={pid}"},
        ]

        return {
            "project": {"id": pid, "name": pr["name"]},
            "readiness": readiness,
            "models": models_out,
            "flags": flags[:3],
        }
    finally:
        conn.close()


@router.get("/api/products/{product_id}/activity")
def get_product_activity(product_id: int, limit: int = 8):
    conn = get_connection(database.DB_PATH)
    try:
        try:
            rows = conn.execute(
                """
                SELECT id, entity_type, entity_id, action, actor, details, created_at
                FROM audit_logs
                ORDER BY id DESC
                LIMIT ?
                """,
                (max(1, min(limit, 20)),),
            ).fetchall()
            return [dict(r) for r in rows]
        except Exception:
            return []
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
                payload.dosage_form if payload.dosage_form is not None else DEFAULT_PROJECT_DOSAGE_FORM,
                payload.scale or DEFAULT_PROJECT_SCALE,
                payload.owner,
                payload.version or DEFAULT_PROJECT_VERSION,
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
