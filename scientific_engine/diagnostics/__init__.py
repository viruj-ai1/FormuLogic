"""Model diagnostics subpackage."""

from typing import Any, Dict, List
import numpy as np
from scipy import stats

from scientific_engine.analysis.stats import _build_terms_and_matrix, run_statistical_analysis


def run_extended_diagnostics(
    runs: List[Dict[str, Any]],
    factor_codes: List[str],
    response_code: str,
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = False,
    transformation: str = "None",
    alpha: float = 0.05,
) -> Dict[str, Any]:
    """Run statistical analysis plus Breusch-Pagan, studentized residuals, coefficient CIs, and condition number."""
    base = run_statistical_analysis(
        runs=runs,
        factor_codes=factor_codes,
        response_code=response_code,
        main_effects=main_effects,
        two_factor_interactions=two_factor_interactions,
        quadratic_effects=quadratic_effects,
        transformation=transformation,
    )
    valid_runs = [
        r for r in runs
        if r.get("run_status") not in ("Failed / Aborted", "Excluded")
        and r.get("response_values", {}).get(response_code) not in (None, "")
    ]
    coded_rows = [[float(r["coded_values"].get(c, 0.0)) for c in factor_codes] for r in valid_runs]
    _, X = _build_terms_and_matrix(coded_rows, factor_codes, main_effects, two_factor_interactions, quadratic_effects)
    n, p = X.shape
    df_resid = base["anova"]["df_residual"]
    t_crit = float(stats.t.ppf(1.0 - alpha / 2.0, df_resid)) if df_resid > 0 else 0.0

    for c in base["coefficients"]:
        margin = t_crit * c["std_error"]
        c["ci_low"] = round(c["estimate"] - margin, 4)
        c["ci_high"] = round(c["estimate"] + margin, 4)

    # Externally studentized residuals & Breusch-Pagan test
    resids = np.array([d["residual"] for d in base["diagnostics"]], dtype=float)
    leverages = np.array([d["leverage"] for d in base["diagnostics"]], dtype=float)
    ss_res = float(np.sum(resids ** 2))
    e2 = resids ** 2
    bp_stat = None
    bp_p = None
    if n > p and ss_res > 1e-12:
        e2_scaled = e2 / (ss_res / n)
        b_bp, _, _, _ = np.linalg.lstsq(X, e2_scaled, rcond=None)
        ess_bp = float(np.sum((X @ b_bp - np.mean(e2_scaled)) ** 2))
        bp_stat = round(0.5 * ess_bp, 4)
        bp_p = round(float(stats.chi2.sf(bp_stat, max(1, p - 1))), 4)

    for idx, d in enumerate(base["diagnostics"]):
        r_i = d["std_residual"]
        h_i = min(0.9999, leverages[idx])
        denom = max(1e-9, df_resid - r_i ** 2)
        d["studentized_residual"] = round(float(r_i * np.sqrt(max(0.0, (df_resid - 1) / denom))), 3) if df_resid > 1 else r_i

    return {
        **base,
        "engine_version": "0.1.0",
        "anova_ss_convention": "Type III partial SS",
        "condition_number": round(float(np.linalg.cond(X)), 3),
        "breusch_pagan": {"statistic": bp_stat, "p_value": bp_p},
    }


__all__ = ["run_statistical_analysis", "run_extended_diagnostics"]
