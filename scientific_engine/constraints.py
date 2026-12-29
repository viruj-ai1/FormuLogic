"""Hard constraint evaluation and filtering for DoE designs and optimization."""

from __future__ import annotations

from typing import Any, Dict, List, Mapping, Optional, Sequence


def _coded_to_actual(factor: Mapping[str, Any], coded_val: float) -> float:
    lo = factor.get("low_level")
    hi = factor.get("high_level")
    if lo is None or hi is None:
        return coded_val
    lo_f, hi_f = float(lo), float(hi)
    mid = 0.5 * (lo_f + hi_f)
    half = 0.5 * (hi_f - lo_f)
    return mid + coded_val * half


def _point_values(
    coded_point: Sequence[float],
    factors: Sequence[Mapping[str, Any]],
    unit_mode: str = "coded",
) -> Dict[str, float]:
    values: Dict[str, float] = {}
    for idx, f in enumerate(factors):
        if idx >= len(coded_point):
            break
        code = str(f.get("code") or f"X{idx + 1}")
        cv = float(coded_point[idx])
        values[code] = _coded_to_actual(f, cv) if unit_mode == "actual" else cv
    return values


def _compare(lhs: float, op: str, rhs: float, tol: float = 1e-9) -> bool:
    if op == "<=":
        return lhs <= rhs + tol
    if op == "<":
        return lhs < rhs - tol
    if op == ">=":
        return lhs >= rhs - tol
    if op == ">":
        return lhs > rhs + tol
    if op == "==":
        return abs(lhs - rhs) <= tol
    raise ValueError(f"Unsupported operator: {op}")


def is_point_feasible(
    coded_point: Sequence[float],
    factors: Sequence[Mapping[str, Any]],
    constraints: Optional[Sequence[Mapping[str, Any]]],
) -> bool:
    """Return True if a coded point satisfies all hard constraints."""
    if not constraints:
        return True

    for c in constraints:
        ctype = c.get("type")
        unit_mode = str(c.get("unit_mode") or "coded").lower()
        vals = _point_values(coded_point, factors, unit_mode)

        if ctype == "linear_inequality":
            coeffs: Mapping[str, Any] = c.get("coeffs") or {}
            lhs = sum(float(w) * vals.get(str(code), 0.0) for code, w in coeffs.items())
            op = str(c.get("op") or "<=")
            rhs = float(c.get("rhs", 0.0))
            if not _compare(lhs, op, rhs):
                return False

        elif ctype == "disallowed_combination":
            conditions: Sequence[Mapping[str, Any]] = c.get("conditions") or []
            if conditions and all(
                _compare(
                    vals.get(str(cond.get("factor")), 0.0),
                    str(cond.get("op") or ">="),
                    float(cond.get("value", 0.0)),
                )
                for cond in conditions
            ):
                return False

    return True


def filter_constrained_runs(
    coded_rows: Sequence[Sequence[float]],
    factors: Sequence[Mapping[str, Any]],
    constraints: Optional[Sequence[Mapping[str, Any]]],
) -> Dict[str, Any]:
    """Filter out runs that violate hard constraints and report design impact."""
    runs_before = len(coded_rows)
    if not constraints:
        return {
            "rows": [list(r) for r in coded_rows],
            "runs_before": runs_before,
            "runs_after": runs_before,
            "removed_count": 0,
            "warning": None,
        }

    kept = [list(r) for r in coded_rows if is_point_feasible(r, factors, constraints)]
    runs_after = len(kept)
    removed = runs_before - runs_after
    warning: Optional[str] = None
    if removed > 0:
        warning = (
            f"Hard constraints removed {removed} run(s) "
            f"({runs_before} before -> {runs_after} after). "
            "Design quality / power may be reduced; consider augmenting or adjusting ranges."
        )
    return {
        "rows": kept,
        "runs_before": runs_before,
        "runs_after": runs_after,
        "removed_count": removed,
        "warning": warning,
    }
