"""DOE Design Evaluation Engine."""

from typing import Any, Dict, List
import numpy as np

from scientific_engine.doe.generator import _build_model_matrix


def evaluate_design(
    coded_rows: List[List[float]],
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = False,
    center_points: int = 0,
) -> Dict[str, Any]:
    """Compute Step 14 design evaluation metrics."""
    X = _build_model_matrix(coded_rows, main_effects, two_factor_interactions, quadratic_effects)
    n, p = X.shape
    rank = int(np.linalg.matrix_rank(X))
    estimable = rank >= p and n >= p
    residual_df = max(0, n - p)

    xtx = X.T @ X
    sign, logdet = np.linalg.slogdet(xtx)
    if estimable and sign > 0:
        d_eff = float(100.0 * np.exp(logdet / p) / n)
        xtx_inv = np.linalg.pinv(xtx)
        pred_vars = np.diag(X @ xtx_inv @ X.T)
        avg_pred_var = float(np.mean(pred_vars))
        max_pred_var = float(np.max(pred_vars))
    else:
        d_eff = 0.0
        avg_pred_var = 0.0
        max_pred_var = 0.0

    # Effect correlation (excluding intercept)
    max_corr = 0.0
    if X.shape[1] > 2:
        X_no_int = X[:, 1:]
        norms = np.linalg.norm(X_no_int, axis=0)
        valid = norms > 1e-9
        if np.sum(valid) > 1:
            Xn = X_no_int[:, valid] / norms[valid]
            corr_mat = np.abs(Xn.T @ Xn)
            np.fill_diagonal(corr_mat, 0.0)
            max_corr = float(np.max(corr_mat))

    aliasing = "Minimal / Orthogonal" if max_corr < 0.15 else (
        "Moderate correlation between effects" if max_corr < 0.5 else "Significant aliasing / collinearity"
    )
    power_est = "High (>85%)" if (residual_df >= 5 and d_eff >= 40) else (
        "Moderate (65-85%)" if residual_df >= 3 else "Low (increase runs)"
    )

    return {
        "num_runs": n,
        "num_coefficients": p,
        "residual_df": residual_df,
        "center_points": center_points,
        "replicates": 0,
        "estimable": estimable,
        "d_efficiency": round(d_eff, 2),
        "max_effect_correlation": round(max_corr, 3),
        "avg_prediction_variance": round(avg_pred_var, 3),
        "max_prediction_variance": round(max_pred_var, 3),
        "aliasing_summary": aliasing,
        "power_summary": power_est,
    }


def evaluate_design_detailed(
    coded_rows: List[List[float]],
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = False,
    center_points: int = 0,
) -> Dict[str, Any]:
    """Extended design evaluation with condition number, A-efficiency, and unestimable metrics."""
    base = evaluate_design(
        coded_rows,
        main_effects=main_effects,
        two_factor_interactions=two_factor_interactions,
        quadratic_effects=quadratic_effects,
        center_points=center_points,
    )
    X = _build_model_matrix(coded_rows, main_effects, two_factor_interactions, quadratic_effects)
    n, p = X.shape
    rank = int(np.linalg.matrix_rank(X))
    unestimable: List[str] = []

    if rank < p or n < p:
        unestimable.extend(["d_efficiency", "a_efficiency", "condition_number", "prediction_variance"])
        cond_num = None
        a_eff = 0.0
    else:
        cond_num = round(float(np.linalg.cond(X)), 3)
        xtx_inv = np.linalg.inv(X.T @ X)
        trace_inv = float(np.trace(xtx_inv))
        a_eff = round(float(100.0 * p / (n * trace_inv)), 2) if trace_inv > 0 else 0.0

    if base["residual_df"] == 0:
        unestimable.append("pure_error_and_lack_of_fit")

    return {
        **base,
        "rank": rank,
        "condition_number": cond_num,
        "a_efficiency": a_eff,
        "unestimable_metrics": unestimable,
    }
