"""Deterministic DOE Advisor turning accepted factors into a DOE recommendation."""

from typing import Any, Dict, List, Optional

from scientific_engine.knowledge import check_safety_constraints


def advise_doe_design(
    factors: List[Dict[str, Any]],
    curvature_suspected: bool = True,
    run_budget: int = 20,
    safety_context: Optional[Dict[str, float]] = None,
) -> Dict[str, Any]:
    """Recommend a DOE design, run count, plain-language reason, and safety-capped factor ranges."""
    k = len(factors)
    ctx = safety_context or {}
    capped_factors: List[Dict[str, Any]] = []
    safety_warnings: List[str] = []

    for f in factors:
        f_copy = dict(f)
        hi = f_copy.get("high_level")
        if hi is not None and ctx:
            warns = check_safety_constraints(f_copy.get("name", ""), float(hi), ctx)
            if warns:
                safety_warnings.extend(warns)
                # Cap high_level to 1.0 below the lowest applicable upper bound
                limits = [v for v in ctx.values() if isinstance(v, (int, float))]
                if limits:
                    f_copy["high_level"] = min(float(hi), min(limits) - 1.0)
        capped_factors.append(f_copy)

    if k > 5:
        design_name = "Definitive Screening Design (DSD)"
        estimated_runs = 2 * k + 3
        reason = f"Screening first because {k} factors were selected and runs are limited; follow with RSM on the top 2 to 4 factors."
        follow_up = "RSM (CCD/BBD) on top 2-4 factors"
    elif 2 <= k <= 5 and curvature_suspected:
        if k >= 3:
            design_name = "Box-Behnken Design (BBD)"
            estimated_runs = 2 * k * (k - 1) + 3
        else:
            design_name = "Central Composite Design (CCD)"
            estimated_runs = (2 ** k) + (2 * k) + 3
        reason = f"{design_name} recommended for {k} factors with suspected curvature."
        follow_up = None
    else:
        design_name = "2-Level Full Factorial"
        estimated_runs = (2 ** max(1, k)) + 2
        reason = f"2-Level Full Factorial recommended for {k} factors without quadratic curvature."
        follow_up = None

    budget_warnings: List[str] = []
    if run_budget > 0 and estimated_runs > run_budget:
        budget_warnings.append(
            f"Estimated run count ({estimated_runs}) exceeds configured run budget ({run_budget})."
        )

    return {
        "design_name": design_name,
        "estimated_runs": estimated_runs,
        "reason": reason,
        "follow_up": follow_up,
        "budget_warnings": budget_warnings,
        "safety_warnings": safety_warnings,
        "capped_factors": capped_factors,
    }
