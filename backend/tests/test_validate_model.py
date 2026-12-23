"""Unit tests for shared validate_model in scientific_engine / backend.stats_engine."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(ROOT / "backend"))

from stats_engine import MODEL_VALIDATION_THRESHOLDS, get_remediation, validate_model  # noqa: E402


def _base_passing_stats():
    return {
        "fit": {
            "r2": 0.96,
            "adj_r2": 0.93,
            "pred_r2": 0.85,
            "adequate_precision": 18.5,
            "model_p_value": 0.0002,
            "lack_of_fit_p": 0.42,
            "residual_df": 10,
        },
        "points": [
            {"run_number": 1, "cooks_distance": 0.12},
            {"run_number": 2, "cooks_distance": 0.35},
        ],
    }


def test_validate_model_all_pass():
    res = validate_model(_base_passing_stats())
    assert res["verdict"] == "Acceptable"
    assert all(c["status"] == "pass" for c in res["checks"])


def test_validate_model_fail_model_p():
    stats = _base_passing_stats()
    stats["fit"]["model_p_value"] = 0.08
    res = validate_model(stats)
    assert res["verdict"] == "Not acceptable"
    p_check = next(c for c in res["checks"] if c["key"] == "model_p")
    assert p_check["status"] == "fail"


def test_validate_model_fail_negative_pred_r2():
    stats = _base_passing_stats()
    stats["fit"]["pred_r2"] = -0.15
    res = validate_model(stats)
    assert res["verdict"] == "Not acceptable"
    c = next(c for c in res["checks"] if c["key"] == "pred_r2")
    assert c["status"] == "fail"


def test_validate_model_fail_adequate_precision():
    stats = _base_passing_stats()
    stats["fit"]["adequate_precision"] = 3.2
    res = validate_model(stats)
    assert res["verdict"] == "Not acceptable"
    c = next(c for c in res["checks"] if c["key"] == "adequate_precision")
    assert c["status"] == "fail"


def test_validate_model_warn_low_pred_r2():
    stats = _base_passing_stats()
    stats["fit"]["pred_r2"] = 0.42
    stats["fit"]["adj_r2"] = 0.55
    res = validate_model(stats)
    assert res["verdict"] == "Acceptable with warnings"
    c = next(c for c in res["checks"] if c["key"] == "pred_r2")
    assert c["status"] == "warn"


def test_validate_model_warn_r2_gap():
    stats = _base_passing_stats()
    stats["fit"]["adj_r2"] = 0.92
    stats["fit"]["pred_r2"] = 0.65
    res = validate_model(stats)
    assert res["verdict"] == "Acceptable with warnings"
    c = next(c for c in res["checks"] if c["key"] == "r2_gap")
    assert c["status"] == "warn"


def test_validate_model_warn_lack_of_fit():
    stats = _base_passing_stats()
    stats["fit"]["lack_of_fit_p"] = 0.01
    res = validate_model(stats)
    assert res["verdict"] == "Acceptable with warnings"
    c = next(c for c in res["checks"] if c["key"] == "lack_of_fit_p")
    assert c["status"] == "warn"


def test_validate_model_not_estimable_lack_of_fit():
    stats = _base_passing_stats()
    stats["fit"]["lack_of_fit_p"] = None
    res = validate_model(stats)
    assert res["verdict"] == "Acceptable"
    c = next(c for c in res["checks"] if c["key"] == "lack_of_fit_p")
    assert c["status"] == "not_estimable"
    assert c["reason"] == "not estimable"


def test_validate_model_warn_residual_df():
    stats = _base_passing_stats()
    stats["fit"]["residual_df"] = 6
    res = validate_model(stats)
    assert res["verdict"] == "Acceptable with warnings"
    c = next(c for c in res["checks"] if c["key"] == "residual_df")
    assert c["status"] == "warn"
    assert "low" in c["reason"].lower()

    stats["fit"]["residual_df"] = 3
    res2 = validate_model(stats)
    assert res2["verdict"] == "Acceptable with warnings"
    c2 = next(c for c in res2["checks"] if c["key"] == "residual_df")
    assert c2["status"] == "warn"


def test_validate_model_warn_cooks_distance():
    stats = _base_passing_stats()
    stats["points"] = [
        {"run_number": 4, "cooks_distance": 1.45},
        {"run_number": 9, "cooks_distance": 1.12},
    ]
    res = validate_model(stats)
    assert res["verdict"] == "Acceptable with warnings"
    c = next(c for c in res["checks"] if c["key"] == "cooks_distance")
    assert c["status"] == "warn"
    assert c["flagged_runs"] == [4, 9]
    assert "4" in c["reason"] and "9" in c["reason"]


def test_validate_model_thresholds_override():
    assert MODEL_VALIDATION_THRESHOLDS["adeq_precision_min"] == 4.0
    stats = _base_passing_stats()
    stats["fit"]["adequate_precision"] = 3.5
    res = validate_model(stats, thresholds={"adeq_precision_min": 3.0})
    assert res["verdict"] == "Acceptable"


def test_get_remediation_all_check_ids():
    check_ids = [
        "pred_r2",
        "pred_r2_low",
        "pred_r2_negative",
        "r2_gap",
        "adj_pred_gap_high",
        "r2_low",
        "adj_r2_low",
        "cooks_distance",
        "cooks_distance_high",
        "residual_pattern",
        "non_constant_variance",
        "residual_df",
        "residual_df_low",
        "model_p",
        "model_p_not_significant",
        "adequate_precision",
        "adequate_precision_low",
        "lack_of_fit_p",
        "lack_of_fit_significant",
    ]
    for cid in check_ids:
        rem = get_remediation(cid, response_id="Y1", context={"flagged_runs": [4]})
        assert rem["why"], f"Missing why for {cid}"
        assert rem["action"], f"Missing action for {cid}"
        assert rem["route"]["page"], f"Missing route.page for {cid}"
        assert rem["route"]["response_id"] == "Y1"


def test_validate_model_includes_remediation_on_fail_and_warn():
    stats = _base_passing_stats()
    stats["response"] = {"code": "Y1", "name": "API Chemical Assay"}
    stats["fit"]["pred_r2"] = -0.20
    stats["fit"]["adj_r2"] = 0.40
    res = validate_model(stats)
    assert res["verdict"] == "Not acceptable"
    pred_check = next(c for c in res["checks"] if c["key"] == "pred_r2")
    assert pred_check["severity"] == "fail"
    assert pred_check["why"]
    assert pred_check["action"] == "Review model terms"
    assert pred_check["route"]["page"] == "/doe-studies"
    assert pred_check["route"]["response_id"] == "Y1"
    assert pred_check["route"]["highlight"] == "coefficients"
