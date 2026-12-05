"""Unit tests for CMOBO Monte Carlo robustness analysis."""

from optimization.cmobo.constraints import compile_constraints
from optimization.cmobo.data_adapter import adapt_doe_runs
from optimization.cmobo.model import build_gp_model
from optimization.cmobo.optimizer import suggest_candidates
from optimization.cmobo.robustness import evaluate_mc_robustness
from optimization.cmobo.schemas import (
    CMOBORequest,
    CandidateResult,
    ConstraintSpec,
    FactorSpec,
    ResponseSpec,
)


def _build_fixture():
    factors = [
        FactorSpec(name="Temp", low=50.0, high=100.0, type="continuous"),
        FactorSpec(name="SolventA", low=0.0, high=1.0, type="continuous"),
    ]
    responses = [
        ResponseSpec(name="Yield", goal="maximize"),
        ResponseSpec(name="Impurity", goal="minimize"),
    ]
    pts = [
        (50.0, 0.1),
        (60.0, 0.3),
        (70.0, 0.5),
        (75.0, 0.4),
        (80.0, 0.6),
        (85.0, 0.3),
        (90.0, 0.7),
        (95.0, 0.5),
    ]
    observations = []
    for i, (temp, sa) in enumerate(pts):
        yield_val = 80.0 + 0.25 * (temp - 50.0) + 2.0 * sa - 0.002 * (temp - 80.0) ** 2
        imp_val = 0.15 + 0.012 * max(0.0, temp - 70.0) ** 1.3 + 0.05 * sa
        observations.append(
            {
                "run_identifier": f"R-{i+1}",
                "actual_values": {"Temp": temp, "SolventA": sa},
                "response_values": {"Yield": yield_val, "Impurity": imp_val},
            }
        )
    return factors, responses, observations


def test_robustness_pass_probability_drops_when_limits_tightened():
    factors, responses, observations = _build_fixture()
    ds = adapt_doe_runs(observations, factors, responses)
    model = build_gp_model(ds.train_X, ds.train_Y, responses, objective_signs=ds.objective_signs)

    cand = CandidateResult(
        rank=1,
        factors={"Temp": 75.0, "SolventA": 0.4},
        predicted_means={"Yield": 87.0, "Impurity": 0.27},
        predicted_stds={"Yield": 0.5, "Impurity": 0.05},
        feasibility_probability=0.95,
    )

    loose_constraints = compile_constraints(
        factors,
        responses,
        [
            ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Yield", lower=84.0),
            ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Impurity", upper=0.55),
        ],
        objective_signs=ds.objective_signs,
    )
    tight_constraints = compile_constraints(
        factors,
        responses,
        [
            ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Yield", lower=87.2),
            ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Impurity", upper=0.25),
        ],
        objective_signs=ds.objective_signs,
    )

    res_loose = evaluate_mc_robustness(
        [cand],
        model,
        factors,
        responses,
        loose_constraints,
        bounds=ds.bounds,
        mc_samples=1000,
        factor_tolerances={"Temp": 2.0},
        seed=42,
    )[0]
    res_tight = evaluate_mc_robustness(
        [cand],
        model,
        factors,
        responses,
        tight_constraints,
        bounds=ds.bounds,
        mc_samples=1000,
        factor_tolerances={"Temp": 2.0},
        seed=42,
    )[0]

    assert res_loose.robustness is not None
    assert res_tight.robustness is not None
    assert res_loose.robustness.n_samples == 1000
    assert res_loose.robustness.perturbed_joint_pass_probability is not None
    assert (
        res_tight.robustness.joint_pass_probability
        < res_loose.robustness.joint_pass_probability
    )
    assert (
        res_tight.robustness.perturbed_joint_pass_probability
        < res_loose.robustness.perturbed_joint_pass_probability
    )

    p_yield = res_loose.robustness.percentiles["Yield"]
    assert p_yield.p5 <= p_yield.p50 <= p_yield.p95


def test_optimizer_populates_candidate_robustness():
    factors, responses, observations = _build_fixture()
    req = CMOBORequest(
        factors=factors,
        responses=responses,
        constraints=[
            ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Yield", lower=85.0),
            ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Impurity", upper=0.5),
        ],
        observations=observations,
        n_candidates=2,
        mc_samples=64,
        factor_tolerances={"Temp": 2.0},
        seed=42,
    )
    res = suggest_candidates(req)
    assert len(res.candidates) >= 1
    first = res.candidates[0]
    assert first.robustness is not None
    assert first.robustness.n_samples == 1000
    assert first.robustness.perturbed_joint_pass_probability is not None
    assert set(first.robustness.percentiles.keys()) == {"Yield", "Impurity"}
