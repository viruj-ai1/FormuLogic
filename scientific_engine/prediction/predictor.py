"""Response surface prediction utilities."""

import itertools
from typing import Dict, List


def _eval_model_row(
    coded_vec: List[float],
    factor_codes: List[str],
    coef_map: Dict[str, float],
) -> float:
    val = coef_map.get("Intercept", 0.0)
    k = len(factor_codes)
    for j in range(k):
        val += coef_map.get(factor_codes[j], 0.0) * coded_vec[j]
    for i, j in itertools.combinations(range(k), 2):
        val += coef_map.get(f"{factor_codes[i]}*{factor_codes[j]}", 0.0) * coded_vec[i] * coded_vec[j]
    for j in range(k):
        val += coef_map.get(f"{factor_codes[j]}^2", 0.0) * (coded_vec[j] ** 2)
    return float(val)


def predict_with_intervals(
    coded_vec: List[float],
    factor_codes: List[str],
    X_train: "np.ndarray",
    beta: "np.ndarray",
    ms_resid: float,
    alpha: float = 0.05,
) -> Dict[str, float]:
    """Predict response with (1 - alpha) confidence and prediction intervals."""
    import numpy as np
    from scipy import stats

    n, p = X_train.shape
    df_resid = max(1, n - p)
    t_crit = float(stats.t.ppf(1.0 - alpha / 2.0, df_resid))

    # Build single row matching X_train columns
    x0_cols = [1.0] + list(coded_vec)
    for i in range(len(factor_codes)):
        for j in range(i + 1, len(factor_codes)):
            if len(x0_cols) < p:
                x0_cols.append(coded_vec[i] * coded_vec[j])
    for j in range(len(factor_codes)):
        if len(x0_cols) < p:
            x0_cols.append(coded_vec[j] ** 2)
    x0 = np.array(x0_cols[:p], dtype=float)

    y_hat = float(x0 @ beta)
    xtx_inv = np.linalg.pinv(X_train.T @ X_train)
    var_mean = float(ms_resid * (x0 @ xtx_inv @ x0))
    se_mean = float(np.sqrt(max(0.0, var_mean)))
    se_pred = float(np.sqrt(max(0.0, ms_resid + var_mean)))

    return {
        "predicted": round(y_hat, 4),
        "ci_low": round(y_hat - t_crit * se_mean, 4),
        "ci_high": round(y_hat + t_crit * se_mean, 4),
        "pi_low": round(y_hat - t_crit * se_pred, 4),
        "pi_high": round(y_hat + t_crit * se_pred, 4),
    }
