"""Unit tests for Derringer-Suich optimizer and coded/actual conversions."""

import math
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
for p in (str(ROOT_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from optimization_engine import (
    _desirability,
    _eval_model_row,
    actual_to_coded,
    coded_to_actual,
    optimize_desirability,
)


def test_coded_actual_roundtrip_and_prediction():
    factor = {"code": "A", "low_level": 10.0, "high_level": 30.0, "center_level": 20.0}
    for coded in (-1.0, -0.5, 0.0, 0.5, 1.0):
        actual = coded_to_actual(coded, factor)
        assert math.isclose(actual_to_coded(actual, factor), coded, rel_tol=1e-9)

    # Known quadratic model: y = 98.58 - 0.6489*A + 0.4718*B - 0.8903*A^2 + 0.3025*A*B
    model = {"Intercept": 98.58, "A": -0.6489, "B": 0.4718, "A^2": -0.8903, "A*B": 0.3025}
    a_c, b_c = 0.5, -0.25
    expected = 98.58 - 0.6489 * a_c + 0.4718 * b_c - 0.8903 * (a_c ** 2) + 0.3025 * (a_c * b_c)
    assert math.isclose(_eval_model_row([a_c, b_c], ["A", "B"], model), expected, rel_tol=1e-9)


def test_spec_based_desirability():
    assert _desirability(97.0, "NLT", 98.0, None, None) == 0.0
    assert _desirability(98.0, "NLT", 98.0, None, None) == 0.0
    assert _desirability(0.15, "NMT", None, 0.10, None) == 0.0
    assert _desirability(0.0, "NMT", None, 0.10, None) == 1.0
    assert math.isclose(_desirability(100.0, "Range", 98.0, 102.0, None), 1.0)
    assert _desirability(97.5, "Range", 98.0, 102.0, None) == 0.0


def test_feasible_multi_start_top3_and_seed():
    factors = [
        {"code": "A", "low_level": 10.0, "high_level": 30.0, "center_level": 20.0},
        {"code": "B", "low_level": 1.0, "high_level": 5.0, "center_level": 3.0},
    ]
    responses = [
        {"code": "Y1", "goal": "Target", "acceptance_criteria": "98.0-102.0", "importance": 2.0},
        {"code": "Y2", "goal": "Minimize", "acceptance_criteria": "NMT 0.10", "importance": 1.0},
    ]
    models = {
        "Y1": {"Intercept": 100.0, "A": 1.0, "B": -0.5},
        "Y2": {"Intercept": 0.05, "A": 0.02, "B": 0.01},
    }
    sols = optimize_desirability(factors, responses, models, n_starts=50, seed=42)
    assert 1 <= len(sols) <= 3
    best = sols[0]
    assert best["seed"] == 42
    assert best["all_specs_met"] is True
    assert best["infeasible_within_design_space"] is False
    assert best["violated_responses"] == []
    assert best["overall_desirability"] > 0.0


def test_infeasible_design_space_flags_violations():
    factors = [{"code": "A", "low_level": 0.0, "high_level": 10.0, "center_level": 5.0}]
    responses = [
        {"code": "Y1", "goal": "Target", "acceptance_criteria": "98.0-102.0"},
        {"code": "Y2", "goal": "Minimize", "acceptance_criteria": "NMT 0.10"},
    ]
    # Y1 is always ~90 (violates 98-102)
    models = {
        "Y1": {"Intercept": 90.0, "A": 0.5},
        "Y2": {"Intercept": 0.05, "A": 0.01},
    }
    sols = optimize_desirability(factors, responses, models, n_starts=50, seed=42)
    best = sols[0]
    assert best["all_specs_met"] is False
    assert best["infeasible_within_design_space"] is True
    assert "Y1" in best["violated_responses"]
