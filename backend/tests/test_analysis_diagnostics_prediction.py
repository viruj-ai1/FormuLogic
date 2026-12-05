"""Tests for extended diagnostics (BP, studentized residuals, CIs, condition number), model comparison, and prediction intervals."""

import json
from pathlib import Path

import numpy as np
import pytest

from scientific_engine.analysis.stats import _build_terms_and_matrix, compare_models
from scientific_engine.diagnostics import run_extended_diagnostics
from scientific_engine.prediction.predictor import predict_with_intervals

ROOT = Path(__file__).resolve().parents[2]


def _load_ref():
    ds = json.loads((ROOT / "validation/datasets/ccd_2factor_reference.json").read_text())
    exp = json.loads((ROOT / "validation/expected_results/ccd_2factor_expected.json").read_text())
    return ds, exp


def test_extended_diagnostics_and_reference_tolerances():
    ds, exp = _load_ref()
    res = run_extended_diagnostics(
        runs=ds["runs"],
        factor_codes=ds["factor_codes"],
        response_code=ds["response_code"],
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=True,
    )
    assert res["anova_ss_convention"] == "Type III partial SS"
    assert res["engine_version"] == "0.1.0"
    assert res["condition_number"] > 0
    assert res["breusch_pagan"]["statistic"] is not None
    assert res["quality"]["r2"] >= exp["r2_min"]

    coef_map = {c["term"]: c for c in res["coefficients"]}
    for term, expected_est in exp["coefficients"].items():
        assert coef_map[term]["estimate"] == pytest.approx(expected_est, abs=1e-3)
        assert coef_map[term]["ci_low"] <= coef_map[term]["estimate"] <= coef_map[term]["ci_high"]

    for d in res["diagnostics"]:
        assert "studentized_residual" in d


def test_model_comparison_no_stepwise():
    ds, _ = _load_ref()
    candidates = [
        {"main_effects": True, "two_factor_interactions": False, "quadratic_effects": False},
        {"main_effects": True, "two_factor_interactions": True, "quadratic_effects": False},
        {"main_effects": True, "two_factor_interactions": True, "quadratic_effects": True},
    ]
    comp = compare_models(ds["runs"], ds["factor_codes"], ds["response_code"], candidates)
    assert len(comp) == 3
    assert comp[2]["r2"] > comp[0]["r2"]
    assert "aic" in comp[2] and "bic" in comp[2]


def test_prediction_with_ci_and_pi():
    ds, _ = _load_ref()
    coded_rows = [[r["coded_values"]["A"], r["coded_values"]["B"]] for r in ds["runs"]]
    y = np.array([r["response_values"]["Y1"] for r in ds["runs"]], dtype=float)
    _, X = _build_terms_and_matrix(coded_rows, ["A", "B"], True, True, True)
    beta, _, _, _ = np.linalg.lstsq(X, y, rcond=None)
    ms_resid = float(np.sum((y - X @ beta) ** 2) / (len(y) - X.shape[1]))

    pred = predict_with_intervals([0.0, 0.0], ["A", "B"], X, beta, ms_resid)
    assert pred["pi_low"] < pred["ci_low"] <= pred["predicted"] <= pred["ci_high"] < pred["pi_high"]
