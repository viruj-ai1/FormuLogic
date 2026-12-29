"""Multi-stage Process Train linking and overall yield uncertainty propagation."""

from __future__ import annotations

from typing import Any, Dict, List, Mapping, Sequence
import numpy as np


def link_upstream_to_downstream(
    upstream_optimum: float,
    upstream_half_width: float,
    *,
    factor_name: str = "",
    unit: str = "",
) -> Dict[str, Any]:
    """Build a downstream factor/CMA range from an upstream study's optimum ± uncertainty."""
    opt = float(upstream_optimum)
    hw = abs(float(upstream_half_width))
    return {
        "factor_name": factor_name,
        "unit": unit,
        "low_level": round(opt - hw, 6),
        "center_level": round(opt, 6),
        "high_level": round(opt + hw, 6),
        "source": "upstream_optimum_plus_minus_uncertainty",
    }


def compute_process_train_yield(
    stages: Sequence[Mapping[str, Any]],
    n_sim: int = 10000,
    seed: int = 42,
) -> Dict[str, Any]:
    """Compute overall yield as the product of stage yields with Monte Carlo uncertainty.

    Each stage dict accepts:
      - name: str
      - yield_pct: float (0..100, e.g. 90.0 for 90%)
      - std_pct: float (optional standard deviation in percentage points, default 0.0)
    """
    if not stages:
        return {
            "stages": [],
            "overall_yield_pct": 0.0,
            "mc_mean_pct": 0.0,
            "mc_std_pct": 0.0,
            "ci_95_low_pct": 0.0,
            "ci_95_high_pct": 0.0,
            "simulations": n_sim,
        }

    rng = np.random.default_rng(seed)
    deterministic = 1.0
    mc_product = np.ones(n_sim, dtype=float)
    stage_summaries: List[Dict[str, Any]] = []

    for st in stages:
        y_pct = float(st.get("yield_pct", 100.0))
        s_pct = max(0.0, float(st.get("std_pct", 0.0)))
        frac = max(0.0, min(1.0, y_pct / 100.0))
        deterministic *= frac

        if s_pct > 0.0:
            draws = rng.normal(loc=frac, scale=s_pct / 100.0, size=n_sim)
            draws = np.clip(draws, 0.0, 1.0)
        else:
            draws = np.full(n_sim, frac, dtype=float)
        mc_product *= draws

        stage_summaries.append(
            {
                "name": str(st.get("name") or "Stage"),
                "yield_pct": round(y_pct, 4),
                "std_pct": round(s_pct, 4),
            }
        )

    mc_pct = mc_product * 100.0
    return {
        "stages": stage_summaries,
        "overall_yield_pct": round(deterministic * 100.0, 4),
        "mc_mean_pct": round(float(np.mean(mc_pct)), 4),
        "mc_std_pct": round(float(np.std(mc_pct)), 4),
        "ci_95_low_pct": round(float(np.percentile(mc_pct, 2.5)), 4),
        "ci_95_high_pct": round(float(np.percentile(mc_pct, 97.5)), 4),
        "simulations": n_sim,
    }
