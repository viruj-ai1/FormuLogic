"""Unit tests for CMOBO constraints engine (factor bounds, linear constraints, CQA limits)."""

import math
import torch

from optimization.cmobo.constraints import (
    compile_constraints,
    evaluate_soft_violations,
    feasibility_probability,
)
from optimization.cmobo.data_adapter import adapt_doe_runs, normalize_X
from optimization.cmobo.model import build_gp_model
from optimization.cmobo.schemas import ConstraintSpec, FactorSpec, ResponseSpec


def _build_fixture():
    factors = [
        FactorSpec(name="Temp", low=50.0, high=100.0, type="continuous"),
        FactorSpec(name="SolventA", low=0.0, high=1.0, type="continuous"),
        FactorSpec(name="SolventB", low=0.0, high=1.0, type="continuous"),
    ]
    responses = [
        ResponseSpec(name="Yield", goal="maximize"),
        ResponseSpec(name="Impurity", goal="minimize"),
    ]
    # 8 points spanning [50, 100] x [0, 1] x [0, 1]
    pts = [
        (50.0, 0.1, 0.2),
        (60.0, 0.2, 0.3),
        (70.0, 0.5, 0.3),
        (75.0, 0.4, 0.4),
        (80.0, 0.6, 0.2),
        (85.0, 0.3, 0.5),
        (90.0, 0.7, 0.2),
        (100.0, 0.8, 0.1),
    ]
    runs = []
    for i, (temp, sa, sb) in enumerate(pts):
        # Yield increases with Temp up to ~96; Impurity jumps sharply above Temp=85
        y_val = 80.0 + 0.22 * (temp - 50.0) + 2.0 * sa
        imp_val = 0.15 + 0.015 * max(0.0, temp - 70.0) ** 1.3 + 0.1 * sb
        runs.append(
            {
                "run_identifier": f"R-{i+1}",
                "actual_values": {"Temp": temp, "SolventA": sa, "SolventB": sb},
                "response_values": {"Yield": y_val, "Impurity": imp_val},
            }
        )
    return factors, responses, runs


def test_factor_bounds_and_linear_constraints_normalization():
    factors = [
        FactorSpec(name="Temp", low=50.0, high=100.0),
        FactorSpec(name="SolventA", low=0.2, high=0.8),
        FactorSpec(name="SolventB", low=0.1, high=0.9),
    ]
    responses = [
        ResponseSpec(name="Yield", goal="maximize"),
    ]
    constraints = [
        ConstraintSpec(kind="factor_bound", target_name="Temp", upper=75.0),
        ConstraintSpec(
            kind="linear_factor",
            coefficients={"SolventA": 1.0, "SolventB": 1.0},
            sense="<=",
            rhs=1.0,
        ),
    ]
    compiled = compile_constraints(factors, responses, constraints)

    # Temp <= 75 in [50, 100] -> normalized upper bound = 0.5
    assert math.isclose(float(compiled.bounds[0, 0]), 0.0, abs_tol=1e-9)
    assert math.isclose(float(compiled.bounds[1, 0]), 0.5, abs_tol=1e-9)

    # Linear constraint: 1.0*SA + 1.0*SB <= 1.0
    # SA = 0.2 + 0.6*x1, SB = 0.1 + 0.8*x2 -> 0.6*x1 + 0.8*x2 <= 0.7 -> -0.6*x1 - 0.8*x2 >= -0.7
    assert len(compiled.inequality_constraints) == 1
    indices, coeffs, rhs = compiled.inequality_constraints[0]
    assert indices.tolist() == [1, 2]
    assert torch.allclose(coeffs, torch.tensor([-0.6, -0.8], dtype=torch.float64))
    assert math.isclose(rhs, -0.7, abs_tol=1e-9)


def test_outcome_constraints_and_feasibility_probability():
    factors, responses, runs = _build_fixture()
    ds = adapt_doe_runs(runs, factors, responses)
    model = build_gp_model(ds.train_X, ds.train_Y, responses, objective_signs=ds.objective_signs)

    constraints = [
        ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Yield", lower=86.0),
        ConstraintSpec(kind="response_limit", enforcement="hard", target_name="Impurity", upper=0.5),
    ]
    compiled = compile_constraints(
        factors, responses, constraints, objective_signs=ds.objective_signs
    )
    assert len(compiled.outcome_constraints) == 2

    # Check outcome constraint sign convention: <= 0 means feasible
    # Yield is index 0 (sign=+1), Impurity is index 1 (sign=-1)
    sample_feasible = torch.tensor([[92.0, -0.3]], dtype=torch.float64)
    sample_infeasible = torch.tensor([[82.0, -1.2]], dtype=torch.float64)
    assert float(compiled.outcome_constraints[0](sample_feasible).item()) < 0.0
    assert float(compiled.outcome_constraints[1](sample_feasible).item()) < 0.0
    assert float(compiled.outcome_constraints[0](sample_infeasible).item()) > 0.0
    assert float(compiled.outcome_constraints[1](sample_infeasible).item()) > 0.0

    # Evaluate feasibility at a feasible point (Temp=80, SA=0.6, SB=0.2 -> Yield=87.8 >= 86, Imp=0.47 <= 0.5)
    # vs a violating point (Temp=50, SA=0.1, SB=0.2 -> Yield=80.2 < 86)
    raw_test = torch.tensor([[80.0, 0.6, 0.2], [50.0, 0.1, 0.2]], dtype=torch.float64)
    X_test = normalize_X(raw_test, ds.bounds)
    probs = feasibility_probability(model, X_test, compiled)

    assert float(probs[0]) > 0.75
    assert float(probs[1]) < 0.05


def test_soft_constraints_do_not_block_feasibility_and_report_violations():
    factors, responses, runs = _build_fixture()
    ds = adapt_doe_runs(runs, factors, responses)
    model = build_gp_model(ds.train_X, ds.train_Y, responses, objective_signs=ds.objective_signs)

    constraints = [
        ConstraintSpec(
            kind="response_limit",
            enforcement="soft",
            name="Target Yield >= 92",
            target_name="Yield",
            lower=92.0,
            penalty_weight=2.0,
        )
    ]
    compiled = compile_constraints(
        factors, responses, constraints, objective_signs=ds.objective_signs
    )
    assert len(compiled.outcome_constraints) == 0

    X_low = normalize_X(torch.tensor([[50.0, 0.1, 0.2]], dtype=torch.float64), ds.bounds)
    probs = feasibility_probability(model, X_low, compiled)
    assert float(probs[0]) == 1.0

    penalties, reports = evaluate_soft_violations(model, X_low, compiled)
    assert float(penalties[0]) > 10.0
    assert len(reports[0]) == 1
    assert reports[0][0]["response"] == "Yield"
