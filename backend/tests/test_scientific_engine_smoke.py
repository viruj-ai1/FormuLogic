"""Smoke test importing scientific_engine directly with no server running."""

from scientific_engine import DesignResult
from scientific_engine.design_evaluation import evaluate_design
from scientific_engine.doe import generate_design


def test_scientific_engine_smoke_no_server():
    result = generate_design("Central Composite Design (CCD)", k=2, center_points=3)
    assert isinstance(result, DesignResult)
    assert result.num_runs == 11
    assert result.num_factors == 2
    assert result.center_points == 3

    evaluation = evaluate_design(
        result.coded_rows,
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=True,
        center_points=result.center_points,
    )
    assert evaluation["estimable"] is True
    assert evaluation["num_runs"] == 11
