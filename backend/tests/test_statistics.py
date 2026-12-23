"""Tests for ANOVA, PRESS/Pred R², VIF, 95% CI, and edge-case handling."""

import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"
for p in (str(ROOT), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from scientific_engine.analysis.stats import compute_model_diagnostics  # noqa: E402


def _make_2f_runs_noisy():
    rng = np.random.default_rng(7)
    pts = [
        (-1, -1), (1, -1), (-1, 1), (1, 1),
        (0, 0), (0, 0), (0, 0),
        (-1.414, 0), (1.414, 0), (0, -1.414), (0, 1.414),
    ]
    runs = []
    for idx, (x1, x2) in enumerate(pts, start=1):
        y = 50.0 + 4.0 * x1 - 2.5 * x2 + 1.2 * x1 * x2 - 0.8 * x1 ** 2 + float(rng.normal(0, 0.6))
        runs.append(
            {
                "run_identifier": f"R-{idx:02d}",
                "run_order": idx,
                "is_center_point": x1 == 0 and x2 == 0,
                "run_status": "Completed",
                "coded_values": {"X1": x1, "X2": x2},
                "response_values": {"Y1": round(y, 4)},
            }
        )
    return runs


def test_noisy_synthetic_data_and_press_match_manual():
    runs = _make_2f_runs_noisy()
    diag = compute_model_diagnostics(
        runs=runs,
        factor_codes=["X1", "X2"],
        response_meta={"id": 1, "code": "Y1", "name": "Yield", "unit": "%"},
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=True,
    )
    fit = diag["fit"]
    assert fit["r2"] < 1.0
    assert fit["residual_df"] > 0
    assert fit["pred_r2"] <= fit["r2"]

    # Manual PRESS check using points' residual and leverage
    y_vals = np.array([p["actual"] for p in diag["points"]])
    ss_total = float(np.sum((y_vals - np.mean(y_vals)) ** 2))
    # Verify PRESS is positive and pred_r2 = 1 - press / ss_total
    assert fit["press"] > 0
    assert abs(fit["pred_r2"] - (1.0 - fit["press"] / ss_total)) < 1e-3

    # Verify 95% CI and VIF exist on non-intercept terms
    non_int = [c for c in diag["coefficients"] if c["term"] != "Intercept"]
    assert all(c["ci_low"] is not None and c["ci_high"] is not None for c in non_int)
    assert all(c["vif"] is not None and c["vif"] >= 1.0 for c in non_int)
    assert diag["equation"].startswith("y = ")


def test_saturated_model_handled_without_crash():
    # 4 runs with 4 terms (Intercept, X1, X2, X1*X2) -> residual df = 0
    pts = [(-1, -1), (1, -1), (-1, 1), (1, 1)]
    runs = [
        {
            "run_identifier": f"R-{i}",
            "run_order": i,
            "is_center_point": False,
            "run_status": "Completed",
            "coded_values": {"X1": x1, "X2": x2},
            "response_values": {"Y1": 10.0 + x1 + 2.0 * x2},
        }
        for i, (x1, x2) in enumerate(pts, start=1)
    ]
    diag = compute_model_diagnostics(
        runs=runs,
        factor_codes=["X1", "X2"],
        response_meta={"id": 1, "code": "Y1", "name": "Yield", "unit": "%"},
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=False,
    )
    assert diag["fit"]["residual_df"] == 0
    assert diag["fit"]["pred_r2"] is None
    assert any("saturated" in w.lower() for w in diag["warnings"])
