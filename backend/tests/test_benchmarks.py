"""Golden reference benchmark tests for stats_engine and optimization_engine."""

import pytest
from stats_engine import run_statistical_analysis


def test_exact_quadratic_surface_recovery():
    """Verify SVD OLS recovers exact known quadratic coefficients within 1e-4."""
    # Y = 80 + 5*A - 3*B + 2*A*B - 4*A^2 + 1.5*B^2
    runs = []
    idx = 1
    for a in (-1.0, 0.0, 1.0):
        for b in (-1.0, 0.0, 1.0):
            y = 80.0 + 5.0 * a - 3.0 * b + 2.0 * a * b - 4.0 * (a ** 2) + 1.5 * (b ** 2)
            runs.append(
                {
                    "run_identifier": f"RUN-{idx:03d}",
                    "run_order": idx,
                    "run_status": "Completed",
                    "coded_values": {"A": a, "B": b},
                    "response_values": {"Y1": y},
                }
            )
            idx += 1

    res = run_statistical_analysis(
        runs=runs,
        factor_codes=["A", "B"],
        response_code="Y1",
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=True,
    )
    est = {c["term"]: c["estimate"] for c in res["coefficients"]}
    assert est["Intercept"] == pytest.approx(80.0, abs=1e-4)
    assert est["A"] == pytest.approx(5.0, abs=1e-4)
    assert est["B"] == pytest.approx(-3.0, abs=1e-4)
    assert est["A*B"] == pytest.approx(2.0, abs=1e-4)
    assert est["A^2"] == pytest.approx(-4.0, abs=1e-4)
    assert est["B^2"] == pytest.approx(1.5, abs=1e-4)
    assert res["quality"]["r2"] == pytest.approx(1.0, abs=1e-4)
