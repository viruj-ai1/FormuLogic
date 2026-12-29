import csv
import io
import json
import random
from typing import List

from fastapi import APIRouter, File, HTTPException, UploadFile
from app.api.qbd import _row_to_study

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
from stats_engine import compute_model_diagnostics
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


@router.get("/api/doe/templates")
def list_doe_templates():
    """Return available DoE study creation templates."""
    from scientific_engine.biocatalysis import BIOCATALYSIS_TEMPLATE

    return [
        {
            "id": "generic",
            "name": "Generic",
            "description": "Start with a blank DoE study and add custom factors and responses.",
            "factors": [],
            "responses": [],
        },
        BIOCATALYSIS_TEMPLATE,
    ]


@router.post("/api/doe/biocatalysis-metrics")
def calculate_biocatalysis_metrics(payload: dict):
    """Auto-calculate STY, TTN, PMI, and E-factor from raw experimental inputs."""
    from scientific_engine.biocatalysis import compute_biocatalysis_metrics

    try:
        return compute_biocatalysis_metrics(
            product_mass_g=payload.get("product_mass_g"),
            volume_l=payload.get("volume_l"),
            time_h=payload.get("time_h"),
            product_moles=payload.get("product_moles"),
            enzyme_moles=payload.get("enzyme_moles"),
            total_input_mass_kg=payload.get("total_input_mass_kg"),
            product_mass_kg=payload.get("product_mass_kg"),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/api/projects/{project_id}/doe-studies", response_model=List[DoeStudyOut])
def list_doe_studies(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT * FROM doe_studies WHERE project_id = ? ORDER BY id DESC",
            (project_id,),
        ).fetchall()
        return [_row_to_study(r) for r in rows]
    finally:
        conn.close()


@router.post("/api/projects/{project_id}/doe-studies", response_model=DoeStudyOut, status_code=201)
def create_doe_study(project_id: int, payload: DoeStudyCreate):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        history = [{"event": "Study created", "objective": payload.objective, "timestamp": now}]
        cur = conn.execute(
            """
            INSERT INTO doe_studies (
                project_id, unit_operation_id, name, objective, related_cqa_ids,
                related_param_ids, version, status, factor_type_summary, run_budget,
                replicates, center_points, has_constraints, has_hard_to_change,
                selected_design, experimental_history, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?, ?, ?, ?, ?, '', ?, ?)
            """,
            (
                project_id,
                payload.unit_operation_id,
                payload.name,
                payload.objective,
                json.dumps(payload.related_cqa_ids),
                json.dumps(payload.related_param_ids),
                payload.version,
                payload.factor_type_summary,
                payload.run_budget,
                payload.replicates,
                payload.center_points,
                int(payload.has_constraints),
                int(payload.has_hard_to_change),
                json.dumps(history),
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _row_to_study(row)
    finally:
        conn.close()


@router.patch("/api/doe-studies/{study_id}", response_model=DoeStudyOut)
def update_doe_study(study_id: int, payload: DoeStudyUpdate):
    conn = get_connection(database.DB_PATH)
    try:
        existing = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="DOE study not found")
        updates = payload.model_dump(exclude_unset=True)
        for bfield in ("has_constraints", "has_hard_to_change"):
            if bfield in updates:
                updates[bfield] = int(bool(updates[bfield]))
        if "selected_design" in updates and updates["selected_design"]:
            history = json.loads(existing["experimental_history"])
            history.append(
                {
                    "event": f"Selected design: {updates['selected_design']}",
                    "timestamp": _now_iso(),
                }
            )
            updates["experimental_history"] = json.dumps(history)
        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(f"UPDATE doe_studies SET {set_clause} WHERE id = ?", (*updates.values(), study_id))
            conn.commit()
        row = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        return _row_to_study(row)
    finally:
        conn.close()


# --- Phase 6: Statistical Analysis Engine (Steps 20-26) ---
@router.post("/api/doe-studies/{study_id}/analyze")
def analyze_doe_study(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
        runs_raw = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()
        if not factors or not runs_raw:
            raise HTTPException(status_code=400, detail="Factors and runs are required for analysis")

        factor_codes = [f["code"] for f in factors]
        runs = [_row_to_run(r) for r in runs_raw]
        response_code = payload.get("response_code")
        transformation = payload.get("transformation", "None")
        main_eff = bool(payload.get("main_effects", True))
        two_fi = bool(payload.get("two_factor_interactions", True))
        quad = bool(payload.get("quadratic_effects", False))

        try:
            res = run_statistical_analysis(
                runs=runs,
                factor_codes=factor_codes,
                response_code=response_code,
                main_effects=main_eff,
                two_factor_interactions=two_fi,
                quadratic_effects=quad,
                transformation=transformation,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        max_ver = conn.execute(
            "SELECT COALESCE(MAX(version), 0) AS mv FROM doe_analyses WHERE study_id = ? AND response_code = ?",
            (study_id, response_code),
        ).fetchone()["mv"]
        new_ver = max_ver + 1
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO doe_analyses (
                study_id, response_code, version, transformation, model_config,
                results_json, adequacy_decision, adequacy_notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'Requires further investigation', '', ?)
            """,
            (
                study_id,
                response_code,
                new_ver,
                transformation,
                json.dumps({"main_effects": main_eff, "two_factor_interactions": two_fi, "quadratic_effects": quad}),
                json.dumps(res),
                now,
            ),
        )
        conn.commit()
        return {
            "id": cur.lastrowid,
            "study_id": study_id,
            "response_code": response_code,
            "version": new_ver,
            "transformation": transformation,
            "adequacy_decision": "Requires further investigation",
            "adequacy_notes": "",
            "results": res,
        }
    finally:
        conn.close()


@router.get("/api/doe-studies/{study_id}/analyses")
def list_doe_analyses(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT * FROM doe_analyses WHERE study_id = ? ORDER BY id DESC",
            (study_id,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["model_config"] = json.loads(d["model_config"])
            d["results"] = json.loads(d["results_json"])
            del d["results_json"]
            out.append(d)
        return out
    finally:
        conn.close()


@router.patch("/api/doe-analyses/{analysis_id}/adequacy")
def update_analysis_adequacy(analysis_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        decision = payload.get("adequacy_decision", "Requires further investigation")
        notes = payload.get("adequacy_notes", "")
        cur = conn.execute(
            "UPDATE doe_analyses SET adequacy_decision = ?, adequacy_notes = ? WHERE id = ?",
            (decision, notes, analysis_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Analysis not found")
        return {"id": analysis_id, "adequacy_decision": decision, "adequacy_notes": notes}
    finally:
        conn.close()


# --- Phase 7: Prediction, Optimization, Design Space & Robustness (Steps 27-30) ---
def _get_latest_models(conn, study_id: int) -> dict:
    rows = conn.execute(
        "SELECT response_code, results_json FROM doe_analyses WHERE study_id = ? ORDER BY id DESC",
        (study_id,),
    ).fetchall()
    models = {}
    for r in rows:
        rc = r["response_code"]
        if rc not in models:
            res = json.loads(r["results_json"])
            models[rc] = {c["term"]: c["estimate"] for c in res.get("coefficients", [])}
    return models


@router.post("/api/doe-studies/{study_id}/predict")
def predict_responses(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        coded_settings = payload.get("coded_settings", {})
        factor_codes = [f["code"] for f in factors]
        vec = [float(coded_settings.get(c, 0.0)) for c in factor_codes]
        preds = {rc: round(_eval_model_row(vec, factor_codes, cmap), 4) for rc, cmap in models.items()}
        return {"predictions": preds}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/optimize")
def optimize_study(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        factor_codes = [f["code"] for f in factors]
        runs_raw = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()
        runs = []
        for r in runs_raw:
            d = dict(r)
            d["coded_values"] = json.loads(d.get("coded_values") or "{}")
            d["response_values"] = json.loads(d.get("response_values") or "{}")
            runs.append(d)
        m_cfg = conn.execute("SELECT * FROM doe_models WHERE study_id = ? ORDER BY id DESC LIMIT 1", (study_id,)).fetchone()
        main_eff = bool(m_cfg["main_effects"]) if m_cfg else True
        two_fi = bool(m_cfg["two_factor_interactions"]) if m_cfg else True
        quad_eff = bool(m_cfg["quadratic_effects"]) if m_cfg else False

        models: dict[str, dict[str, float]] = {}
        if runs and factor_codes:
            for resp in responses:
                rc = resp["code"]
                try:
                    analysis = run_statistical_analysis(
                        runs=runs,
                        factor_codes=factor_codes,
                        response_code=rc,
                        main_effects=main_eff,
                        two_factor_interactions=two_fi,
                        quadratic_effects=quad_eff,
                    )
                    models[rc] = {c["term"]: c["estimate"] for c in analysis.get("coefficients", [])}
                except Exception:
                    pass
        if not models:
            models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        return optimize_desirability(factors, responses, models)
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/design-space")
def compute_design_space(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models or len(factors) < 2:
            raise HTTPException(status_code=400, detail="Need >= 2 factors and a fitted model")

        factor_codes = [f["code"] for f in factors]
        fx = payload.get("factor_x", factor_codes[0])
        fy = payload.get("factor_y", factor_codes[1])
        ix = factor_codes.index(fx)
        iy = factor_codes.index(fy)

        grid_vals = [-1.0 + 0.1 * i for i in range(21)]
        cells = []
        for gx in grid_vals:
            for gy in grid_vals:
                vec = [0.0] * len(factor_codes)
                vec[ix] = gx
                vec[iy] = gy
                feasible = True
                for resp in responses:
                    rc = resp["code"]
                    if rc not in models:
                        continue
                    y_val = _eval_model_row(vec, factor_codes, models[rc])
                    if resp["lower_spec"] is not None and y_val < resp["lower_spec"]:
                        feasible = False
                    if resp["upper_spec"] is not None and y_val > resp["upper_spec"]:
                        feasible = False
                cells.append({"x": round(gx, 2), "y": round(gy, 2), "feasible": feasible})
        return {"factor_x": fx, "factor_y": fy, "cells": cells}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/robustness")
def simulate_robustness(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        return run_monte_carlo_robustness(
            factors=factors,
            responses=responses,
            models_by_resp=models,
            setpoint_coded=payload.get("setpoint_coded", {}),
            sigmas_coded=payload.get("sigmas_coded", {}),
            n_sim=int(payload.get("simulations", 5000)),
        )
    finally:
        conn.close()


# --- Phase 8: Verification, Control Strategy & Final Report (Steps 31-33) ---
@router.get("/api/doe-studies/{study_id}/confirmations")
def list_confirmations(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute("SELECT * FROM confirmation_runs WHERE study_id = ? ORDER BY id DESC", (study_id,)).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            for jf in ("factor_settings", "predicted_responses", "observed_responses", "prediction_errors"):
                d[jf] = json.loads(d[jf] or "{}")
            out.append(d)
        return out
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/confirmations", status_code=201)
def create_confirmation(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        pred = payload.get("predicted_responses", {})
        obs = payload.get("observed_responses", {})
        errors = {}
        for k, p_val in pred.items():
            if k in obs and obs[k] is not None and p_val is not None:
                err = round(float(obs[k]) - float(p_val), 4)
                pct = round(100.0 * err / max(1e-9, abs(float(p_val))), 2)
                errors[k] = {"abs_error": err, "pct_error": pct}
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO confirmation_runs (
                study_id, run_type, factor_settings, predicted_responses,
                observed_responses, prediction_errors, status, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                study_id,
                payload.get("run_type", "Predicted Optimum"),
                json.dumps(payload.get("factor_settings", {})),
                json.dumps(pred),
                json.dumps(obs),
                json.dumps(errors),
                "Verified" if obs else "Planned",
                payload.get("notes", ""),
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM confirmation_runs WHERE id = ?", (cur.lastrowid,)).fetchone()
        d = dict(row)
        for jf in ("factor_settings", "predicted_responses", "observed_responses", "prediction_errors"):
            d[jf] = json.loads(d[jf] or "{}")
        return d
    finally:
        conn.close()


@router.get("/api/projects/{project_id}/control-strategy")
def get_control_strategy(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        row = conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone()
        if not row:
            return {
                "project_id": project_id,
                "material_controls": "",
                "cpp_operating_ranges": "",
                "in_process_controls": "",
                "finished_api_specs": "",
                "analytical_monitoring": "",
                "process_monitoring": "",
                "approval_status": "Draft",
                "approved_by": "",
            }
        return dict(row)
    finally:
        conn.close()


@router.put("/api/projects/{project_id}/control-strategy")
def upsert_control_strategy(project_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        conn.execute(
            """
            INSERT INTO control_strategies (
                project_id, material_controls, cpp_operating_ranges, in_process_controls,
                finished_api_specs, analytical_monitoring, process_monitoring,
                approval_status, approved_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(project_id) DO UPDATE SET
                material_controls = excluded.material_controls,
                cpp_operating_ranges = excluded.cpp_operating_ranges,
                in_process_controls = excluded.in_process_controls,
                finished_api_specs = excluded.finished_api_specs,
                analytical_monitoring = excluded.analytical_monitoring,
                process_monitoring = excluded.process_monitoring,
                approval_status = excluded.approval_status,
                approved_by = excluded.approved_by
            """,
            (
                project_id,
                payload.get("material_controls", ""),
                payload.get("cpp_operating_ranges", ""),
                payload.get("in_process_controls", ""),
                payload.get("finished_api_specs", ""),
                payload.get("analytical_monitoring", ""),
                payload.get("process_monitoring", ""),
                payload.get("approval_status", "Draft"),
                payload.get("approved_by", ""),
                now,
            ),
        )
        conn.commit()
        return dict(conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone())
    finally:
        conn.close()


@router.get("/api/projects/{project_id}/report")
def generate_development_report(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        prod = conn.execute("SELECT * FROM products WHERE id = ?", (proj["product_id"],)).fetchone()
        qtpps = [dict(r) for r in conn.execute("SELECT * FROM ds_qtpp_items WHERE product_id = ?", (proj["product_id"],)).fetchall()]
        cqas = [dict(r) for r in conn.execute("SELECT * FROM cqas WHERE product_id = ?", (proj["product_id"],)).fetchall()]
        uos = [dict(r) for r in conn.execute("SELECT * FROM unit_operations WHERE project_id = ? ORDER BY sequence_order", (project_id,)).fetchall()]
        risks = [dict(r) for r in conn.execute("SELECT * FROM risk_assessments WHERE project_id = ?", (project_id,)).fetchall()]
        studies = [_row_to_study(r) for r in conn.execute("SELECT * FROM doe_studies WHERE project_id = ?", (project_id,)).fetchall()]
        cs_row = conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone()

        return {
            "generated_at": _now_iso(),
            "regulatory_alignment": "ICH Q8(R2), Q9(R1), Q11 (CTD 3.2.S.2.2 - 3.2.S.2.6)",
            "product": dict(prod) if prod else {},
            "project": dict(proj),
            "qtpp": qtpps,
            "cqas": cqas,
            "unit_operations": uos,
            "risk_assessments": risks,
            "doe_studies": studies,
            "control_strategy": dict(cs_row) if cs_row else {},
        }
    finally:
        conn.close()


# --- Phase 5: Experimental Execution, Validation & Dataset Locking (Steps 17-19) ---
@router.put("/api/doe-studies/{study_id}/save-values")
def save_study_values(study_id: int, payload: dict):
    """Validate and atomically save batch response/observation edits for a study."""
    import hashlib
    import math

    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="Study not found")

        responses = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC",
                (study_id,),
            ).fetchall()
        ]
        resp_by_code = {r["code"]: r for r in responses}
        runs_by_id = {
            r["id"]: dict(r)
            for r in conn.execute(
                "SELECT * FROM doe_runs WHERE study_id = ?",
                (study_id,),
            ).fetchall()
        }

        updates = payload.get("updates") or []
        if not isinstance(updates, list):
            raise HTTPException(status_code=400, detail="updates must be a list")

        cell_errors = []
        validated_updates = []

        for item in updates:
            run_id = item.get("run_id")
            if run_id not in runs_by_id:
                cell_errors.append({"run_id": run_id, "field": "run_id", "message": "Run not found in this study"})
                continue

            run_row = runs_by_id[run_id]
            current_resp = json.loads(run_row["response_values"] or "{}")
            new_resp_patch = item.get("response_values")
            merged_resp = dict(current_resp)

            if isinstance(new_resp_patch, dict):
                for code, raw_val in new_resp_patch.items():
                    if code not in resp_by_code:
                        continue
                    unit = (resp_by_code[code].get("unit") or "").strip().lower()
                    if raw_val is None or (isinstance(raw_val, str) and raw_val.strip() == ""):
                        cell_errors.append({
                            "run_id": run_id,
                            "code": code,
                            "message": f"{run_row['run_identifier']} {code}: value cannot be empty",
                        })
                        continue
                    try:
                        num = float(raw_val)
                    except (TypeError, ValueError):
                        cell_errors.append({
                            "run_id": run_id,
                            "code": code,
                            "message": f"{run_row['run_identifier']} {code}: must be a number",
                        })
                        continue
                    if not math.isfinite(num):
                        cell_errors.append({
                            "run_id": run_id,
                            "code": code,
                            "message": f"{run_row['run_identifier']} {code}: invalid number",
                        })
                        continue
                    if "%" in unit and (num < 0.0 or num > 100.0):
                        cell_errors.append({
                            "run_id": run_id,
                            "code": code,
                            "message": f"{run_row['run_identifier']} {code}: percentage must be between 0 and 100",
                        })
                        continue
                    if "ppm" in unit and num < 0.0:
                        cell_errors.append({
                            "run_id": run_id,
                            "code": code,
                            "message": f"{run_row['run_identifier']} {code}: value must be >= 0",
                        })
                        continue
                    merged_resp[code] = num

            validated_updates.append((
                run_id,
                merged_resp if isinstance(new_resp_patch, dict) else None,
                item.get("observations") if "observations" in item else None,
            ))

        if cell_errors:
            raise HTTPException(
                status_code=400,
                detail={"message": "Validation failed", "cell_errors": cell_errors},
            )

        for run_id, merged_resp, obs in validated_updates:
            if merged_resp is not None and obs is not None:
                conn.execute(
                    "UPDATE doe_runs SET response_values = ?, observations = ? WHERE id = ?",
                    (json.dumps(merged_resp), str(obs), run_id),
                )
            elif merged_resp is not None:
                conn.execute(
                    "UPDATE doe_runs SET response_values = ? WHERE id = ?",
                    (json.dumps(merged_resp), run_id),
                )
            elif obs is not None:
                conn.execute(
                    "UPDATE doe_runs SET observations = ? WHERE id = ?",
                    (str(obs), run_id),
                )

        conn.commit()

        # Compute completion count & SHA-256 hash strictly from saved DB records
        all_runs = conn.execute(
            "SELECT id, response_values FROM doe_runs WHERE study_id = ? ORDER BY id ASC",
            (study_id,),
        ).fetchall()
        resp_codes = [r["code"] for r in responses]
        completed_runs = 0
        hash_payload = []
        for r in all_runs:
            rv = json.loads(r["response_values"] or "{}")
            hash_payload.append({"id": r["id"], "rv": {k: rv.get(k) for k in sorted(resp_codes)}})
            if resp_codes and all(rv.get(k) is not None and rv.get(k) != "" for k in resp_codes):
                completed_runs += 1

        data_hash = hashlib.sha256(
            json.dumps(hash_payload, sort_keys=True).encode("utf-8")
        ).hexdigest()[:12]
        saved_at = _now_iso()
        return {
            "saved_at": saved_at,
            "data_hash": data_hash,
            "completed_runs": completed_runs,
            "total_runs": len(all_runs),
        }
    finally:
        conn.close()


@router.patch("/api/doe-runs/{run_id}", response_model=DoeRunOut)
def update_doe_run(run_id: int, payload: DoeRunUpdate):
    conn = get_connection(database.DB_PATH)
    try:
        existing = conn.execute("SELECT * FROM doe_runs WHERE id = ?", (run_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Run not found")
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (existing["study_id"],)).fetchone()
        is_locked = bool(study and study["dataset_locked"])

        updates = payload.model_dump(exclude_unset=True)
        changed_by = updates.pop("changed_by", None) or "Scientist"
        change_reason = updates.pop("change_reason", None) or ""

        audit_log = json.loads(existing["audit_log"] or "[]")
        if is_locked and "response_values" in updates:
            if not change_reason.strip():
                raise HTTPException(
                    status_code=400,
                    detail="Dataset is locked. Provide a reason for modifying response values.",
                )
            prev_resp = json.loads(existing["response_values"] or "{}")
            audit_log.append(
                {
                    "field": "response_values",
                    "previous_value": prev_resp,
                    "updated_value": updates["response_values"],
                    "changed_by": changed_by,
                    "timestamp": _now_iso(),
                    "reason": change_reason,
                }
            )
            updates["audit_log"] = json.dumps(audit_log)

        for jfield in ("response_values", "actual_operating_conditions"):
            if jfield in updates:
                updates[jfield] = json.dumps(updates[jfield])
        if "outlier_flag" in updates:
            updates["outlier_flag"] = int(bool(updates["outlier_flag"]))

        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(f"UPDATE doe_runs SET {set_clause} WHERE id = ?", (*updates.values(), run_id))
            conn.commit()
        row = conn.execute("SELECT * FROM doe_runs WHERE id = ?", (run_id,)).fetchone()
        return _row_to_run(row)
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/validate-data")
def validate_doe_data(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        factors = conn.execute("SELECT * FROM doe_factors WHERE study_id = ?", (study_id,)).fetchall()
        responses = conn.execute("SELECT * FROM doe_responses WHERE study_id = ?", (study_id,)).fetchall()
        runs = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()

        issues = []
        seen_ids = set()
        for run in runs:
            rid = run["run_identifier"]
            if rid in seen_ids:
                issues.append({"run_id": rid, "severity": "Error", "message": "Duplicate Run ID"})
            seen_ids.add(rid)

            if run["run_status"] == "Failed / Aborted":
                issues.append({"run_id": rid, "severity": "Warning", "message": "Run marked Failed / Aborted"})

            if not (run["batch_id"] or "").strip() or not (run["operator"] or "").strip():
                issues.append({"run_id": rid, "severity": "Warning", "message": "Missing batch_id or operator metadata"})

            resp_vals = json.loads(run["response_values"] or "{}")
            for r in responses:
                val = resp_vals.get(r["code"])
                if val is None or val == "":
                    issues.append({"run_id": rid, "severity": "Error", "message": f"Missing response {r['code']}"})
                else:
                    try:
                        float(val)
                    except (TypeError, ValueError):
                        issues.append({"run_id": rid, "severity": "Error", "message": f"Invalid numeric value for {r['code']}"})

            actual_cond = json.loads(run["actual_operating_conditions"] or "{}")
            for f in factors:
                if f["code"] in actual_cond and f["low_level"] is not None and f["high_level"] is not None:
                    try:
                        v = float(actual_cond[f["code"]])
                        if v < f["low_level"] or v > f["high_level"]:
                            issues.append(
                                {
                                    "run_id": rid,
                                    "severity": "Warning",
                                    "message": f"{f['code']} actual ({v}) outside [{f['low_level']}, {f['high_level']}]",
                                }
                            )
                    except (TypeError, ValueError):
                        pass

        return {
            "valid": not any(i["severity"] == "Error" for i in issues),
            "issue_count": len(issues),
            "issues": issues,
        }
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/lock-dataset", response_model=DoeStudyOut)
def lock_doe_dataset(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DOE study not found")
        history = json.loads(study["experimental_history"])
        history.append({"event": f"Dataset locked (v{study['dataset_version']})", "timestamp": _now_iso()})
        conn.execute(
            """
            UPDATE doe_studies
            SET dataset_locked = 1, status = 'Dataset Locked', experimental_history = ?
            WHERE id = ?
            """,
            (json.dumps(history), study_id),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        return _row_to_study(row)
    finally:
        conn.close()


# --- Phase 6: Statistical Analysis Engine (Steps 20-26) ---
@router.post("/api/doe-studies/{study_id}/analyze")
def analyze_doe_study(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
        runs_raw = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()
        if not factors or not runs_raw:
            raise HTTPException(status_code=400, detail="Factors and runs are required for analysis")

        factor_codes = [f["code"] for f in factors]
        runs = [_row_to_run(r) for r in runs_raw]
        response_code = payload.get("response_code")
        transformation = payload.get("transformation", "None")
        main_eff = bool(payload.get("main_effects", True))
        two_fi = bool(payload.get("two_factor_interactions", True))
        quad = bool(payload.get("quadratic_effects", False))

        try:
            res = run_statistical_analysis(
                runs=runs,
                factor_codes=factor_codes,
                response_code=response_code,
                main_effects=main_eff,
                two_factor_interactions=two_fi,
                quadratic_effects=quad,
                transformation=transformation,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        max_ver = conn.execute(
            "SELECT COALESCE(MAX(version), 0) AS mv FROM doe_analyses WHERE study_id = ? AND response_code = ?",
            (study_id, response_code),
        ).fetchone()["mv"]
        new_ver = max_ver + 1
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO doe_analyses (
                study_id, response_code, version, transformation, model_config,
                results_json, adequacy_decision, adequacy_notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'Requires further investigation', '', ?)
            """,
            (
                study_id,
                response_code,
                new_ver,
                transformation,
                json.dumps({"main_effects": main_eff, "two_factor_interactions": two_fi, "quadratic_effects": quad}),
                json.dumps(res),
                now,
            ),
        )
        conn.commit()
        return {
            "id": cur.lastrowid,
            "study_id": study_id,
            "response_code": response_code,
            "version": new_ver,
            "transformation": transformation,
            "adequacy_decision": "Requires further investigation",
            "adequacy_notes": "",
            "results": res,
        }
    finally:
        conn.close()


@router.get("/api/doe-studies/{study_id}/analyses")
def list_doe_analyses(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT * FROM doe_analyses WHERE study_id = ? ORDER BY id DESC",
            (study_id,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["model_config"] = json.loads(d["model_config"])
            d["results"] = json.loads(d["results_json"])
            del d["results_json"]
            out.append(d)
        return out
    finally:
        conn.close()


@router.patch("/api/doe-analyses/{analysis_id}/adequacy")
def update_analysis_adequacy(analysis_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        decision = payload.get("adequacy_decision", "Requires further investigation")
        notes = payload.get("adequacy_notes", "")
        cur = conn.execute(
            "UPDATE doe_analyses SET adequacy_decision = ?, adequacy_notes = ? WHERE id = ?",
            (decision, notes, analysis_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Analysis not found")
        return {"id": analysis_id, "adequacy_decision": decision, "adequacy_notes": notes}
    finally:
        conn.close()


# --- Phase 7: Prediction, Optimization, Design Space & Robustness (Steps 27-30) ---
def _get_latest_models(conn, study_id: int) -> dict:
    rows = conn.execute(
        "SELECT response_code, results_json FROM doe_analyses WHERE study_id = ? ORDER BY id DESC",
        (study_id,),
    ).fetchall()
    models = {}
    for r in rows:
        rc = r["response_code"]
        if rc not in models:
            res = json.loads(r["results_json"])
            models[rc] = {c["term"]: c["estimate"] for c in res.get("coefficients", [])}
    return models


@router.post("/api/doe-studies/{study_id}/predict")
def predict_responses(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        coded_settings = payload.get("coded_settings", {})
        factor_codes = [f["code"] for f in factors]
        vec = [float(coded_settings.get(c, 0.0)) for c in factor_codes]
        preds = {rc: round(_eval_model_row(vec, factor_codes, cmap), 4) for rc, cmap in models.items()}
        return {"predictions": preds}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/optimize")
def optimize_study(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        factor_codes = [f["code"] for f in factors]
        runs_raw = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()
        runs = []
        for r in runs_raw:
            d = dict(r)
            d["coded_values"] = json.loads(d.get("coded_values") or "{}")
            d["response_values"] = json.loads(d.get("response_values") or "{}")
            runs.append(d)
        m_cfg = conn.execute("SELECT * FROM doe_models WHERE study_id = ? ORDER BY id DESC LIMIT 1", (study_id,)).fetchone()
        main_eff = bool(m_cfg["main_effects"]) if m_cfg else True
        two_fi = bool(m_cfg["two_factor_interactions"]) if m_cfg else True
        quad_eff = bool(m_cfg["quadratic_effects"]) if m_cfg else False

        models: dict[str, dict[str, float]] = {}
        if runs and factor_codes:
            for resp in responses:
                rc = resp["code"]
                try:
                    analysis = run_statistical_analysis(
                        runs=runs,
                        factor_codes=factor_codes,
                        response_code=rc,
                        main_effects=main_eff,
                        two_factor_interactions=two_fi,
                        quadratic_effects=quad_eff,
                    )
                    models[rc] = {c["term"]: c["estimate"] for c in analysis.get("coefficients", [])}
                except Exception:
                    pass
        if not models:
            models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        return optimize_desirability(factors, responses, models)
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/design-space")
def compute_design_space(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models or len(factors) < 2:
            raise HTTPException(status_code=400, detail="Need >= 2 factors and a fitted model")

        factor_codes = [f["code"] for f in factors]
        fx = payload.get("factor_x", factor_codes[0])
        fy = payload.get("factor_y", factor_codes[1])
        ix = factor_codes.index(fx)
        iy = factor_codes.index(fy)

        grid_vals = [-1.0 + 0.1 * i for i in range(21)]
        cells = []
        for gx in grid_vals:
            for gy in grid_vals:
                vec = [0.0] * len(factor_codes)
                vec[ix] = gx
                vec[iy] = gy
                feasible = True
                for resp in responses:
                    rc = resp["code"]
                    if rc not in models:
                        continue
                    y_val = _eval_model_row(vec, factor_codes, models[rc])
                    if resp["lower_spec"] is not None and y_val < resp["lower_spec"]:
                        feasible = False
                    if resp["upper_spec"] is not None and y_val > resp["upper_spec"]:
                        feasible = False
                cells.append({"x": round(gx, 2), "y": round(gy, 2), "feasible": feasible})
        return {"factor_x": fx, "factor_y": fy, "cells": cells}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/robustness")
def simulate_robustness(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        return run_monte_carlo_robustness(
            factors=factors,
            responses=responses,
            models_by_resp=models,
            setpoint_coded=payload.get("setpoint_coded", {}),
            sigmas_coded=payload.get("sigmas_coded", {}),
            n_sim=int(payload.get("simulations", 5000)),
        )
    finally:
        conn.close()


# --- Phase 8: Verification, Control Strategy & Final Report (Steps 31-33) ---
@router.get("/api/doe-studies/{study_id}/confirmations")
def list_confirmations(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute("SELECT * FROM confirmation_runs WHERE study_id = ? ORDER BY id DESC", (study_id,)).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            for jf in ("factor_settings", "predicted_responses", "observed_responses", "prediction_errors"):
                d[jf] = json.loads(d[jf] or "{}")
            out.append(d)
        return out
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/confirmations", status_code=201)
def create_confirmation(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        pred = payload.get("predicted_responses", {})
        obs = payload.get("observed_responses", {})
        errors = {}
        for k, p_val in pred.items():
            if k in obs and obs[k] is not None and p_val is not None:
                err = round(float(obs[k]) - float(p_val), 4)
                pct = round(100.0 * err / max(1e-9, abs(float(p_val))), 2)
                errors[k] = {"abs_error": err, "pct_error": pct}
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO confirmation_runs (
                study_id, run_type, factor_settings, predicted_responses,
                observed_responses, prediction_errors, status, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                study_id,
                payload.get("run_type", "Predicted Optimum"),
                json.dumps(payload.get("factor_settings", {})),
                json.dumps(pred),
                json.dumps(obs),
                json.dumps(errors),
                "Verified" if obs else "Planned",
                payload.get("notes", ""),
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM confirmation_runs WHERE id = ?", (cur.lastrowid,)).fetchone()
        d = dict(row)
        for jf in ("factor_settings", "predicted_responses", "observed_responses", "prediction_errors"):
            d[jf] = json.loads(d[jf] or "{}")
        return d
    finally:
        conn.close()


@router.get("/api/projects/{project_id}/control-strategy")
def get_control_strategy(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        row = conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone()
        if not row:
            return {
                "project_id": project_id,
                "material_controls": "",
                "cpp_operating_ranges": "",
                "in_process_controls": "",
                "finished_api_specs": "",
                "analytical_monitoring": "",
                "process_monitoring": "",
                "approval_status": "Draft",
                "approved_by": "",
            }
        return dict(row)
    finally:
        conn.close()


@router.put("/api/projects/{project_id}/control-strategy")
def upsert_control_strategy(project_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        conn.execute(
            """
            INSERT INTO control_strategies (
                project_id, material_controls, cpp_operating_ranges, in_process_controls,
                finished_api_specs, analytical_monitoring, process_monitoring,
                approval_status, approved_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(project_id) DO UPDATE SET
                material_controls = excluded.material_controls,
                cpp_operating_ranges = excluded.cpp_operating_ranges,
                in_process_controls = excluded.in_process_controls,
                finished_api_specs = excluded.finished_api_specs,
                analytical_monitoring = excluded.analytical_monitoring,
                process_monitoring = excluded.process_monitoring,
                approval_status = excluded.approval_status,
                approved_by = excluded.approved_by
            """,
            (
                project_id,
                payload.get("material_controls", ""),
                payload.get("cpp_operating_ranges", ""),
                payload.get("in_process_controls", ""),
                payload.get("finished_api_specs", ""),
                payload.get("analytical_monitoring", ""),
                payload.get("process_monitoring", ""),
                payload.get("approval_status", "Draft"),
                payload.get("approved_by", ""),
                now,
            ),
        )
        conn.commit()
        return dict(conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone())
    finally:
        conn.close()


@router.get("/api/projects/{project_id}/report")
def generate_development_report(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        prod = conn.execute("SELECT * FROM products WHERE id = ?", (proj["product_id"],)).fetchone()
        qtpps = [dict(r) for r in conn.execute("SELECT * FROM ds_qtpp_items WHERE product_id = ?", (proj["product_id"],)).fetchall()]
        cqas = [dict(r) for r in conn.execute("SELECT * FROM cqas WHERE product_id = ?", (proj["product_id"],)).fetchall()]
        uos = [dict(r) for r in conn.execute("SELECT * FROM unit_operations WHERE project_id = ? ORDER BY sequence_order", (project_id,)).fetchall()]
        risks = [dict(r) for r in conn.execute("SELECT * FROM risk_assessments WHERE project_id = ?", (project_id,)).fetchall()]
        studies = [_row_to_study(r) for r in conn.execute("SELECT * FROM doe_studies WHERE project_id = ?", (project_id,)).fetchall()]
        cs_row = conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone()

        return {
            "generated_at": _now_iso(),
            "regulatory_alignment": "ICH Q8(R2), Q9(R1), Q11 (CTD 3.2.S.2.2 - 3.2.S.2.6)",
            "product": dict(prod) if prod else {},
            "project": dict(proj),
            "qtpp": qtpps,
            "cqas": cqas,
            "unit_operations": uos,
            "risk_assessments": risks,
            "doe_studies": studies,
            "control_strategy": dict(cs_row) if cs_row else {},
        }
    finally:
        conn.close()


@router.delete("/api/doe-studies/{study_id}", status_code=204)
def delete_doe_study(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        cur = conn.execute("DELETE FROM doe_studies WHERE id = ?", (study_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="DOE study not found")
    finally:
        conn.close()


# --- Step 9: Factors ---
def _row_to_factor(row) -> dict:
    d = dict(row)
    d["levels_json"] = json.loads(d["levels_json"])
    d["is_hard_to_change"] = bool(d["is_hard_to_change"])
    return d


@router.get("/api/doe-studies/{study_id}/factors", response_model=List[DoeFactorOut])
def list_doe_factors(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
        return [_row_to_factor(r) for r in rows]
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/factors", response_model=DoeFactorOut, status_code=201)
def create_doe_factor(study_id: int, payload: DoeFactorCreate):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO doe_factors (
                study_id, name, code, factor_type, unit, low_level, center_level,
                high_level, levels_json, is_hard_to_change, constraint_note,
                source, justification, unit_operation_id, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                study_id,
                payload.name,
                payload.code,
                payload.factor_type,
                payload.unit,
                payload.low_level,
                payload.center_level,
                payload.high_level,
                json.dumps(payload.levels_json),
                int(payload.is_hard_to_change),
                payload.constraint_note,
                payload.source,
                payload.justification,
                payload.unit_operation_id,
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM doe_factors WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _row_to_factor(row)
    finally:
        conn.close()


@router.patch("/api/doe-factors/{factor_id}", response_model=DoeFactorOut)
def update_doe_factor(factor_id: int, payload: dict):
    allowed = {
        "name",
        "code",
        "factor_type",
        "unit",
        "low_level",
        "center_level",
        "high_level",
        "is_hard_to_change",
        "constraint_note",
        "source",
        "justification",
    }
    updates = {k: v for k, v in payload.items() if k in allowed}
    conn = get_connection(database.DB_PATH)
    try:
        existing = conn.execute("SELECT * FROM doe_factors WHERE id = ?", (factor_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Factor not found")
        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(f"UPDATE doe_factors SET {set_clause} WHERE id = ?", (*updates.values(), factor_id))
            conn.commit()
        row = conn.execute("SELECT * FROM doe_factors WHERE id = ?", (factor_id,)).fetchone()
        return _row_to_factor(row)
    finally:
        conn.close()


@router.delete("/api/doe-factors/{factor_id}", status_code=204)
def delete_doe_factor(factor_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        cur = conn.execute("DELETE FROM doe_factors WHERE id = ?", (factor_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Factor not found")
    finally:
        conn.close()


# --- Step 10: Responses ---
@router.get("/api/doe-studies/{study_id}/responses", response_model=List[DoeResponseOut])
def list_doe_responses(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/responses", response_model=DoeResponseOut, status_code=201)
def create_doe_response(study_id: int, payload: DoeResponseCreate):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO doe_responses (
                study_id, name, code, unit, analytical_method, lower_spec,
                upper_spec, target_value, goal, weight, cqa_id, measurement_type,
                goal_justification, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                study_id,
                payload.name,
                payload.code,
                payload.unit,
                payload.analytical_method,
                payload.lower_spec,
                payload.upper_spec,
                payload.target_value,
                payload.goal,
                payload.weight,
                payload.cqa_id,
                payload.measurement_type,
                payload.goal_justification,
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM doe_responses WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)
    finally:
        conn.close()


@router.patch("/api/doe-responses/{response_id}", response_model=DoeResponseOut)
def update_doe_response(response_id: int, payload: dict):
    allowed = {
        "name",
        "code",
        "unit",
        "analytical_method",
        "lower_spec",
        "upper_spec",
        "target_value",
        "goal",
        "weight",
        "cqa_id",
        "measurement_type",
        "goal_justification",
    }
    updates = {k: v for k, v in payload.items() if k in allowed}
    conn = get_connection(database.DB_PATH)
    try:
        existing = conn.execute("SELECT * FROM doe_responses WHERE id = ?", (response_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Response not found")
        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(f"UPDATE doe_responses SET {set_clause} WHERE id = ?", (*updates.values(), response_id))
            conn.commit()
        row = conn.execute("SELECT * FROM doe_responses WHERE id = ?", (response_id,)).fetchone()
        return dict(row)
    finally:
        conn.close()


@router.delete("/api/doe-responses/{response_id}", status_code=204)
def delete_doe_response(response_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        cur = conn.execute("DELETE FROM doe_responses WHERE id = ?", (response_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Response not found")
    finally:
        conn.close()


# --- Step 11: Statistical Model ---
@router.put("/api/doe-studies/{study_id}/model", response_model=DoeModelOut)
def upsert_doe_model(study_id: int, payload: DoeModelUpsert):
    conn = get_connection(database.DB_PATH)
    try:
        factor_count = conn.execute(
            "SELECT COUNT(*) AS cnt FROM doe_factors WHERE study_id = ?", (study_id,)
        ).fetchone()["cnt"]
        est = estimate_model_coefficients(
            num_factors=max(1, factor_count),
            main_effects=payload.main_effects,
            two_factor_interactions=payload.two_factor_interactions,
            quadratic_effects=payload.quadratic_effects,
            higher_order_terms=payload.higher_order_terms,
            blocking_effects=payload.blocking_effects,
            custom_terms_count=len(payload.custom_terms),
        )
        now = _now_iso()
        conn.execute(
            """
            INSERT INTO doe_models (
                study_id, main_effects, two_factor_interactions, quadratic_effects,
                higher_order_terms, blocking_effects, custom_terms, estimated_coefficients, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(study_id) DO UPDATE SET
                main_effects = excluded.main_effects,
                two_factor_interactions = excluded.two_factor_interactions,
                quadratic_effects = excluded.quadratic_effects,
                higher_order_terms = excluded.higher_order_terms,
                blocking_effects = excluded.blocking_effects,
                custom_terms = excluded.custom_terms,
                estimated_coefficients = excluded.estimated_coefficients
            """,
            (
                study_id,
                int(payload.main_effects),
                int(payload.two_factor_interactions),
                int(payload.quadratic_effects),
                int(payload.higher_order_terms),
                int(payload.blocking_effects),
                json.dumps(payload.custom_terms),
                est["estimated_coefficients"],
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM doe_models WHERE study_id = ?", (study_id,)).fetchone()
        d = dict(row)
        d["main_effects"] = bool(d["main_effects"])
        d["two_factor_interactions"] = bool(d["two_factor_interactions"])
        d["quadratic_effects"] = bool(d["quadratic_effects"])
        d["higher_order_terms"] = bool(d["higher_order_terms"])
        d["blocking_effects"] = bool(d["blocking_effects"])
        d["custom_terms"] = json.loads(d["custom_terms"])
        d["min_runs_for_fit"] = est["min_runs_for_fit"]
        d["recommended_min_runs"] = est["recommended_min_runs"]
        return d
    finally:
        conn.close()


# --- Step 12: Design Recommendation Engine ---
@router.post("/api/doe-studies/{study_id}/recommend-designs")
def get_design_recommendations(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DOE study not found")
        factors = conn.execute("SELECT * FROM doe_factors WHERE study_id = ?", (study_id,)).fetchall()
        model = conn.execute("SELECT * FROM doe_models WHERE study_id = ?", (study_id,)).fetchone()

        factor_types = [f["factor_type"] for f in factors]
        has_htc = bool(study["has_hard_to_change"]) or any(bool(f["is_hard_to_change"]) for f in factors)
        has_constraints = bool(study["has_constraints"]) or any(bool(f["constraint_note"]) for f in factors)
        has_quad = bool(model["quadratic_effects"]) if model else (study["objective"] == "Optimization")
        has_int = bool(model["two_factor_interactions"]) if model else True
        est_coeff = model["estimated_coefficients"] if model else (1 + max(1, len(factors)))

        return recommend_designs(
            objective=study["objective"],
            num_factors=max(1, len(factors)),
            factor_types=factor_types,
            run_budget=study["run_budget"],
            has_quadratic=has_quad,
            has_interactions=has_int,
            has_constraints=has_constraints,
            has_hard_to_change=has_htc,
            replicates=study["replicates"],
            center_points=study["center_points"],
            estimated_coefficients=est_coeff,
        )
    finally:
        conn.close()


# --- Phase 4: Design Generation, Evaluation, Matrix & Approval (Steps 13-16) ---
def _row_to_run(row) -> dict:
    d = dict(row)
    d["is_center_point"] = bool(d["is_center_point"])
    d["outlier_flag"] = bool(d.get("outlier_flag", 0))
    d["coded_values"] = json.loads(d["coded_values"])
    d["actual_values"] = json.loads(d["actual_values"])
    d["response_values"] = json.loads(d["response_values"])
    d["actual_operating_conditions"] = json.loads(d.get("actual_operating_conditions") or "{}")
    d["audit_log"] = json.loads(d.get("audit_log") or "[]")
    return d


@router.post("/api/doe-studies/{study_id}/generate-design")
def generate_doe_design(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DOE study not found")
        factors = conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
        if not factors:
            raise HTTPException(status_code=400, detail="Add at least 1 factor before generating a design")
        model = conn.execute("SELECT * FROM doe_models WHERE study_id = ?", (study_id,)).fetchone()

        main_eff = bool(model["main_effects"]) if model else True
        two_fi = bool(model["two_factor_interactions"]) if model else True
        quad = bool(model["quadratic_effects"]) if model else False
        design_name = study["selected_design"] or "D-Optimal Custom Design"

        coded_rows, actual_cp = generate_coded_matrix(
            design_name=design_name,
            k=len(factors),
            center_points=study["center_points"],
            run_budget=study["run_budget"],
            main_effects=main_eff,
            two_factor_interactions=two_fi,
            quadratic_effects=quad,
        )

        evaluation = evaluate_design(
            coded_rows=coded_rows,
            main_effects=main_eff,
            two_factor_interactions=two_fi,
            quadratic_effects=quad,
            center_points=actual_cp,
        )

        # Clear previous runs & insert new randomized matrix
        conn.execute("DELETE FROM doe_runs WHERE study_id = ?", (study_id,))
        n_runs = len(coded_rows)
        run_orders = list(range(1, n_runs + 1))
        random.Random(study_id).shuffle(run_orders)

        for idx, coded_vec in enumerate(coded_rows):
            std_order = idx + 1
            r_order = run_orders[idx]
            is_cp = all(abs(v) < 1e-9 for v in coded_vec)
            coded_dict = {}
            actual_dict = {}
            for f_idx, f in enumerate(factors):
                code = f["code"]
                c_val = round(coded_vec[f_idx], 3)
                coded_dict[code] = c_val
                lo = f["low_level"] if f["low_level"] is not None else -1.0
                hi = f["high_level"] if f["high_level"] is not None else 1.0
                ctr = f["center_level"] if f["center_level"] is not None else (lo + hi) / 2.0
                half = (hi - lo) / 2.0
                actual_dict[code] = round(ctr + c_val * half, 3)

            conn.execute(
                """
                INSERT INTO doe_runs (
                    study_id, standard_order, run_order, run_identifier, block_id,
                    is_center_point, coded_values, actual_values, response_values, instructions
                ) VALUES (?, ?, ?, ?, 'Block 1', ?, ?, ?, '{}', ?)
                """,
                (
                    study_id,
                    std_order,
                    r_order,
                    f"RUN-{r_order:03d}",
                    int(is_cp),
                    json.dumps(coded_dict),
                    json.dumps(actual_dict),
                    "Center point replicate" if is_cp else "Standard experimental run",
                ),
            )

        history = json.loads(study["experimental_history"])
        history.append({"event": f"Generated {n_runs}-run {design_name}", "timestamp": _now_iso()})
        conn.execute(
            """
            UPDATE doe_studies
            SET design_evaluation = ?, design_approval_status = 'Pending Review', experimental_history = ?
            WHERE id = ?
            """,
            (json.dumps(evaluation), json.dumps(history), study_id),
        )
        conn.commit()
        return {"evaluation": evaluation, "num_runs": n_runs}
    finally:
        conn.close()


@router.get("/api/doe-studies/{study_id}/runs", response_model=List[DoeRunOut])
def list_doe_runs(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC",
            (study_id,),
        ).fetchall()
        return [_row_to_run(r) for r in rows]
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/review-design", response_model=DoeStudyOut)
def review_doe_design(study_id: int, payload: DesignReviewRequest):
    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DOE study not found")
        history = json.loads(study["experimental_history"])
        history.append(
            {
                "event": f"Design {payload.status}: {payload.notes}",
                "timestamp": _now_iso(),
            }
        )
        new_study_status = "Released for Execution" if payload.status == "Approved" else "Draft"
        conn.execute(
            """
            UPDATE doe_studies
            SET design_approval_status = ?, design_review_notes = ?, status = ?, experimental_history = ?
            WHERE id = ?
            """,
            (payload.status, payload.notes, new_study_status, json.dumps(history), study_id),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        return _row_to_study(row)
    finally:
        conn.close()


# --- Phase 6: Statistical Analysis Engine (Steps 20-26) ---
@router.post("/api/doe-studies/{study_id}/analyze")
def analyze_doe_study(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
        runs_raw = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()
        if not factors or not runs_raw:
            raise HTTPException(status_code=400, detail="Factors and runs are required for analysis")

        factor_codes = [f["code"] for f in factors]
        runs = [_row_to_run(r) for r in runs_raw]
        response_code = payload.get("response_code")
        transformation = payload.get("transformation", "None")
        main_eff = bool(payload.get("main_effects", True))
        two_fi = bool(payload.get("two_factor_interactions", True))
        quad = bool(payload.get("quadratic_effects", False))

        try:
            res = run_statistical_analysis(
                runs=runs,
                factor_codes=factor_codes,
                response_code=response_code,
                main_effects=main_eff,
                two_factor_interactions=two_fi,
                quadratic_effects=quad,
                transformation=transformation,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        max_ver = conn.execute(
            "SELECT COALESCE(MAX(version), 0) AS mv FROM doe_analyses WHERE study_id = ? AND response_code = ?",
            (study_id, response_code),
        ).fetchone()["mv"]
        new_ver = max_ver + 1
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO doe_analyses (
                study_id, response_code, version, transformation, model_config,
                results_json, adequacy_decision, adequacy_notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'Requires further investigation', '', ?)
            """,
            (
                study_id,
                response_code,
                new_ver,
                transformation,
                json.dumps({"main_effects": main_eff, "two_factor_interactions": two_fi, "quadratic_effects": quad}),
                json.dumps(res),
                now,
            ),
        )
        conn.commit()
        return {
            "id": cur.lastrowid,
            "study_id": study_id,
            "response_code": response_code,
            "version": new_ver,
            "transformation": transformation,
            "adequacy_decision": "Requires further investigation",
            "adequacy_notes": "",
            "results": res,
        }
    finally:
        conn.close()


@router.get("/api/doe-studies/{study_id}/analyses")
def list_doe_analyses(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT * FROM doe_analyses WHERE study_id = ? ORDER BY id DESC",
            (study_id,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["model_config"] = json.loads(d["model_config"])
            d["results"] = json.loads(d["results_json"])
            del d["results_json"]
            out.append(d)
        return out
    finally:
        conn.close()


@router.patch("/api/doe-analyses/{analysis_id}/adequacy")
def update_analysis_adequacy(analysis_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        decision = payload.get("adequacy_decision", "Requires further investigation")
        notes = payload.get("adequacy_notes", "")
        cur = conn.execute(
            "UPDATE doe_analyses SET adequacy_decision = ?, adequacy_notes = ? WHERE id = ?",
            (decision, notes, analysis_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Analysis not found")
        return {"id": analysis_id, "adequacy_decision": decision, "adequacy_notes": notes}
    finally:
        conn.close()


# --- Phase 7: Prediction, Optimization, Design Space & Robustness (Steps 27-30) ---
def _get_latest_models(conn, study_id: int) -> dict:
    rows = conn.execute(
        "SELECT response_code, results_json FROM doe_analyses WHERE study_id = ? ORDER BY id DESC",
        (study_id,),
    ).fetchall()
    models = {}
    for r in rows:
        rc = r["response_code"]
        if rc not in models:
            res = json.loads(r["results_json"])
            models[rc] = {c["term"]: c["estimate"] for c in res.get("coefficients", [])}
    return models


@router.post("/api/doe-studies/{study_id}/predict")
def predict_responses(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        coded_settings = payload.get("coded_settings", {})
        factor_codes = [f["code"] for f in factors]
        vec = [float(coded_settings.get(c, 0.0)) for c in factor_codes]
        preds = {rc: round(_eval_model_row(vec, factor_codes, cmap), 4) for rc, cmap in models.items()}
        return {"predictions": preds}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/optimize")
def optimize_study(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        factor_codes = [f["code"] for f in factors]
        runs_raw = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()
        runs = []
        for r in runs_raw:
            d = dict(r)
            d["coded_values"] = json.loads(d.get("coded_values") or "{}")
            d["response_values"] = json.loads(d.get("response_values") or "{}")
            runs.append(d)
        m_cfg = conn.execute("SELECT * FROM doe_models WHERE study_id = ? ORDER BY id DESC LIMIT 1", (study_id,)).fetchone()
        main_eff = bool(m_cfg["main_effects"]) if m_cfg else True
        two_fi = bool(m_cfg["two_factor_interactions"]) if m_cfg else True
        quad_eff = bool(m_cfg["quadratic_effects"]) if m_cfg else False

        models: dict[str, dict[str, float]] = {}
        if runs and factor_codes:
            for resp in responses:
                rc = resp["code"]
                try:
                    analysis = run_statistical_analysis(
                        runs=runs,
                        factor_codes=factor_codes,
                        response_code=rc,
                        main_effects=main_eff,
                        two_factor_interactions=two_fi,
                        quadratic_effects=quad_eff,
                    )
                    models[rc] = {c["term"]: c["estimate"] for c in analysis.get("coefficients", [])}
                except Exception:
                    pass
        if not models:
            models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        return optimize_desirability(factors, responses, models)
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/design-space")
def compute_design_space(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models or len(factors) < 2:
            raise HTTPException(status_code=400, detail="Need >= 2 factors and a fitted model")

        factor_codes = [f["code"] for f in factors]
        fx = payload.get("factor_x", factor_codes[0])
        fy = payload.get("factor_y", factor_codes[1])
        ix = factor_codes.index(fx)
        iy = factor_codes.index(fy)

        grid_vals = [-1.0 + 0.1 * i for i in range(21)]
        cells = []
        for gx in grid_vals:
            for gy in grid_vals:
                vec = [0.0] * len(factor_codes)
                vec[ix] = gx
                vec[iy] = gy
                feasible = True
                for resp in responses:
                    rc = resp["code"]
                    if rc not in models:
                        continue
                    y_val = _eval_model_row(vec, factor_codes, models[rc])
                    if resp["lower_spec"] is not None and y_val < resp["lower_spec"]:
                        feasible = False
                    if resp["upper_spec"] is not None and y_val > resp["upper_spec"]:
                        feasible = False
                cells.append({"x": round(gx, 2), "y": round(gy, 2), "feasible": feasible})
        return {"factor_x": fx, "factor_y": fy, "cells": cells}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/robustness")
def simulate_robustness(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        return run_monte_carlo_robustness(
            factors=factors,
            responses=responses,
            models_by_resp=models,
            setpoint_coded=payload.get("setpoint_coded", {}),
            sigmas_coded=payload.get("sigmas_coded", {}),
            n_sim=int(payload.get("simulations", 5000)),
        )
    finally:
        conn.close()


# --- Phase 8: Verification, Control Strategy & Final Report (Steps 31-33) ---
@router.get("/api/doe-studies/{study_id}/confirmations")
def list_confirmations(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute("SELECT * FROM confirmation_runs WHERE study_id = ? ORDER BY id DESC", (study_id,)).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            for jf in ("factor_settings", "predicted_responses", "observed_responses", "prediction_errors"):
                d[jf] = json.loads(d[jf] or "{}")
            out.append(d)
        return out
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/confirmations", status_code=201)
def create_confirmation(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        pred = payload.get("predicted_responses", {})
        obs = payload.get("observed_responses", {})
        errors = {}
        for k, p_val in pred.items():
            if k in obs and obs[k] is not None and p_val is not None:
                err = round(float(obs[k]) - float(p_val), 4)
                pct = round(100.0 * err / max(1e-9, abs(float(p_val))), 2)
                errors[k] = {"abs_error": err, "pct_error": pct}
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO confirmation_runs (
                study_id, run_type, factor_settings, predicted_responses,
                observed_responses, prediction_errors, status, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                study_id,
                payload.get("run_type", "Predicted Optimum"),
                json.dumps(payload.get("factor_settings", {})),
                json.dumps(pred),
                json.dumps(obs),
                json.dumps(errors),
                "Verified" if obs else "Planned",
                payload.get("notes", ""),
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM confirmation_runs WHERE id = ?", (cur.lastrowid,)).fetchone()
        d = dict(row)
        for jf in ("factor_settings", "predicted_responses", "observed_responses", "prediction_errors"):
            d[jf] = json.loads(d[jf] or "{}")
        return d
    finally:
        conn.close()


@router.get("/api/projects/{project_id}/control-strategy")
def get_control_strategy(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        row = conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone()
        if not row:
            return {
                "project_id": project_id,
                "material_controls": "",
                "cpp_operating_ranges": "",
                "in_process_controls": "",
                "finished_api_specs": "",
                "analytical_monitoring": "",
                "process_monitoring": "",
                "approval_status": "Draft",
                "approved_by": "",
            }
        return dict(row)
    finally:
        conn.close()


@router.put("/api/projects/{project_id}/control-strategy")
def upsert_control_strategy(project_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        conn.execute(
            """
            INSERT INTO control_strategies (
                project_id, material_controls, cpp_operating_ranges, in_process_controls,
                finished_api_specs, analytical_monitoring, process_monitoring,
                approval_status, approved_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(project_id) DO UPDATE SET
                material_controls = excluded.material_controls,
                cpp_operating_ranges = excluded.cpp_operating_ranges,
                in_process_controls = excluded.in_process_controls,
                finished_api_specs = excluded.finished_api_specs,
                analytical_monitoring = excluded.analytical_monitoring,
                process_monitoring = excluded.process_monitoring,
                approval_status = excluded.approval_status,
                approved_by = excluded.approved_by
            """,
            (
                project_id,
                payload.get("material_controls", ""),
                payload.get("cpp_operating_ranges", ""),
                payload.get("in_process_controls", ""),
                payload.get("finished_api_specs", ""),
                payload.get("analytical_monitoring", ""),
                payload.get("process_monitoring", ""),
                payload.get("approval_status", "Draft"),
                payload.get("approved_by", ""),
                now,
            ),
        )
        conn.commit()
        return dict(conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone())
    finally:
        conn.close()


@router.get("/api/projects/{project_id}/report")
def generate_development_report(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        prod = conn.execute("SELECT * FROM products WHERE id = ?", (proj["product_id"],)).fetchone()
        qtpps = [dict(r) for r in conn.execute("SELECT * FROM ds_qtpp_items WHERE product_id = ?", (proj["product_id"],)).fetchall()]
        cqas = [dict(r) for r in conn.execute("SELECT * FROM cqas WHERE product_id = ?", (proj["product_id"],)).fetchall()]
        uos = [dict(r) for r in conn.execute("SELECT * FROM unit_operations WHERE project_id = ? ORDER BY sequence_order", (project_id,)).fetchall()]
        risks = [dict(r) for r in conn.execute("SELECT * FROM risk_assessments WHERE project_id = ?", (project_id,)).fetchall()]
        studies = [_row_to_study(r) for r in conn.execute("SELECT * FROM doe_studies WHERE project_id = ?", (project_id,)).fetchall()]
        cs_row = conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone()

        return {
            "generated_at": _now_iso(),
            "regulatory_alignment": "ICH Q8(R2), Q9(R1), Q11 (CTD 3.2.S.2.2 - 3.2.S.2.6)",
            "product": dict(prod) if prod else {},
            "project": dict(proj),
            "qtpp": qtpps,
            "cqas": cqas,
            "unit_operations": uos,
            "risk_assessments": risks,
            "doe_studies": studies,
            "control_strategy": dict(cs_row) if cs_row else {},
        }
    finally:
        conn.close()


# --- Phase 5: Experimental Execution, Validation & Dataset Locking (Steps 17-19) ---
@router.put("/api/doe-studies/{study_id}/save-values")
def save_study_values(study_id: int, payload: dict):
    """Validate and atomically save batch response/observation edits for a study."""
    import hashlib
    import math

    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="Study not found")

        responses = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC",
                (study_id,),
            ).fetchall()
        ]
        resp_by_code = {r["code"]: r for r in responses}
        runs_by_id = {
            r["id"]: dict(r)
            for r in conn.execute(
                "SELECT * FROM doe_runs WHERE study_id = ?",
                (study_id,),
            ).fetchall()
        }

        updates = payload.get("updates") or []
        if not isinstance(updates, list):
            raise HTTPException(status_code=400, detail="updates must be a list")

        cell_errors = []
        validated_updates = []

        for item in updates:
            run_id = item.get("run_id")
            if run_id not in runs_by_id:
                cell_errors.append({"run_id": run_id, "field": "run_id", "message": "Run not found in this study"})
                continue

            run_row = runs_by_id[run_id]
            current_resp = json.loads(run_row["response_values"] or "{}")
            new_resp_patch = item.get("response_values")
            merged_resp = dict(current_resp)

            if isinstance(new_resp_patch, dict):
                for code, raw_val in new_resp_patch.items():
                    if code not in resp_by_code:
                        continue
                    unit = (resp_by_code[code].get("unit") or "").strip().lower()
                    if raw_val is None or (isinstance(raw_val, str) and raw_val.strip() == ""):
                        cell_errors.append({
                            "run_id": run_id,
                            "code": code,
                            "message": f"{run_row['run_identifier']} {code}: value cannot be empty",
                        })
                        continue
                    try:
                        num = float(raw_val)
                    except (TypeError, ValueError):
                        cell_errors.append({
                            "run_id": run_id,
                            "code": code,
                            "message": f"{run_row['run_identifier']} {code}: must be a number",
                        })
                        continue
                    if not math.isfinite(num):
                        cell_errors.append({
                            "run_id": run_id,
                            "code": code,
                            "message": f"{run_row['run_identifier']} {code}: invalid number",
                        })
                        continue
                    if "%" in unit and (num < 0.0 or num > 100.0):
                        cell_errors.append({
                            "run_id": run_id,
                            "code": code,
                            "message": f"{run_row['run_identifier']} {code}: percentage must be between 0 and 100",
                        })
                        continue
                    if "ppm" in unit and num < 0.0:
                        cell_errors.append({
                            "run_id": run_id,
                            "code": code,
                            "message": f"{run_row['run_identifier']} {code}: value must be >= 0",
                        })
                        continue
                    merged_resp[code] = num

            validated_updates.append((
                run_id,
                merged_resp if isinstance(new_resp_patch, dict) else None,
                item.get("observations") if "observations" in item else None,
            ))

        if cell_errors:
            raise HTTPException(
                status_code=400,
                detail={"message": "Validation failed", "cell_errors": cell_errors},
            )

        for run_id, merged_resp, obs in validated_updates:
            if merged_resp is not None and obs is not None:
                conn.execute(
                    "UPDATE doe_runs SET response_values = ?, observations = ? WHERE id = ?",
                    (json.dumps(merged_resp), str(obs), run_id),
                )
            elif merged_resp is not None:
                conn.execute(
                    "UPDATE doe_runs SET response_values = ? WHERE id = ?",
                    (json.dumps(merged_resp), run_id),
                )
            elif obs is not None:
                conn.execute(
                    "UPDATE doe_runs SET observations = ? WHERE id = ?",
                    (str(obs), run_id),
                )

        conn.commit()

        # Compute completion count & SHA-256 hash strictly from saved DB records
        all_runs = conn.execute(
            "SELECT id, response_values FROM doe_runs WHERE study_id = ? ORDER BY id ASC",
            (study_id,),
        ).fetchall()
        resp_codes = [r["code"] for r in responses]
        completed_runs = 0
        hash_payload = []
        for r in all_runs:
            rv = json.loads(r["response_values"] or "{}")
            hash_payload.append({"id": r["id"], "rv": {k: rv.get(k) for k in sorted(resp_codes)}})
            if resp_codes and all(rv.get(k) is not None and rv.get(k) != "" for k in resp_codes):
                completed_runs += 1

        data_hash = hashlib.sha256(
            json.dumps(hash_payload, sort_keys=True).encode("utf-8")
        ).hexdigest()[:12]
        saved_at = _now_iso()
        return {
            "saved_at": saved_at,
            "data_hash": data_hash,
            "completed_runs": completed_runs,
            "total_runs": len(all_runs),
        }
    finally:
        conn.close()


@router.patch("/api/doe-runs/{run_id}", response_model=DoeRunOut)
def update_doe_run(run_id: int, payload: DoeRunUpdate):
    conn = get_connection(database.DB_PATH)
    try:
        existing = conn.execute("SELECT * FROM doe_runs WHERE id = ?", (run_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Run not found")
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (existing["study_id"],)).fetchone()
        is_locked = bool(study and study["dataset_locked"])

        updates = payload.model_dump(exclude_unset=True)
        changed_by = updates.pop("changed_by", None) or "Scientist"
        change_reason = updates.pop("change_reason", None) or ""

        audit_log = json.loads(existing["audit_log"] or "[]")
        if is_locked and "response_values" in updates:
            if not change_reason.strip():
                raise HTTPException(
                    status_code=400,
                    detail="Dataset is locked. Provide a reason for modifying response values.",
                )
            prev_resp = json.loads(existing["response_values"] or "{}")
            audit_log.append(
                {
                    "field": "response_values",
                    "previous_value": prev_resp,
                    "updated_value": updates["response_values"],
                    "changed_by": changed_by,
                    "timestamp": _now_iso(),
                    "reason": change_reason,
                }
            )
            updates["audit_log"] = json.dumps(audit_log)

        for jfield in ("response_values", "actual_operating_conditions"):
            if jfield in updates:
                updates[jfield] = json.dumps(updates[jfield])
        if "outlier_flag" in updates:
            updates["outlier_flag"] = int(bool(updates["outlier_flag"]))

        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(f"UPDATE doe_runs SET {set_clause} WHERE id = ?", (*updates.values(), run_id))
            conn.commit()
        row = conn.execute("SELECT * FROM doe_runs WHERE id = ?", (run_id,)).fetchone()
        return _row_to_run(row)
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/validate-data")
def validate_doe_data(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        factors = conn.execute("SELECT * FROM doe_factors WHERE study_id = ?", (study_id,)).fetchall()
        responses = conn.execute("SELECT * FROM doe_responses WHERE study_id = ?", (study_id,)).fetchall()
        runs = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()

        issues = []
        seen_ids = set()
        for run in runs:
            rid = run["run_identifier"]
            if rid in seen_ids:
                issues.append({"run_id": rid, "severity": "Error", "message": "Duplicate Run ID"})
            seen_ids.add(rid)

            if run["run_status"] == "Failed / Aborted":
                issues.append({"run_id": rid, "severity": "Warning", "message": "Run marked Failed / Aborted"})

            if not (run["batch_id"] or "").strip() or not (run["operator"] or "").strip():
                issues.append({"run_id": rid, "severity": "Warning", "message": "Missing batch_id or operator metadata"})

            resp_vals = json.loads(run["response_values"] or "{}")
            for r in responses:
                val = resp_vals.get(r["code"])
                if val is None or val == "":
                    issues.append({"run_id": rid, "severity": "Error", "message": f"Missing response {r['code']}"})
                else:
                    try:
                        float(val)
                    except (TypeError, ValueError):
                        issues.append({"run_id": rid, "severity": "Error", "message": f"Invalid numeric value for {r['code']}"})

            actual_cond = json.loads(run["actual_operating_conditions"] or "{}")
            for f in factors:
                if f["code"] in actual_cond and f["low_level"] is not None and f["high_level"] is not None:
                    try:
                        v = float(actual_cond[f["code"]])
                        if v < f["low_level"] or v > f["high_level"]:
                            issues.append(
                                {
                                    "run_id": rid,
                                    "severity": "Warning",
                                    "message": f"{f['code']} actual ({v}) outside [{f['low_level']}, {f['high_level']}]",
                                }
                            )
                    except (TypeError, ValueError):
                        pass

        return {
            "valid": not any(i["severity"] == "Error" for i in issues),
            "issue_count": len(issues),
            "issues": issues,
        }
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/lock-dataset", response_model=DoeStudyOut)
def lock_doe_dataset(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DOE study not found")
        history = json.loads(study["experimental_history"])
        history.append({"event": f"Dataset locked (v{study['dataset_version']})", "timestamp": _now_iso()})
        conn.execute(
            """
            UPDATE doe_studies
            SET dataset_locked = 1, status = 'Dataset Locked', experimental_history = ?
            WHERE id = ?
            """,
            (json.dumps(history), study_id),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        return _row_to_study(row)
    finally:
        conn.close()


# --- Phase 6: Statistical Analysis Engine (Steps 20-26) ---
@router.post("/api/doe-studies/{study_id}/analyze")
def analyze_doe_study(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
        runs_raw = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()
        if not factors or not runs_raw:
            raise HTTPException(status_code=400, detail="Factors and runs are required for analysis")

        factor_codes = [f["code"] for f in factors]
        runs = [_row_to_run(r) for r in runs_raw]
        response_code = payload.get("response_code")
        transformation = payload.get("transformation", "None")
        main_eff = bool(payload.get("main_effects", True))
        two_fi = bool(payload.get("two_factor_interactions", True))
        quad = bool(payload.get("quadratic_effects", False))

        try:
            res = run_statistical_analysis(
                runs=runs,
                factor_codes=factor_codes,
                response_code=response_code,
                main_effects=main_eff,
                two_factor_interactions=two_fi,
                quadratic_effects=quad,
                transformation=transformation,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        max_ver = conn.execute(
            "SELECT COALESCE(MAX(version), 0) AS mv FROM doe_analyses WHERE study_id = ? AND response_code = ?",
            (study_id, response_code),
        ).fetchone()["mv"]
        new_ver = max_ver + 1
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO doe_analyses (
                study_id, response_code, version, transformation, model_config,
                results_json, adequacy_decision, adequacy_notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'Requires further investigation', '', ?)
            """,
            (
                study_id,
                response_code,
                new_ver,
                transformation,
                json.dumps({"main_effects": main_eff, "two_factor_interactions": two_fi, "quadratic_effects": quad}),
                json.dumps(res),
                now,
            ),
        )
        conn.commit()
        return {
            "id": cur.lastrowid,
            "study_id": study_id,
            "response_code": response_code,
            "version": new_ver,
            "transformation": transformation,
            "adequacy_decision": "Requires further investigation",
            "adequacy_notes": "",
            "results": res,
        }
    finally:
        conn.close()


@router.get("/api/doe-studies/{study_id}/analyses")
def list_doe_analyses(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT * FROM doe_analyses WHERE study_id = ? ORDER BY id DESC",
            (study_id,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["model_config"] = json.loads(d["model_config"])
            d["results"] = json.loads(d["results_json"])
            del d["results_json"]
            out.append(d)
        return out
    finally:
        conn.close()


@router.patch("/api/doe-analyses/{analysis_id}/adequacy")
def update_analysis_adequacy(analysis_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        decision = payload.get("adequacy_decision", "Requires further investigation")
        notes = payload.get("adequacy_notes", "")
        cur = conn.execute(
            "UPDATE doe_analyses SET adequacy_decision = ?, adequacy_notes = ? WHERE id = ?",
            (decision, notes, analysis_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Analysis not found")
        return {"id": analysis_id, "adequacy_decision": decision, "adequacy_notes": notes}
    finally:
        conn.close()


# --- Phase 7: Prediction, Optimization, Design Space & Robustness (Steps 27-30) ---
def _get_latest_models(conn, study_id: int) -> dict:
    rows = conn.execute(
        "SELECT response_code, results_json FROM doe_analyses WHERE study_id = ? ORDER BY id DESC",
        (study_id,),
    ).fetchall()
    models = {}
    for r in rows:
        rc = r["response_code"]
        if rc not in models:
            res = json.loads(r["results_json"])
            models[rc] = {c["term"]: c["estimate"] for c in res.get("coefficients", [])}
    return models


@router.post("/api/doe-studies/{study_id}/predict")
def predict_responses(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        coded_settings = payload.get("coded_settings", {})
        factor_codes = [f["code"] for f in factors]
        vec = [float(coded_settings.get(c, 0.0)) for c in factor_codes]
        preds = {rc: round(_eval_model_row(vec, factor_codes, cmap), 4) for rc, cmap in models.items()}
        return {"predictions": preds}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/optimize")
def optimize_study(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        factor_codes = [f["code"] for f in factors]
        runs_raw = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()
        runs = []
        for r in runs_raw:
            d = dict(r)
            d["coded_values"] = json.loads(d.get("coded_values") or "{}")
            d["response_values"] = json.loads(d.get("response_values") or "{}")
            runs.append(d)
        m_cfg = conn.execute("SELECT * FROM doe_models WHERE study_id = ? ORDER BY id DESC LIMIT 1", (study_id,)).fetchone()
        main_eff = bool(m_cfg["main_effects"]) if m_cfg else True
        two_fi = bool(m_cfg["two_factor_interactions"]) if m_cfg else True
        quad_eff = bool(m_cfg["quadratic_effects"]) if m_cfg else False

        models: dict[str, dict[str, float]] = {}
        if runs and factor_codes:
            for resp in responses:
                rc = resp["code"]
                try:
                    analysis = run_statistical_analysis(
                        runs=runs,
                        factor_codes=factor_codes,
                        response_code=rc,
                        main_effects=main_eff,
                        two_factor_interactions=two_fi,
                        quadratic_effects=quad_eff,
                    )
                    models[rc] = {c["term"]: c["estimate"] for c in analysis.get("coefficients", [])}
                except Exception:
                    pass
        if not models:
            models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        return optimize_desirability(factors, responses, models)
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/design-space")
def compute_design_space(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models or len(factors) < 2:
            raise HTTPException(status_code=400, detail="Need >= 2 factors and a fitted model")

        factor_codes = [f["code"] for f in factors]
        fx = payload.get("factor_x", factor_codes[0])
        fy = payload.get("factor_y", factor_codes[1])
        ix = factor_codes.index(fx)
        iy = factor_codes.index(fy)

        grid_vals = [-1.0 + 0.1 * i for i in range(21)]
        cells = []
        for gx in grid_vals:
            for gy in grid_vals:
                vec = [0.0] * len(factor_codes)
                vec[ix] = gx
                vec[iy] = gy
                feasible = True
                for resp in responses:
                    rc = resp["code"]
                    if rc not in models:
                        continue
                    y_val = _eval_model_row(vec, factor_codes, models[rc])
                    if resp["lower_spec"] is not None and y_val < resp["lower_spec"]:
                        feasible = False
                    if resp["upper_spec"] is not None and y_val > resp["upper_spec"]:
                        feasible = False
                cells.append({"x": round(gx, 2), "y": round(gy, 2), "feasible": feasible})
        return {"factor_x": fx, "factor_y": fy, "cells": cells}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/robustness")
def simulate_robustness(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        models = _get_latest_models(conn, study_id)
        if not models:
            raise HTTPException(status_code=400, detail="Fit at least one statistical model in Phase 6 first")
        return run_monte_carlo_robustness(
            factors=factors,
            responses=responses,
            models_by_resp=models,
            setpoint_coded=payload.get("setpoint_coded", {}),
            sigmas_coded=payload.get("sigmas_coded", {}),
            n_sim=int(payload.get("simulations", 5000)),
        )
    finally:
        conn.close()


# --- Phase 8: Verification, Control Strategy & Final Report (Steps 31-33) ---
@router.get("/api/doe-studies/{study_id}/confirmations")
def list_confirmations(study_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        rows = conn.execute("SELECT * FROM confirmation_runs WHERE study_id = ? ORDER BY id DESC", (study_id,)).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            for jf in ("factor_settings", "predicted_responses", "observed_responses", "prediction_errors"):
                d[jf] = json.loads(d[jf] or "{}")
            out.append(d)
        return out
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/confirmations", status_code=201)
def create_confirmation(study_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        pred = payload.get("predicted_responses", {})
        obs = payload.get("observed_responses", {})
        errors = {}
        for k, p_val in pred.items():
            if k in obs and obs[k] is not None and p_val is not None:
                err = round(float(obs[k]) - float(p_val), 4)
                pct = round(100.0 * err / max(1e-9, abs(float(p_val))), 2)
                errors[k] = {"abs_error": err, "pct_error": pct}
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO confirmation_runs (
                study_id, run_type, factor_settings, predicted_responses,
                observed_responses, prediction_errors, status, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                study_id,
                payload.get("run_type", "Predicted Optimum"),
                json.dumps(payload.get("factor_settings", {})),
                json.dumps(pred),
                json.dumps(obs),
                json.dumps(errors),
                "Verified" if obs else "Planned",
                payload.get("notes", ""),
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM confirmation_runs WHERE id = ?", (cur.lastrowid,)).fetchone()
        d = dict(row)
        for jf in ("factor_settings", "predicted_responses", "observed_responses", "prediction_errors"):
            d[jf] = json.loads(d[jf] or "{}")
        return d
    finally:
        conn.close()


@router.get("/api/projects/{project_id}/control-strategy")
def get_control_strategy(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        row = conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone()
        if not row:
            return {
                "project_id": project_id,
                "material_controls": "",
                "cpp_operating_ranges": "",
                "in_process_controls": "",
                "finished_api_specs": "",
                "analytical_monitoring": "",
                "process_monitoring": "",
                "approval_status": "Draft",
                "approved_by": "",
            }
        return dict(row)
    finally:
        conn.close()


@router.put("/api/projects/{project_id}/control-strategy")
def upsert_control_strategy(project_id: int, payload: dict):
    conn = get_connection(database.DB_PATH)
    try:
        now = _now_iso()
        conn.execute(
            """
            INSERT INTO control_strategies (
                project_id, material_controls, cpp_operating_ranges, in_process_controls,
                finished_api_specs, analytical_monitoring, process_monitoring,
                approval_status, approved_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(project_id) DO UPDATE SET
                material_controls = excluded.material_controls,
                cpp_operating_ranges = excluded.cpp_operating_ranges,
                in_process_controls = excluded.in_process_controls,
                finished_api_specs = excluded.finished_api_specs,
                analytical_monitoring = excluded.analytical_monitoring,
                process_monitoring = excluded.process_monitoring,
                approval_status = excluded.approval_status,
                approved_by = excluded.approved_by
            """,
            (
                project_id,
                payload.get("material_controls", ""),
                payload.get("cpp_operating_ranges", ""),
                payload.get("in_process_controls", ""),
                payload.get("finished_api_specs", ""),
                payload.get("analytical_monitoring", ""),
                payload.get("process_monitoring", ""),
                payload.get("approval_status", "Draft"),
                payload.get("approved_by", ""),
                now,
            ),
        )
        conn.commit()
        return dict(conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone())
    finally:
        conn.close()


@router.get("/api/projects/{project_id}/report")
def generate_development_report(project_id: int):
    conn = get_connection(database.DB_PATH)
    try:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        prod = conn.execute("SELECT * FROM products WHERE id = ?", (proj["product_id"],)).fetchone()
        qtpps = [dict(r) for r in conn.execute("SELECT * FROM ds_qtpp_items WHERE product_id = ?", (proj["product_id"],)).fetchall()]
        cqas = [dict(r) for r in conn.execute("SELECT * FROM cqas WHERE product_id = ?", (proj["product_id"],)).fetchall()]
        uos = [dict(r) for r in conn.execute("SELECT * FROM unit_operations WHERE project_id = ? ORDER BY sequence_order", (project_id,)).fetchall()]
        risks = [dict(r) for r in conn.execute("SELECT * FROM risk_assessments WHERE project_id = ?", (project_id,)).fetchall()]
        studies = [_row_to_study(r) for r in conn.execute("SELECT * FROM doe_studies WHERE project_id = ?", (project_id,)).fetchall()]
        cs_row = conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone()

        return {
            "generated_at": _now_iso(),
            "regulatory_alignment": "ICH Q8(R2), Q9(R1), Q11 (CTD 3.2.S.2.2 - 3.2.S.2.6)",
            "product": dict(prod) if prod else {},
            "project": dict(proj),
            "qtpp": qtpps,
            "cqas": cqas,
            "unit_operations": uos,
            "risk_assessments": risks,
            "doe_studies": studies,
            "control_strategy": dict(cs_row) if cs_row else {},
        }
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/new-version", status_code=201)
def create_study_version(study_id: int):
    """Snapshot an approved DOE study into doe_study_versions and bump version."""
    from app.database.base import get_session
    from app.models.doe import DoeStudyVersion

    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DOE study not found")
        study_dict = dict(study)
        old_ver = study_dict.get("version", "1.0")
        try:
            major, minor = old_ver.split(".")
            new_ver = f"{major}.{int(minor) + 1}"
        except Exception:
            new_ver = f"{old_ver}.1"
        conn.execute(
            "UPDATE doe_studies SET version = ?, design_approval_status = 'Pending Review' WHERE id = ?",
            (new_ver, study_id),
        )
        conn.commit()
    finally:
        conn.close()

    session = get_session()
    try:
        snap = DoeStudyVersion(
            study_id=study_id,
            version=old_ver,
            snapshot_json=json.dumps(study_dict),
            seed=study_dict.get("seed"),
            generation_config=study_dict.get("generation_config", "{}"),
            engine_version=study_dict.get("engine_version", "0.1.0"),
            calculation_settings=study_dict.get("calculation_settings", "{}"),
            approved_by="",
            created_at=_now_iso(),
        )
        session.add(snap)
        session.commit()
        session.refresh(snap)
        return {"snapshot_id": snap.id, "archived_version": old_ver, "new_version": new_ver}
    finally:
        session.close()


@router.get("/api/doe-studies/{study_id}/design-options")
def get_design_options(study_id: int):
    """Return available DOE design options for a study."""
    return {
        "study_id": study_id,
        "options": [
            {"id": "full_factorial", "name": "2-Level Full Factorial", "supports_curvature": False},
            {"id": "fractional_factorial", "name": "2-Level Fractional Factorial (Res IV/V)", "supports_curvature": False},
            {"id": "ccd_circumscribed", "name": "Central Composite Design (CCD - Circumscribed)", "supports_curvature": True},
            {"id": "ccd_inscribed", "name": "Central Composite Design (CCD - Inscribed)", "supports_curvature": True},
            {"id": "ccd_face_centered", "name": "Central Composite Design (CCD - Face-Centered)", "supports_curvature": True},
            {"id": "bbd", "name": "Box-Behnken Design (BBD)", "supports_curvature": True},
        ],
    }


@router.get("/api/doe-studies/{study_id}/designs")
def get_study_designs(study_id: int):
    """Return the selected design and evaluation summary for a study."""
    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DOE study not found")
        return {
            "study_id": study_id,
            "selected_design": study["selected_design"],
            "design_evaluation": json.loads(study["design_evaluation"] or "{}"),
            "design_approval_status": study["design_approval_status"],
            "seed": study["seed"] if "seed" in study.keys() else None,
        }
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/import-runs")
async def import_runs_file(study_id: int, file: UploadFile = File(...)):
    """Bulk import run results from CSV or Excel, preserving the original file."""
    from app.services.storage_service import store_uploaded_file

    if file is None:
        raise HTTPException(status_code=400, detail="File is required")

    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DOE study not found")
        if study["dataset_locked"]:
            raise HTTPException(status_code=409, detail="Released/locked dataset cannot be overwritten")

        raw = await file.read()
        stored_path = store_uploaded_file(file.filename or "import.csv", raw, subdir=f"study_{study_id}")

        fname = (file.filename or "").lower()
        rows_data = []
        if fname.endswith(".csv"):
            reader = csv.DictReader(io.StringIO(raw.decode("utf-8")))
            rows_data = list(reader)
        elif fname.endswith(".xlsx") or fname.endswith(".xls"):
            try:
                import openpyxl  # type: ignore
                wb = openpyxl.load_workbook(io.BytesIO(raw), data_only=True)
                ws = wb.active
                headers = [str(c.value).strip() if c.value is not None else "" for c in next(ws.iter_rows(min_row=1, max_row=1))]
                for r in ws.iter_rows(min_row=2, values_only=True):
                    rows_data.append(dict(zip(headers, r)))
            except ImportError as exc:
                raise HTTPException(status_code=400, detail="openpyxl required for Excel import") from exc
        else:
            raise HTTPException(status_code=400, detail="Unsupported file format; use .csv or .xlsx")

        resp_rows = conn.execute("SELECT code FROM doe_responses WHERE study_id = ?", (study_id,)).fetchall()
        resp_codes = {r["code"] for r in resp_rows}
        now = _now_iso()
        updated = 0

        for rec in rows_data:
            run_id = rec.get("run_identifier")
            if not run_id:
                continue
            existing = conn.execute(
                "SELECT * FROM doe_runs WHERE study_id = ? AND run_identifier = ?",
                (study_id, run_id),
            ).fetchone()
            if not existing:
                continue

            resp_vals = json.loads(existing["response_values"] or "{}")
            for code in resp_codes:
                if code in rec and rec[code] not in (None, ""):
                    try:
                        resp_vals[code] = float(rec[code])
                    except (TypeError, ValueError) as exc:
                        raise HTTPException(
                            status_code=422,
                            detail=f"Invalid numeric/unit value for {code} in {run_id}: {rec[code]}",
                        ) from exc

            audit = json.loads(existing["audit_log"] or "[]")
            audit.append({"action": "bulk_import", "file": stored_path, "timestamp": now})

            conn.execute(
                """
                UPDATE doe_runs
                SET response_values = ?, batch_id = COALESCE(NULLIF(?, ''), batch_id),
                    equipment_id = COALESCE(NULLIF(?, ''), equipment_id),
                    deviations = COALESCE(NULLIF(?, ''), deviations),
                    run_status = 'Completed', audit_log = ?
                WHERE id = ?
                """,
                (
                    json.dumps(resp_vals),
                    str(rec.get("batch_id") or ""),
                    str(rec.get("equipment_id") or ""),
                    str(rec.get("deviations") or ""),
                    json.dumps(audit),
                    existing["id"],
                ),
            )
            updated += 1

        conn.commit()
        return {"study_id": study_id, "updated_runs": updated, "stored_file": stored_path}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/confirmations/evaluate")
def evaluate_confirmation(study_id: int, payload: dict):
    """Evaluate observed confirmation responses against prediction intervals and log to audit_logs."""
    from fastapi import Depends
    from app.services.audit_service import record_audit_log

    predicted = payload.get("predicted_responses", {})
    observed = payload.get("observed_responses", {})
    intervals = payload.get("prediction_intervals", {})
    checks = {}
    all_inside = True
    for code, obs_val in observed.items():
        pi = intervals.get(code, {})
        lo = pi.get("pi_low")
        hi = pi.get("pi_high")
        inside = True
        if lo is not None and obs_val < lo:
            inside = False
        if hi is not None and obs_val > hi:
            inside = False
        if not inside:
            all_inside = False
        checks[code] = {
            "predicted": predicted.get(code),
            "observed": obs_val,
            "inside_pi": inside,
        }

    record_audit_log(
        actor="scientist",
        action="evaluate_confirmation",
        entity_type="doe_study",
        entity_id=study_id,
        new_value=checks,
    )
    return {"study_id": study_id, "all_inside_pi": all_inside, "checks": checks}


@router.post("/api/projects/{project_id}/control-strategy/approve")
def approve_control_strategy(project_id: int, payload: dict):
    """Final scientist/reviewer approval of control strategy (never auto-approved)."""
    from app.services.audit_service import record_audit_log

    approved_by = payload.get("approved_by", "scientist")
    conn = get_connection(database.DB_PATH)
    try:
        row = conn.execute("SELECT * FROM control_strategies WHERE project_id = ?", (project_id,)).fetchone()
        old_status = row["approval_status"] if row else "Draft"
        now = _now_iso()
        if row:
            conn.execute(
                "UPDATE control_strategies SET approval_status = 'Approved', approved_by = ? WHERE project_id = ?",
                (approved_by, project_id),
            )
        else:
            conn.execute(
                "INSERT INTO control_strategies (project_id, approval_status, approved_by, created_at) VALUES (?, 'Approved', ?, ?)",
                (project_id, approved_by, now),
            )
        conn.commit()
    finally:
        conn.close()

    record_audit_log(
        actor=approved_by,
        action="approve_control_strategy",
        entity_type="control_strategy",
        entity_id=project_id,
        old_value={"approval_status": old_status},
        new_value={"approval_status": "Approved", "approved_by": approved_by},
    )
    return {"project_id": project_id, "approval_status": "Approved", "approved_by": approved_by}


@router.post("/api/projects/{project_id}/report-pdf")
def create_project_pdf_report(project_id: int):
    """Generate a ReportLab PDF report, store it, and return signed/local download URL."""
    from app.services.audit_service import record_audit_log
    from app.services.report_service import generate_pdf_report

    conn = get_connection(database.DB_PATH)
    try:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        studies = conn.execute("SELECT name, version, selected_design FROM doe_studies WHERE project_id = ?", (project_id,)).fetchall()
        study_versions = [f"{s['name']} v{s['version']}" for s in studies]
        summary_lines = [f"Study: {s['name']} | Design: {s['selected_design']} | Version: {s['version']}" for s in studies]
        res = generate_pdf_report(
            project_name=proj["name"],
            version=proj["version"],
            study_versions=study_versions,
            summary_lines=summary_lines,
        )
    finally:
        conn.close()

    record_audit_log(
        actor="scientist",
        action="generate_pdf_report",
        entity_type="project",
        entity_id=project_id,
        new_value={"report_id": res["report_id"], "storage_path": res["storage_path"]},
    )
    return res


@router.get("/api/audit-logs")
def get_audit_logs():
    from app.services.audit_service import list_audit_logs
    return list_audit_logs()


@router.post("/api/studies/{study_id}/recommend-design")
@router.post("/studies/{study_id}/recommend-design")
def recommend_study_design(study_id: int, payload: dict = None):
    """Recommend a DOE design from accepted factors using scientific_engine.doe_advisor."""
    from scientific_engine.doe_advisor import advise_doe_design

    body = payload or {}
    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DOE study not found")
        factors = [
            dict(r)
            for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
        ]
        budget = int(body.get("run_budget", study["run_budget"] or 20))
        curvature = bool(body.get("curvature_suspected", True))
        safety_ctx = body.get("safety_context", {})
        return advise_doe_design(
            factors=factors,
            curvature_suspected=curvature,
            run_budget=budget,
            safety_context=safety_ctx,
        )
    finally:
        conn.close()


@router.post("/api/doe-analyses/{analysis_id}/explain")
def explain_doe_analysis(analysis_id: int, payload: dict = None):
    """Generate and save a validated plain-language explanation on the analysis record."""
    from app.services.explanation_service import generate_analysis_explanation

    body = payload or {}
    conn = get_connection(database.DB_PATH)
    try:
        row = conn.execute("SELECT * FROM doe_analyses WHERE id = ?", (analysis_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Analysis not found")
        results = json.loads(row["results_json"] or "{}")
        explanation = generate_analysis_explanation(results, optimum=body.get("optimum"))
        results["explanation"] = explanation
        conn.execute(
            "UPDATE doe_analyses SET results_json = ? WHERE id = ?",
            (json.dumps(results), analysis_id),
        )
        conn.commit()
        return {"analysis_id": analysis_id, **explanation}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/sequential-recommend")
def sequential_recommend(study_id: int, payload: dict = None):
    """Recommend next sequential runs using GP Expected Improvement (pending chemist approval)."""
    from scientific_engine.optimization.sequential import recommend_next_runs

    body = payload or {}
    n_next = int(body.get("n_next", 3))
    seed = int(body.get("seed", 42))
    response_code = body.get("response_code")

    conn = get_connection(database.DB_PATH)
    try:
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        runs = [dict(r) for r in conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()]
        if not factors or not responses or not runs:
            raise HTTPException(status_code=400, detail="Study must have factors, responses, and runs")

        resp = next((r for r in responses if r["code"] == response_code), responses[0])
        code = resp["code"]
        factor_codes = [f["code"] for f in factors]
        coded_X = []
        y = []
        for r in runs:
            rv = json.loads(r["response_values"] or "{}")
            if code in rv and rv[code] is not None:
                cv = json.loads(r["coded_values"] or "{}")
                coded_X.append([float(cv.get(fc, 0.0)) for fc in factor_codes])
                y.append(float(rv[code]))
        if len(y) < 2:
            raise HTTPException(status_code=400, detail="At least 2 completed runs required")

        recs = recommend_next_runs(coded_X, y, factor_codes, n_next=n_next, goal=resp["goal"], seed=seed)
        return {"study_id": study_id, "response_code": code, "status": "pending_approval", "recommended_runs": recs}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/sequential-approve", status_code=201)
def sequential_approve(study_id: int, payload: dict):
    """Chemist approves recommended sequential runs and appends them to doe_runs."""
    approved_runs = payload.get("runs", [])
    conn = get_connection(database.DB_PATH)
    try:
        max_ord = conn.execute("SELECT COALESCE(MAX(run_order), 0) AS m FROM doe_runs WHERE study_id = ?", (study_id,)).fetchone()["m"]
        added = 0
        for r in approved_runs:
            max_ord += 1
            conn.execute(
                """
                INSERT INTO doe_runs (study_id, standard_order, run_order, run_identifier, coded_values, run_status)
                VALUES (?, ?, ?, ?, ?, 'Pending')
                """,
                (study_id, max_ord, max_ord, f"SEQ-{max_ord:02d}", json.dumps(r.get("coded_settings", {}))),
            )
            added += 1
        conn.commit()
        return {"study_id": study_id, "added_runs": added, "status": "approved"}
    finally:
        conn.close()


@router.post("/api/doe-studies/{study_id}/final-report/pdf")
def download_study_final_report_pdf(study_id: int, payload: dict):
    """Generate and stream a comprehensive QbD/DOE PDF report for the study."""
    from fastapi.responses import Response
    from app.services.report_service import build_study_final_report_pdf

    conn = get_connection(database.DB_PATH)
    try:
        study_row = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study_row:
            raise HTTPException(status_code=404, detail="DOE study not found")
        study = _row_to_study(study_row)
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (study["project_id"],)).fetchone()
        prod = (
            conn.execute("SELECT * FROM products WHERE id = ?", (proj["product_id"],)).fetchone()
            if proj
            else None
        )
        qtpps = (
            [dict(r) for r in conn.execute("SELECT * FROM ds_qtpp_items WHERE product_id = ?", (proj["product_id"],)).fetchall()]
            if proj
            else []
        )
        cqas = (
            [dict(r) for r in conn.execute("SELECT * FROM cqas WHERE product_id = ?", (proj["product_id"],)).fetchall()]
            if proj
            else []
        )
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        runs = [_row_to_run(r) for r in conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()]

        analyses_raw = conn.execute(
            "SELECT * FROM doe_analyses WHERE study_id = ? ORDER BY id ASC",
            (study_id,),
        ).fetchall()
        analyses = []
        for a in analyses_raw:
            d = dict(a)
            d["results"] = json.loads(d.get("results_json") or "{}")
            analyses.append(d)

        confirmations = []
        try:
            confirmations = [
                dict(r)
                for r in conn.execute("SELECT * FROM confirmation_runs WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
            ]
        except Exception:
            confirmations = []

        pdf_bytes = build_study_final_report_pdf(
            {
                "study": study,
                "project": dict(proj) if proj else {},
                "product": dict(prod) if prod else {},
                "qtpp": qtpps,
                "cqas": cqas,
                "factors": factors,
                "responses": responses,
                "runs": runs,
                "analyses": analyses,
                "confirmations": confirmations,
                "iterations": payload.get("iterations", []),
                "approval": payload.get("approval", {}),
                "model_version": payload.get("model_version") or "N/A",
                "generated_at": _now_iso(),
            }
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="QbD_DOE_Report_Study_{study_id}.pdf"'
            },
        )
    finally:
        conn.close()


@router.get("/api/studies/{study_id}/factor-response-analysis")
def get_factor_response_analysis(study_id: int):
    """Return factor-vs-response 2D chart data for a DOE study."""
    from stats_engine import compute_factor_response_analysis

    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DOE study not found")
        factors = [dict(r) for r in conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        responses = [dict(r) for r in conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()]
        raw_runs = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()
        runs = []
        for r in raw_runs:
            d = dict(r)
            d["coded_values"] = json.loads(d["coded_values"] or "{}")
            d["actual_values"] = json.loads(d["actual_values"] or "{}")
            d["response_values"] = json.loads(d["response_values"] or "{}")
            runs.append(d)
        model_row = conn.execute("SELECT * FROM doe_models WHERE study_id = ?", (study_id,)).fetchone()
        main_eff = bool(model_row["main_effects"]) if model_row else True
        two_fi = bool(model_row["two_factor_interactions"]) if model_row else False
        quad = bool(model_row["quadratic_effects"]) if model_row else False

        try:
            return compute_factor_response_analysis(
                factors=factors,
                responses=responses,
                runs=runs,
                main_effects_flag=main_eff,
                two_factor_interactions=two_fi,
                quadratic_effects=quad,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        conn.close()


@router.get("/api/reports/qbd-doe")
def get_aggregated_qbd_doe_report(project_id: int, product_id: int = 0):
    """Return a single typed QbD + DoE report JSON for QA/RA preview."""
    from optimization_engine import optimize_desirability
    from reports.qbd_report import build_qbd_doe_report_payload

    conn = get_connection(database.DB_PATH)
    try:
        payload = build_qbd_doe_report_payload(
            conn=conn,
            project_id=project_id,
            product_id=product_id,
            now_iso_fn=_now_iso,
            compute_diagnostics_fn=compute_model_diagnostics,
            optimize_desirability_fn=optimize_desirability,
            row_to_run_fn=_row_to_run,
        )
        if payload is None:
            raise HTTPException(status_code=404, detail="Project not found")
        return payload
    finally:
        conn.close()


@router.get("/api/doe-studies/{study_id}/model-diagnostics")
def get_study_model_diagnostics(study_id: int):
    """Return full ANOVA and per-run diagnostics for every response in a DoE study."""
    from app.core.config import get_settings

    gate_enabled = get_settings().enable_model_validation_gate
    conn = get_connection(database.DB_PATH)
    try:
        study = conn.execute("SELECT id FROM doe_studies WHERE id = ?", (study_id,)).fetchone()
        if not study:
            raise HTTPException(status_code=404, detail="DoE study not found")

        factors = conn.execute("SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
        responses = conn.execute("SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (study_id,)).fetchall()
        runs_raw = conn.execute("SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (study_id,)).fetchall()
        model_row = conn.execute("SELECT * FROM doe_models WHERE study_id = ?", (study_id,)).fetchone()

        factor_codes = [f["code"] for f in factors]
        runs = [_row_to_run(r) for r in runs_raw]

        main_eff = bool(model_row["main_effects"]) if model_row else True
        two_fi = bool(model_row["two_factor_interactions"]) if model_row else True
        quad = bool(model_row["quadratic_effects"]) if model_row else False

        results = []
        for resp in responses:
            latest_ana = conn.execute(
                "SELECT transformation, model_config FROM doe_analyses WHERE study_id = ? AND response_code = ? ORDER BY version DESC LIMIT 1",
                (study_id, resp["code"]),
            ).fetchone()
            transformation = latest_ana["transformation"] if latest_ana else "None"
            r_main = main_eff
            r_2fi = two_fi
            r_quad = quad
            if latest_ana and latest_ana["model_config"]:
                try:
                    cfg = json.loads(latest_ana["model_config"])
                    r_main = bool(cfg.get("main_effects", r_main))
                    r_2fi = bool(cfg.get("two_factor_interactions", r_2fi))
                    r_quad = bool(cfg.get("quadratic_effects", r_quad))
                except (TypeError, ValueError):
                    pass

            diag = compute_model_diagnostics(
                runs=runs,
                factor_codes=factor_codes,
                response_meta=dict(resp),
                main_effects=r_main,
                two_factor_interactions=r_2fi,
                quadratic_effects=r_quad,
                transformation=transformation,
            )
            diag["validation_gate_enabled"] = gate_enabled
            results.append(diag)

        return results
    finally:
        conn.close()
