"""Unit tests for categorical factor enumeration in optimize_desirability."""

from scientific_engine.optimization.optimizer import optimize_desirability


def test_two_level_and_three_level_categorical_enumeration():
    factors = [
        {"code": "A", "name": "Temperature", "factor_type": "Continuous", "low_level": 25.0, "high_level": 45.0},
        {"code": "B", "name": "Enzyme", "factor_type": "Categorical", "levels_json": ["EnzA", "EnzB"]},
        {"code": "C", "name": "Solvent", "factor_type": "Categorical", "levels_json": ["Water", "EtOH", "DMSO"]},
    ]
    responses = [
        {"code": "Y1", "name": "Yield", "goal": "Maximize", "lower_spec": 0.0, "upper_spec": 100.0},
    ]
    # Yield is highest at EnzB (B=+1), DMSO (C=+1), and high T (A=+1)
    models = {
        "Y1": {
            "Intercept": 50.0,
            "A": 10.0,
            "B": 15.0,
            "C": 20.0,
        }
    }

    sols = optimize_desirability(factors, responses, models, n_starts=20, seed=42)
    assert len(sols) > 0
    best = sols[0]
    assert best["actual_settings"]["B"] == "EnzB"
    assert best["actual_settings"]["C"] == "DMSO"
    assert "categorical_ranking" in best
    # 2 * 3 = 6 total combinations
    assert len(best["categorical_ranking"]) == 6
    # Ranking is sorted descending by desirability
    scores = [row["overall_desirability"] for row in best["categorical_ranking"]]
    assert scores == sorted(scores, reverse=True)


def test_categorical_respects_hard_constraints():
    factors = [
        {"code": "A", "name": "Temperature", "factor_type": "Continuous", "low_level": 25.0, "high_level": 45.0},
        {"code": "B", "name": "Solvent", "factor_type": "Categorical", "levels_json": ["Water", "DMSO"]},
    ]
    responses = [
        {"code": "Y1", "name": "Yield", "goal": "Maximize", "lower_spec": 0.0, "upper_spec": 100.0},
    ]
    models = {"Y1": {"Intercept": 50.0, "A": 10.0, "B": 25.0}}
    # Disallow DMSO (coded B=+1)
    constraints = [
        {
            "type": "disallowed_combination",
            "unit_mode": "coded",
            "conditions": [{"factor": "B", "op": ">", "value": 0.5}],
        }
    ]
    sols = optimize_desirability(factors, responses, models, n_starts=20, seed=42, constraints=constraints)
    assert len(sols) > 0
    assert sols[0]["actual_settings"]["B"] == "Water"
    assert len(sols[0]["categorical_ranking"]) == 1
