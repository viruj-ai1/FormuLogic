"""Unit tests for design evaluation (VIF, power) and design rationale."""

import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
for p in (str(ROOT_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from design_generator import evaluate_design
from reports.qbd_report import generate_design_rationale


def test_evaluate_design_vif_and_power_assumptions():
    # 2^2 full factorial + 2 center points -> orthogonal, low VIF
    coded_rows = [
        [-1.0, -1.0],
        [1.0, -1.0],
        [-1.0, 1.0],
        [1.0, 1.0],
        [0.0, 0.0],
        [0.0, 0.0],
    ]
    res = evaluate_design(coded_rows, main_effects=True, two_factor_interactions=True, quadratic_effects=False, center_points=2)
    assert res["max_vif"] < 5.0
    assert "low collinearity" in res["aliasing_summary"]
    assert "delta = 1 sigma at alpha 0.05" in res["power_summary"]


def test_rationale_zero_center_points_warns_and_no_pure_error_claim():
    text = generate_design_rationale(
        design_type="I-Optimal",
        objective="Optimization",
        factors=[{"code": "A"}, {"code": "B"}],
        responses=[{"code": "Y1"}],
        total_runs=20,
        center_points=0,
        d_efficiency=45.81,
        aliasing_summary="low collinearity (max VIF = 1.25 < 5)",
        power_summary="power to detect delta = 1 sigma at alpha 0.05 = 72.0%",
    )
    assert "0 center points, so pure error and lack of fit cannot be estimated" in text
    assert "3-5 center point replicates" in text


def test_rationale_with_center_points():
    text = generate_design_rationale(
        design_type="Central Composite Design (CCD)",
        objective="Optimization",
        factors=[{"code": "A"}, {"code": "B"}],
        responses=[{"code": "Y1"}],
        total_runs=13,
        center_points=5,
        d_efficiency=82.0,
        aliasing_summary="low collinearity (max VIF = 1.05 < 5)",
        power_summary="power to detect delta = 1 sigma at alpha 0.05 = 88.0%",
    )
    assert "5 center points, providing an independent estimate of pure error and a check for lack of fit" in text
