"""Bioreactor / reactor scale-up verification calculations."""

from __future__ import annotations

import math
from typing import Any, Dict, List, Mapping, Sequence


def compute_scale_metrics(
    *,
    working_volume_l: float,
    impeller_diameter_m: float,
    agitation_rpm: float,
    density_kg_m3: float = 1000.0,
    viscosity_pa_s: float = 0.001,
    power_number: float = 5.0,
    kla_s_inv: float | None = None,
) -> Dict[str, float]:
    """Calculate P/V (W/m³), tip speed (m/s), Reynolds number, mixing time (s), and kLa (1/s)."""
    if working_volume_l <= 0:
        raise ValueError("working_volume_l must be greater than zero")
    if impeller_diameter_m <= 0:
        raise ValueError("impeller_diameter_m must be greater than zero")
    if agitation_rpm <= 0:
        raise ValueError("agitation_rpm must be greater than zero")

    n_rps = agitation_rpm / 60.0
    v_m3 = working_volume_l / 1000.0
    d = impeller_diameter_m

    tip_speed = math.pi * d * n_rps
    reynolds = (density_kg_m3 * n_rps * (d ** 2)) / max(1e-12, viscosity_pa_s)
    power_w = power_number * density_kg_m3 * (n_rps ** 3) * (d ** 5)
    p_per_v = power_w / v_m3
    # Simplified turbulent mixing time correlation: t_m ~ 5.9 / N * (V / D^3)^(1/3)
    mixing_time_s = (5.9 / n_rps) * ((v_m3 / (d ** 3)) ** (1.0 / 3.0))
    # Fallback empirical kLa estimate when not provided
    kla_est = float(kla_s_inv) if kla_s_inv is not None else 0.002 * (p_per_v ** 0.4)

    return {
        "p_per_v_w_m3": round(p_per_v, 4),
        "tip_speed_m_s": round(tip_speed, 4),
        "reynolds": round(reynolds, 2),
        "mixing_time_s": round(mixing_time_s, 4),
        "kla_s_inv": round(kla_est, 6),
    }


def compare_scales(
    lab: Mapping[str, Any],
    pilot: Mapping[str, Any],
    *,
    threshold_pct: float = 20.0,
) -> Dict[str, Any]:
    """Compare lab vs. pilot/plant scale metrics and flag differences exceeding threshold_pct."""
    lab_m = compute_scale_metrics(**lab)
    pilot_m = compute_scale_metrics(**pilot)
    flags: List[Dict[str, Any]] = []
    comparisons: Dict[str, Dict[str, Any]] = {}

    for key in ("p_per_v_w_m3", "tip_speed_m_s", "reynolds", "mixing_time_s", "kla_s_inv"):
        lv = lab_m[key]
        pv = pilot_m[key]
        diff_pct = abs(pv - lv) / max(1e-12, abs(lv)) * 100.0
        flagged = diff_pct > threshold_pct
        entry = {
            "lab": lv,
            "pilot": pv,
            "diff_pct": round(diff_pct, 2),
            "flagged": flagged,
        }
        comparisons[key] = entry
        if flagged:
            flags.append({"metric": key, **entry})

    return {
        "lab": lab_m,
        "pilot": pilot_m,
        "comparisons": comparisons,
        "threshold_pct": threshold_pct,
        "flagged_metrics": flags,
        "all_within_threshold": len(flags) == 0,
    }


def verify_cqa_batches(
    batches: Sequence[Mapping[str, Any]],
) -> List[Dict[str, Any]]:
    """Verify lab vs. pilot/plant CQA batch results against DoE prediction intervals.

    Each item expects: name, lab_value, pilot_value, pi_low, pi_high.
    """
    results: List[Dict[str, Any]] = []
    for b in batches:
        lo = float(b["pi_low"])
        hi = float(b["pi_high"])
        lab_v = float(b["lab_value"])
        pilot_v = float(b["pilot_value"])
        lab_pass = lo <= lab_v <= hi
        pilot_pass = lo <= pilot_v <= hi
        results.append(
            {
                "name": str(b["name"]),
                "lab_value": lab_v,
                "pilot_value": pilot_v,
                "pi_low": lo,
                "pi_high": hi,
                "lab_pass": lab_pass,
                "pilot_pass": pilot_pass,
                "overall_pass": lab_pass and pilot_pass,
            }
        )
    return results
