import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scientific_engine.analysis.stats import run_statistical_analysis
from scientific_engine.optimization.optimizer import optimize_desirability


def test_demo_study3_formula_recovers_main_effects_and_moves_from_center():
    """Verify the demo-data relationship yields R^2 > 0.9 and moves away from center."""
    runs = []
    for a in (-1.0, 1.0):
        for b in (-1.0, 1.0):
            for c in (-1.0, 1.0):
                for d in (-1.0, 1.0):
                    y1 = 98.8 + 0.45 * a + 0.30 * d - 0.20 * c + 0.12 * a * d
                    runs.append(
                        {
                            "run_identifier": f"RUN-{len(runs)+1:03d}",
                            "run_order": len(runs) + 1,
                            "coded_values": {"A": a, "B": b, "C": c, "D": d},
                            "response_values": {"Y1": y1},
                        }
                    )

    analysis = run_statistical_analysis(
        runs=runs,
        factor_codes=["A", "B", "C", "D"],
        response_code="Y1",
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=False,
    )
    assert analysis["quality"]["r2"] > 0.9

    coef_map = {c["term"]: c["estimate"] for c in analysis["coefficients"]}
    factors = [
        {"code": "A", "low_level": 80.0, "high_level": 120.0, "center_level": 100.0},
        {"code": "B", "low_level": -15.0, "high_level": -5.0, "center_level": -10.0},
        {"code": "C", "low_level": 10.0, "high_level": 30.0, "center_level": 20.0},
        {"code": "D", "low_level": 2.0, "high_level": 2.6, "center_level": 2.3},
    ]
    responses = [
        {
            "code": "Y1",
            "goal": "Maximize",
            "lower_spec": 98.0,
            "upper_spec": 100.0,
            "target_value": None,
            "weight": 5,
        }
    ]
    opt = optimize_desirability(factors, responses, {"Y1": coef_map}, n_starts=25, seed=42)
    best = opt[0]
    assert best["actual_settings"]["A"] > 110.0
    assert best["actual_settings"]["D"] > 2.4
    assert best["actual_settings"]["C"] < 15.0
