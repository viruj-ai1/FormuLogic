"""DOE Design Evaluation Engine."""

from typing import Any, Dict, List
import numpy as np
from scipy.stats import f as f_dist, ncf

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

    # Effect correlation and max VIF (excluding intercept)
    max_corr = 0.0
    max_vif = 1.0
    if X.shape[1] > 2:
        X_no_int = X[:, 1:]
        norms = np.linalg.norm(X_no_int, axis=0)
        valid = norms > 1e-9
        if np.sum(valid) > 1:
            Xn = X_no_int[:, valid] / norms[valid]
            corr_mat = np.abs(Xn.T @ Xn)
            np.fill_diagonal(corr_mat, 0.0)
            max_corr = float(np.max(corr_mat))
            # VIF from correlation matrix of standardized predictors
            X_std = X_no_int[:, valid]
            X_std = X_std - np.mean(X_std, axis=0)
            std_norms = np.linalg.norm(X_std, axis=0)
            if np.all(std_norms > 1e-9):
                R = (X_std / std_norms).T @ (X_std / std_norms)
                vifs = np.diag(np.linalg.pinv(R))
                max_vif = float(np.max(vifs))

    if max_vif < 5.0:
        aliasing = f"low collinearity (max VIF = {max_vif:.2f} < 5)"
    elif max_vif <= 10.0:
        aliasing = f"moderate collinearity (max VIF = {max_vif:.2f}, 5-10)"
    else:
        aliasing = f"high collinearity (max VIF = {max_vif:.2f} > 10)"

    if residual_df > 0 and estimable and avg_pred_var > 0:
        alpha = 0.05
        f_crit = float(f_dist.ppf(1.0 - alpha, 1, residual_df))
        # Noncentrality parameter for detecting delta = 1 sigma
        ncp = 1.0 / max(1e-9, avg_pred_var)
        power_val = float(1.0 - ncf.cdf(f_crit, 1, residual_df, ncp))
        power_est = f"power to detect delta = 1 sigma at alpha {alpha} = {power_val * 100:.1f}%"
    else:
        power_est = "power to detect delta = 1 sigma at alpha 0.05 = N/A (insufficient residual df)"

    return {
        "num_runs": n,
        "num_coefficients": p,
        "residual_df": residual_df,
        "center_points": center_points,
        "replicates": 0,
        "estimable": estimable,
        "d_efficiency": round(d_eff, 2),
        "max_effect_correlation": round(max_corr, 3),
        "max_vif": round(max_vif, 3),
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
