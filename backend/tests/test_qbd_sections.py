"""Tests for MODR Design Space, Control Strategy, and Confirmation Run Plan."""

import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
for p in (str(ROOT_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from reports.qbd_sections import (
    build_confirmation_run_plan,
    build_control_strategy,
    compute_modr_design_space,
)


def test_modr_control_strategy_and_confirmation_plan(tmp_path):
    factors = [
        {"code": "A", "name": "Temp", "unit": "C", "low_level": 80.0, "high_level": 120.0, "center_level": 100.0},
        {"code": "B", "name": "Time", "unit": "min", "low_level": 10.0, "high_level": 30.0, "center_level": 20.0},
    ]
    responses = [
        {"code": "Y1", "name": "Assay", "lower_spec": 98.0, "upper_spec": 102.0},
    ]
    models = {"Y1": {"Intercept": 100.0, "A": 1.0, "B": 0.2}}
    opt_coded = {"A": 0.0, "B": 0.0}

    modr = compute_modr_design_space(
        factors, responses, models, opt_coded, rmse_by_resp={"Y1": 0.2},
        out_dir=tmp_path, n_samples=2000, n_mc=1000, seed=42
    )
    assert modr["feasible_count"] > 0
    assert 0.0 < modr["optimum_pos_monte_carlo"] <= 1.0
    assert Path(modr["overlay_plot_path"]).exists()

    anova_by_resp = {
        "Y1": {
            "rmse": 0.2,
            "coefficients": [
                {"term": "A", "coef": 1.0, "p_value": 0.001},
                {"term": "B", "coef": 0.1, "p_value": 0.45},
            ],
        }
    }
    cs = build_control_strategy(factors, responses, anova_by_resp, modr["par_ranges"])
    assert cs["parameters"][0]["classification"] == "CPP"
    assert cs["parameters"][1]["classification"] == "Non-Critical"
    assert len(cs["fixed_parameters_not_studied"]) == 3

    plan = build_confirmation_run_plan(factors, opt_coded, modr["par_ranges"], {"Y1": (99.4, 100.6)})
    assert len(plan["runs"]) == 5
    assert sum(1 for r in plan["runs"] if r["run_type"] == "Optimum") == 3
    assert all(r["pass_fail"] is None for r in plan["runs"])
