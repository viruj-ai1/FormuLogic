"""Unit tests for Process Train linking and overall yield uncertainty propagation."""

from scientific_engine.process_train import (
    compute_process_train_yield,
    link_upstream_to_downstream,
)


def test_link_upstream_to_downstream():
    linked = link_upstream_to_downstream(
        upstream_optimum=92.5,
        upstream_half_width=2.5,
        factor_name="Feed Purity",
        unit="%",
    )
    assert linked["low_level"] == 90.0
    assert linked["center_level"] == 92.5
    assert linked["high_level"] == 95.0
    assert linked["source"] == "upstream_optimum_plus_minus_uncertainty"


def test_compute_process_train_yield_and_uncertainty():
    stages = [
        {"name": "Enzymatic Reaction", "yield_pct": 90.0, "std_pct": 2.0},
        {"name": "Extraction", "yield_pct": 95.0, "std_pct": 1.5},
        {"name": "Crystallization", "yield_pct": 85.0, "std_pct": 2.0},
        {"name": "Drying", "yield_pct": 98.0, "std_pct": 0.5},
    ]
    res = compute_process_train_yield(stages, n_sim=10000, seed=42)
    expected = 0.90 * 0.95 * 0.85 * 0.98 * 100.0
    assert abs(res["overall_yield_pct"] - expected) < 0.01
    assert abs(res["mc_mean_pct"] - expected) < 0.5
    assert res["mc_std_pct"] > 0.0
    assert res["ci_95_low_pct"] < res["overall_yield_pct"] < res["ci_95_high_pct"]
