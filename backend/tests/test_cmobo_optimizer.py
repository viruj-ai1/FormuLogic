"""Unit tests for CMOBO acquisition builder and sequential optimizer."""

import math

from optimization.cmobo.optimizer import suggest_candidates
from optimization.cmobo.schemas import CMOBORequest, ConstraintSpec, FactorSpec, ResponseSpec


def _build_request(n_candidates: int = 4, seed: int = 123, extra_constraints=None) -> CMOBORequest:
    factors = [
        FactorSpec(name="Temp", low=50.0, high=100.0, type="continuous"),
        FactorSpec(name="SolventA", low=0.0, high=1.0, type="continuous"),
        FactorSpec(name="SolventB", low=0.0, high=1.0, type="continuous"),
    ]
    responses = [
        ResponseSpec(name="Yield", goal="maximize"),
        ResponseSpec(name="Impurity", goal="minimize"),
    ]
    pts = [
        (50.0, 0.1, 0.2),
        (60.0, 0.2, 0.3),
        (70.0, 0.5, 0.3),
        (75.0, 0.4, 0.4),
        (80.0, 0.6, 0.2),
        (85.0, 0.3, 0.5),
        (90.0, 0.7, 0.2),
        (95.0, 0.4, 0.3),
    ]
    observations = []
    for i, (temp, sa, sb) in enumerate(pts):
        yield_val = 80.0 + 0.25 * (temp - 50.0) + 2.0 * sa - 0.002 * (temp - 80.0) ** 2
        imp_val = 0.15 + 0.012 * max(0.0, temp - 70.0) ** 1.3 + 0.08 * sb
        observations.append(
            {
                "run_identifier": f"RUN-{i+1}",
                "actual_values": {"Temp": temp, "SolventA": sa, "SolventB": sb},
                "response_values": {"Yield": yield_val, "Impurity": imp_val},
            }
        )

    constraints = extra_constraints if extra_constraints is not None else [
        ConstraintSpec(kind="factor_bound", target_name="Temp", upper=85.0),
        ConstraintSpec(
            kind="linear_factor",
            coefficients={"SolventA": 1.0, "SolventB": 1.0},
            sense="<=",
            rhs=0.9,
        ),
        ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Yield", lower=85.0),
        ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Impurity", upper=0.6),
    ]

    return CMOBORequest(
        factors=factors,
        responses=responses,
        constraints=constraints,
        observations=observations,
        n_candidates=n_candidates,
        mc_samples=64,
        seed=seed,
    )


def test_suggest_candidates_respects_bounds_and_linear_constraints():
    req = _build_request(n_candidates=4, seed=42)
    result = suggest_candidates(req)

    assert len(result.candidates) <= 4
    assert len(result.candidates) > 0
    assert len(result.observed_pareto_front) >= 1

    for cand in result.candidates:
        assert 50.0 - 1e-6 <= cand.factors["Temp"] <= 85.0 + 1e-6
        assert 0.0 - 1e-6 <= cand.factors["SolventA"] <= 1.0 + 1e-6
        assert 0.0 - 1e-6 <= cand.factors["SolventB"] <= 1.0 + 1e-6
        assert cand.factors["SolventA"] + cand.factors["SolventB"] <= 0.9 + 1e-5
        assert "Yield" in cand.predicted_means and "Impurity" in cand.predicted_means
        assert "Yield" in cand.predicted_stds and "Impurity" in cand.predicted_stds
        assert cand.feasibility_probability >= 0.5


def test_suggest_candidates_reproducible_with_fixed_seed():
    req1 = _build_request(n_candidates=3, seed=99)
    req2 = _build_request(n_candidates=3, seed=99)

    res1 = suggest_candidates(req1)
    res2 = suggest_candidates(req2)

    assert len(res1.candidates) == len(res2.candidates)
    for c1, c2 in zip(res1.candidates, res2.candidates):
        assert math.isclose(c1.factors["Temp"], c2.factors["Temp"], abs_tol=1e-5)
        assert math.isclose(c1.factors["SolventA"], c2.factors["SolventA"], abs_tol=1e-5)
        assert math.isclose(c1.factors["SolventB"], c2.factors["SolventB"], abs_tol=1e-5)


def test_infeasible_limit_returns_fewer_candidates_with_warning():
    impossible_constraints = [
        ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Yield", lower=99.9),
    ]
    req = _build_request(n_candidates=5, seed=7, extra_constraints=impossible_constraints)
    result = suggest_candidates(req)

    assert len(result.candidates) == 0
    assert len(result.warnings) >= 1
    assert "feasibility" in result.warnings[0].lower()
