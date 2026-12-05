"""Data adapter converting DOE study runs into normalized tensors for CMOBO."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from typing import Any, Sequence

import torch
from torch import Tensor

from .schemas import FactorSpec, ResponseSpec

DTYPE = torch.float64


@dataclass
class AdaptedDataset:
    """Container for normalized factor inputs, sign-aligned outputs, and un-normalization bounds."""

    train_X: Tensor
    train_Y: Tensor
    train_Y_raw: Tensor
    bounds: Tensor
    objective_signs: Tensor
    factor_names: list[str]
    response_names: list[str]


def normalize_X(X_raw: Tensor, bounds: Tensor) -> Tensor:
    """Scale raw factor values of shape ``(..., d)`` into ``[0, 1]^d`` using ``bounds`` ``(2, d)``."""
    lower = bounds[0]
    span = bounds[1] - bounds[0]
    return (X_raw - lower) / span


def unnormalize_X(X_unit: Tensor, bounds: Tensor) -> Tensor:
    """Map normalized ``[0, 1]^d`` points back to actual engineering units using ``bounds`` ``(2, d)``."""
    lower = bounds[0]
    span = bounds[1] - bounds[0]
    return lower + X_unit * span


def _extract_value(mapping: dict[str, Any], key: str, fallback_key: str | None = None) -> Any:
    if key in mapping:
        return mapping[key]
    if fallback_key and fallback_key in mapping:
        return mapping[fallback_key]
    return None


def _goal_sign(goal: str) -> float:
    g = (goal or "maximize").strip().lower()
    if g == "minimize":
        return -1.0
    return 1.0


def adapt_doe_runs(
    runs: Sequence[dict[str, Any]],
    factors: Sequence[FactorSpec],
    responses: Sequence[ResponseSpec],
    *,
    allow_replicates: bool = False,
) -> AdaptedDataset:
    """Convert DOE experiment run records into normalized ``train_X`` and ``train_Y`` tensors.

    All objectives are sign-flipped so that ``train_Y`` is always maximized internally
    (``+1`` for maximize/target, ``-1`` for minimize).

    Raises:
        ValueError: If fewer than ``d + 2`` valid runs exist, or on missing values,
            duplicate factor rows (unless ``allow_replicates=True``), or constant columns.
    """
    if not factors:
        raise ValueError("At least one factor is required.")
    if not responses:
        raise ValueError("At least one response is required.")

    d = len(factors)
    m = len(responses)

    lows: list[float] = []
    highs: list[float] = []
    for f in factors:
        if not math.isfinite(f.low) or not math.isfinite(f.high) or f.low >= f.high:
            raise ValueError(f"Constant or invalid bounds for factor '{f.name}': [{f.low}, {f.high}].")
        lows.append(float(f.low))
        highs.append(float(f.high))

    bounds = torch.tensor([lows, highs], dtype=DTYPE)
    signs = torch.tensor([_goal_sign(r.goal) for r in responses], dtype=DTYPE)

    # Filter out explicitly excluded/outlier runs before validation
    active_runs = [
        r
        for r in runs
        if not bool(r.get("outlier_flag")) and str(r.get("run_status", "")) != "Excluded"
    ]

    if len(active_runs) < d + 2:
        raise ValueError(
            f"At least {d + 2} runs are required for {d} factors (got {len(active_runs)})."
        )

    raw_x_rows: list[list[float]] = []
    raw_y_rows: list[list[float]] = []

    for idx, run in enumerate(active_runs):
        run_label = run.get("run_identifier") or f"row {idx + 1}"
        actual_vals = run.get("actual_values") or {}
        if isinstance(actual_vals, str):
            actual_vals = json.loads(actual_vals or "{}")
        resp_vals = run.get("response_values") or {}
        if isinstance(resp_vals, str):
            resp_vals = json.loads(resp_vals or "{}")

        # Support flat dicts as well as DOE actual_values/response_values dicts
        x_source = actual_vals if actual_vals else run
        y_source = resp_vals if resp_vals else run

        x_row: list[float] = []
        for f in factors:
            val = _extract_value(x_source, f.name)
            if val is None or val == "":
                raise ValueError(f"Missing factor value '{f.name}' in {run_label}.")
            try:
                num = float(val)
            except (TypeError, ValueError) as exc:
                raise ValueError(f"Non-numeric factor value '{f.name}' in {run_label}: {val}") from exc
            if not math.isfinite(num):
                raise ValueError(f"Non-finite factor value '{f.name}' in {run_label}: {val}")
            x_row.append(num)

        y_row: list[float] = []
        for resp in responses:
            val = _extract_value(y_source, resp.name)
            if val is None or val == "":
                raise ValueError(f"Missing response value '{resp.name}' in {run_label}.")
            try:
                num = float(val)
            except (TypeError, ValueError) as exc:
                raise ValueError(f"Non-numeric response value '{resp.name}' in {run_label}: {val}") from exc
            if not math.isfinite(num):
                raise ValueError(f"Non-finite response value '{resp.name}' in {run_label}: {val}")
            y_row.append(num)

        raw_x_rows.append(x_row)
        raw_y_rows.append(y_row)

    X_raw = torch.tensor(raw_x_rows, dtype=DTYPE)
    train_Y_raw = torch.tensor(raw_y_rows, dtype=DTYPE)
    train_X = normalize_X(X_raw, bounds)

    # Check duplicate factor rows
    if not allow_replicates:
        rounded = [tuple(round(v, 9) for v in row) for row in train_X.tolist()]
        if len(set(rounded)) < len(rounded):
            raise ValueError("Duplicate factor rows detected in DOE dataset.")

    # Check constant factor columns
    x_span = train_X.max(dim=0).values - train_X.min(dim=0).values
    for j, f in enumerate(factors):
        if float(x_span[j]) <= 1e-12:
            raise ValueError(f"Constant factor column detected for '{f.name}'.")

    # Check constant response columns
    y_span = train_Y_raw.max(dim=0).values - train_Y_raw.min(dim=0).values
    for k, resp in enumerate(responses):
        if float(y_span[k]) <= 1e-12:
            raise ValueError(f"Constant response column detected for '{resp.name}'.")

    train_Y = train_Y_raw * signs.unsqueeze(0)

    return AdaptedDataset(
        train_X=train_X,
        train_Y=train_Y,
        train_Y_raw=train_Y_raw,
        bounds=bounds,
        objective_signs=signs,
        factor_names=[f.name for f in factors],
        response_names=[r.name for r in responses],
    )


def load_study_dataset(
    study_id: int,
    *,
    allow_replicates: bool = True,
) -> AdaptedDataset:
    """Load factors, responses, and runs for ``study_id`` from the existing DOE SQLite layer."""
    import database
    from app.database.connection import get_connection

    conn = get_connection(database.DB_PATH)
    try:
        factor_rows = conn.execute(
            "SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC",
            (study_id,),
        ).fetchall()
        resp_rows = conn.execute(
            "SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC",
            (study_id,),
        ).fetchall()
        run_rows = conn.execute(
            "SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC",
            (study_id,),
        ).fetchall()
    finally:
        conn.close()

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
    runs = [dict(r) for r in run_rows]
    return adapt_doe_runs(runs, factors, responses, allow_replicates=allow_replicates)
