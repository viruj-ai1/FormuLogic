"""CMOBO (Constrained Multi-Objective Bayesian Optimization) API router."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

import database
from app.database.connection import get_connection
from optimization.cmobo.constraints import compile_constraints
from optimization.cmobo.data_adapter import adapt_doe_runs, load_study_dataset
from optimization.cmobo.model import compute_loo_cv
from optimization.cmobo.optimizer import suggest_candidates
from optimization.cmobo.schemas import CMOBORequest, ConstraintSpec, FactorSpec, ResponseSpec

router = APIRouter()

_CMOBO_JOBS: dict[str, dict[str, Any]] = {}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _ensure_cmobo_schema(conn) -> None:
    """Ensure ``cmobo_suggestion_rounds`` table and ``doe_runs.source`` column exist."""
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS cmobo_suggestion_rounds (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            experiment_id INTEGER NOT NULL REFERENCES doe_studies(id) ON DELETE CASCADE,
            seed INTEGER,
            request_json TEXT NOT NULL DEFAULT '{}',
            result_json TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL
        )
        """
    )
    cols = {
        row["name"]
        for row in conn.execute("PRAGMA table_info(doe_runs)").fetchall()
    }
    if "source" not in cols:
        conn.execute("ALTER TABLE doe_runs ADD COLUMN source TEXT DEFAULT ''")
    conn.commit()


class CMOBOSuggestPayload(BaseModel):
    """Request body for ``POST /optimization/cmobo/suggest``."""

    experiment_id: int = Field(..., description="DOE study / experiment ID.")
    factors: list[FactorSpec] = Field(default_factory=list)
    responses: list[ResponseSpec] = Field(default_factory=list)
    constraints: list[ConstraintSpec] = Field(default_factory=list)
    n_candidates: int = Field(default=5, ge=1, le=10)
    mc_samples: int = Field(default=64, ge=16)
    factor_tolerances: dict[str, float] = Field(default_factory=dict)
    seed: int | None = Field(default=42)
    run_async: bool = Field(
        default=False,
        description="If true, execute in background and return 202 with job_id.",
    )


class CMOBOFeedbackRun(BaseModel):
    """Single confirmation run result submitted via ``POST /optimization/cmobo/feedback``."""

    factors: dict[str, float] = Field(..., min_length=1)
    responses: dict[str, float] = Field(..., min_length=1)
    batch_id: str = Field(default="")
    operator: str = Field(default="Scientist")
    observations: str = Field(default="")


class CMOBOFeedbackPayload(BaseModel):
    """Request body for ``POST /optimization/cmobo/feedback``."""

    experiment_id: int = Field(..., description="DOE study / experiment ID.")
    runs: list[CMOBOFeedbackRun] = Field(..., min_length=1)


