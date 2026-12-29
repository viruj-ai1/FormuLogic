"""Unit tests for DoE hard constraints and constrained optimization."""

from scientific_engine.constraints import filter_constrained_runs, is_point_feasible
from scientific_engine.optimization.optimizer import optimize_desirability


FACTORS = [
    {"code": "A", "name": "Temperature", "low_level": 20.0, "high_level": 60.0},
    {"code": "B", "name": "pH", "low_level": 6.0, "high_level": 10.0},
]


def test_linear_inequality_actual_units():
    constraints = [
        {
            "type": "linear_inequality",
            "unit_mode": "actual",
            "coeffs": {"A": 1.0},
            "op": "<=",
            "rhs": 44.0,
        }
    ]
    # A=0 -> 40°C (feasible), A=1 -> 60°C (infeasible)
    assert is_point_feasible([0.0, 0.0], FACTORS, constraints) is True
    assert is_point_feasible([1.0, 0.0], FACTORS, constraints) is False


def test_disallowed_combination_excludes_unsafe_corner():
    constraints = [
        {
            "type": "disallowed_combination",
            "unit_mode": "actual",
            "conditions": [
                {"factor": "A", "op": ">", "value": 45.0},
                {"factor": "B", "op": ">", "value": 9.0},
            ],
        }
    ]
    rows = [[-1.0, -1.0], [-1.0, 1.0], [1.0, -1.0], [1.0, 1.0]]
    res = filter_constrained_runs(rows, FACTORS, constraints)
    assert res["runs_before"] == 4
    assert res["runs_after"] == 3
    assert res["removed_count"] == 1
    assert [1.0, 1.0] not in res["rows"]
    assert res["warning"] is not None


def test_optimizer_excludes_unsafe_corner():
    # Yield increases strongly with both A and B, so unconstrained optimum is (+1, +1).
    responses = [{"code": "Y1", "name": "Yield", "goal": "Maximize", "lower_spec": 0.0, "upper_spec": 100.0}]
    models = {"Y1": {"Intercept": 50.0, "A": 20.0, "B": 20.0}}
    constraints = [
        {
            "type": "disallowed_combination",
            "unit_mode": "coded",
            "conditions": [
                {"factor": "A", "op": ">", "value": 0.5},
                {"factor": "B", "op": ">", "value": 0.5},
            ],
        }
    ]
    sols = optimize_desirability(FACTORS, responses, models, n_starts=30, seed=42, constraints=constraints)
    assert len(sols) > 0
    for s in sols:
        coded = [s["coded_settings"]["A"], s["coded_settings"]["B"]]
        assert is_point_feasible(coded, FACTORS, constraints) is True
