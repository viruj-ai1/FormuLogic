"""Unit tests for 95% CI, 95% PI, and SE of prediction."""

import math
import sys
from pathlib import Path
import numpy as np
import pytest
from scipy import stats

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
for p in (str(ROOT_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from stats_engine import _build_terms_and_matrix, predict_with_intervals


def test_predict_with_intervals_matches_analytical_and_statsmodels():
    rng = np.random.default_rng(7)
    coded_rows = rng.uniform(-1.0, 1.0, size=(16, 2)).tolist()
    y_values = [10.0 + 2.5 * r[0] - 1.2 * r[1] + 0.8 * r[0] * r[1] + float(rng.normal(0, 0.2)) for r in coded_rows]
    x0 = [0.25, -0.5]

    res = predict_with_intervals(
        x0, ["A", "B"], coded_rows, y_values,
        main_effects=True, two_factor_interactions=True, quadratic_effects=False, alpha=0.05
    )

    _, X = _build_terms_and_matrix(coded_rows, ["A", "B"], True, True, False)
    _, X0 = _build_terms_and_matrix([x0], ["A", "B"], True, True, False)

    try:
        import statsmodels.api as sm
        sm_res = sm.OLS(y_values, X).fit().get_prediction(X0[0]).summary_frame(alpha=0.05)
        assert math.isclose(res["predicted"], float(sm_res["mean"].iloc[0]), abs_tol=1e-3)
        assert math.isclose(res["ci_low"], float(sm_res["mean_ci_lower"].iloc[0]), abs_tol=1e-3)
        assert math.isclose(res["ci_high"], float(sm_res["mean_ci_upper"].iloc[0]), abs_tol=1e-3)
        assert math.isclose(res["pi_low"], float(sm_res["obs_ci_lower"].iloc[0]), abs_tol=1e-3)
        assert math.isclose(res["pi_high"], float(sm_res["obs_ci_upper"].iloc[0]), abs_tol=1e-3)
    except ImportError:
        # Exact analytical verification when statsmodels is not installed
        y_arr = np.array(y_values)
        beta = np.linalg.lstsq(X, y_arr, rcond=None)[0]
        mse = np.sum((y_arr - X @ beta) ** 2) / (len(y_arr) - X.shape[1])
        lev = float(X0[0] @ np.linalg.pinv(X.T @ X) @ X0[0])
        t_crit = float(stats.t.ppf(0.975, df=len(y_arr) - X.shape[1]))
        y_hat = float(X0[0] @ beta)
        se_pred = math.sqrt(mse * (1.0 + lev))
        assert math.isclose(res["predicted"], y_hat, abs_tol=1e-3)
        assert math.isclose(res["se_pred"], se_pred, abs_tol=1e-3)
        assert math.isclose(res["pi_low"], y_hat - t_crit * se_pred, abs_tol=1e-3)
        assert math.isclose(res["pi_high"], y_hat + t_crit * se_pred, abs_tol=1e-3)