def _load_study_or_404(conn, experiment_id: int):
    row = conn.execute("SELECT * FROM doe_studies WHERE id = ?", (experiment_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Experiment {experiment_id} not found.")
    return row


def _resolve_specs_from_study(
    conn,
    experiment_id: int,
    payload: CMOBOSuggestPayload,
) -> tuple[list[FactorSpec], list[ResponseSpec]]:
    """Use payload specs if provided, otherwise fall back to study's stored factors/responses."""
    factors = list(payload.factors)
    responses = list(payload.responses)

    if not factors:
        factor_rows = conn.execute(
            "SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC",
            (experiment_id,),
        ).fetchall()
        factors = [
            FactorSpec(
                name=r["code"],
                low=float(r["low_level"]),
                high=float(r["high_level"]),
                type="discrete" if str(r["factor_type"]).lower() == "categorical" else "continuous",
            )
            for r in factor_rows
            if r["low_level"] is not None and r["high_level"] is not None
        ]

    if not responses:
        resp_rows = conn.execute(
            "SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC",
            (experiment_id,),
        ).fetchall()
        responses = [
            ResponseSpec(
                name=r["code"],
                goal=(
                    "minimize"
                    if str(r["goal"]).lower() == "minimize"
                    else "target"
                    if str(r["goal"]).lower() == "target"
                    else "maximize"
                ),
                target=r["target_value"],
                min_limit=r["lower_spec"],
                max_limit=r["upper_spec"],
                weight=float(r["weight"] or 1.0),
            )
            for r in resp_rows
        ]

    return factors, responses


def _execute_and_persist_suggest(
    payload: CMOBOSuggestPayload,
    factors: list[FactorSpec],
    responses: list[ResponseSpec],
) -> dict[str, Any]:
    """Run CMOBO suggestion, compute GP LOO-CV quality metrics, and persist round in DB."""
    conn = get_connection(database.DB_PATH)
    try:
        _ensure_cmobo_schema(conn)
        run_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC",
                (payload.experiment_id,),
            ).fetchall()
        ]
    finally:
        conn.close()

    ds = adapt_doe_runs(run_rows, factors, responses, allow_replicates=True)
    loo_metrics = compute_loo_cv(
        ds.train_X,
        ds.train_Y,
        responses,
        objective_signs=ds.objective_signs,
    )

    cmobo_req = CMOBORequest(
        study_id=payload.experiment_id,
        factors=factors,
        responses=responses,
        constraints=payload.constraints,
        observations=run_rows,
        n_candidates=payload.n_candidates,
        mc_samples=payload.mc_samples,
        factor_tolerances=payload.factor_tolerances,
        seed=payload.seed,
    )
    opt_res = suggest_candidates(cmobo_req)

    model_quality = {
        name: {
            "r2": round(m.r2, 4),
            "rmse": round(m.rmse, 4),
            "reliable": m.reliable,
        }
        for name, m in loo_metrics.items()
    }
    created_at = _now_iso()
    result_payload: dict[str, Any] = {
        "experiment_id": payload.experiment_id,
        "candidates": [c.model_dump() for c in opt_res.candidates],
        "observed_pareto_front": opt_res.observed_pareto_front,
        "model_quality": model_quality,
        "warnings": opt_res.warnings,
        "seed": payload.seed,
        "created_at": created_at,
    }

    conn = get_connection(database.DB_PATH)
    try:
        _ensure_cmobo_schema(conn)
        cur = conn.execute(
            """
            INSERT INTO cmobo_suggestion_rounds
            (experiment_id, seed, request_json, result_json, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                payload.experiment_id,
                payload.seed,
                payload.model_dump_json(),
                json.dumps(result_payload),
                created_at,
            ),
        )
        conn.commit()
        round_id = cur.lastrowid
    finally:
        conn.close()

    result_payload["round_id"] = round_id
    return result_payload


def _run_cmobo_job(
    job_id: str,
    payload: CMOBOSuggestPayload,
    factors: list[FactorSpec],
    responses: list[ResponseSpec],
) -> None:
    job = _CMOBO_JOBS.get(job_id)
    if not job:
        return
    job["status"] = "running"
    job["progress"] = 25
    try:
        result = _execute_and_persist_suggest(payload, factors, responses)
        job["status"] = "completed"
        job["progress"] = 100
        job["result"] = result
    except Exception as exc:  # pragma: no cover - defensive job failure capture
        job["status"] = "failed"
        job["error"] = str(exc)


@router.post("/optimization/cmobo/suggest")
def cmobo_suggest(payload: CMOBOSuggestPayload, background_tasks: BackgroundTasks):
    """Run CMOBO candidate suggestion (synchronously or via background job when ``run_async=True``)."""
    conn = get_connection(database.DB_PATH)
    try:
        _ensure_cmobo_schema(conn)
        _load_study_or_404(conn, payload.experiment_id)
        factors, responses = _resolve_specs_from_study(conn, payload.experiment_id, payload)
        run_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC",
                (payload.experiment_id,),
            ).fetchall()
        ]
    finally:
        conn.close()

    # Validate dataset & constraints upfront so invalid inputs return crisp 400 errors
    try:
        ds = adapt_doe_runs(run_rows, factors, responses, allow_replicates=True)
        compile_constraints(
            factors,
            responses,
            payload.constraints,
            objective_signs=ds.objective_signs,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if payload.run_async:
        job_id = uuid4().hex
        _CMOBO_JOBS[job_id] = {
            "job_id": job_id,
            "experiment_id": payload.experiment_id,
            "status": "queued",
            "progress": 0,
            "result": None,
            "error": None,
            "status_url": f"/optimization/cmobo/jobs/{job_id}",
        }
        background_tasks.add_task(_run_cmobo_job, job_id, payload, factors, responses)
        return JSONResponse(status_code=202, content=_CMOBO_JOBS[job_id])

    try:
        return _execute_and_persist_suggest(payload, factors, responses)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/optimization/cmobo/jobs/{job_id}")
def cmobo_job_status(job_id: str):
    """Return status and result for an asynchronous CMOBO suggestion job."""
    job = _CMOBO_JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="CMOBO job not found.")
    return job


@router.post("/optimization/cmobo/feedback")
def cmobo_feedback(payload: CMOBOFeedbackPayload):
    """Save confirmation run results as new ``doe_runs`` flagged ``source='cmobo_confirmation'``."""
    conn = get_connection(database.DB_PATH)
    try:
        _ensure_cmobo_schema(conn)
        _load_study_or_404(conn, payload.experiment_id)

        factor_rows = conn.execute(
            "SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC",
            (payload.experiment_id,),
        ).fetchall()
        known_factors = {r["code"]: r for r in factor_rows}

        max_row = conn.execute(
            "SELECT COALESCE(MAX(standard_order), 0) AS max_std, COALESCE(MAX(run_order), 0) AS max_run "
            "FROM doe_runs WHERE study_id = ?",
            (payload.experiment_id,),
        ).fetchone()
        next_std = int(max_row["max_std"] or 0) + 1
        next_run = int(max_row["max_run"] or 0) + 1

        added_ids: list[int] = []
        run_identifiers: list[str] = []

        for item in payload.runs:
            if known_factors:
                unknown = [k for k in item.factors if k not in known_factors]
                if unknown:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Unknown factor name(s): {', '.join(unknown)}.",
                    )

            coded_vals: dict[str, float] = {}
            for fname, val in item.factors.items():
                fmeta = known_factors.get(fname)
                if fmeta and fmeta["low_level"] is not None and fmeta["high_level"] is not None:
                    low = float(fmeta["low_level"])
                    high = float(fmeta["high_level"])
                    mid = (low + high) / 2.0
                    half = (high - low) / 2.0
                    coded_vals[fname] = round((float(val) - mid) / half, 4) if half > 0 else 0.0
                else:
                    coded_vals[fname] = 0.0

            run_id_str = f"CMOBO-{next_run:03d}"
            cur = conn.execute(
                """
                INSERT INTO doe_runs (
                    study_id, standard_order, run_order, run_identifier, block_id,
                    is_center_point, coded_values, actual_values, response_values,
                    actual_operating_conditions, batch_id, equipment_id, operator,
                    start_time, end_time, deviations, observations, run_status,
                    outlier_flag, exclusion_reason, audit_log, instructions, source
                ) VALUES (?, ?, ?, ?, 'CMOBO', 0, ?, ?, ?, '{}', ?, '', ?, '', '', '', ?, 'Completed', 0, '', '[]', 'CMOBO confirmation run', 'cmobo_confirmation')
                """,
                (
                    payload.experiment_id,
                    next_std,
                    next_run,
                    run_id_str,
                    json.dumps(coded_vals),
                    json.dumps(item.factors),
                    json.dumps(item.responses),
                    item.batch_id,
                    item.operator,
                    item.observations,
                ),
            )
            added_ids.append(int(cur.lastrowid))
            run_identifiers.append(run_id_str)
            next_std += 1
            next_run += 1

        conn.commit()
        return {
            "experiment_id": payload.experiment_id,
            "added_run_ids": added_ids,
            "run_identifiers": run_identifiers,
            "source": "cmobo_confirmation",
        }
    finally:
        conn.close()


@router.get("/optimization/cmobo/history/{experiment_id}")
def cmobo_history(experiment_id: int):
    """List previous CMOBO suggestion rounds for ``experiment_id`` (newest first)."""
    conn = get_connection(database.DB_PATH)
    try:
        _ensure_cmobo_schema(conn)
        _load_study_or_404(conn, experiment_id)
        rows = conn.execute(
            "SELECT * FROM cmobo_suggestion_rounds WHERE experiment_id = ? ORDER BY id DESC",
            (experiment_id,),
        ).fetchall()
        history = []
        for r in rows:
            res = json.loads(r["result_json"] or "{}")
            req = json.loads(r["request_json"] or "{}")
            history.append(
                {
                    "round_id": r["id"],
                    "experiment_id": r["experiment_id"],
                    "seed": r["seed"],
                    "created_at": r["created_at"],
                    "request": req,
                    "candidates": res.get("candidates", []),
                    "observed_pareto_front": res.get("observed_pareto_front", []),
                    "model_quality": res.get("model_quality", {}),
                    "warnings": res.get("warnings", []),
                }
            )
        return history
    finally:
        conn.close()
