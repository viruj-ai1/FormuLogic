"""Unit tests for CMOBO data_adapter and GP surrogate model (with LOO-CV)."""

import math
import pytest
import torch

from optimization.cmobo.data_adapter import adapt_doe_runs, unnormalize_X
from optimization.cmobo.model import build_gp_model, compute_loo_cv
from optimization.cmobo.schemas import FactorSpec, ResponseSpec


def _make_synthetic_dataset():
    factors = [
        FactorSpec(name="Temp", low=60.0, high=100.0, type="continuous"),
        FactorSpec(name="Time", low=30.0, high=90.0, type="continuous"),
    ]
    responses = [
        ResponseSpec(name="Yield", goal="maximize"),
        ResponseSpec(name="Impurity", goal="minimize"),
    ]

    # 12-point Latin/grid design with smooth quadratic functions + tiny noise
    torch.manual_seed(7)
    grid = [
        (60.0, 30.0),
        (60.0, 60.0),
        (60.0, 90.0),
        (73.3, 45.0),
        (73.3, 75.0),
        (80.0, 30.0),
        (80.0, 60.0),
        (80.0, 90.0),
        (90.0, 45.0),
        (90.0, 75.0),
        (100.0, 30.0),
        (100.0, 90.0),
    ]
    runs = []
    for idx, (temp, time_val) in enumerate(grid):
        x1 = (temp - 80.0) / 20.0
        x2 = (time_val - 60.0) / 30.0
        noise_y = float(torch.randn(1).item() * 0.05)
        noise_imp = float(torch.randn(1).item() * 0.01)
        yield_val = 95.0 - 3.5 * x1 * x1 - 2.0 * x2 * x2 + 1.2 * x1 + noise_y
        imp_val = 1.5 + 0.6 * x1 + 0.4 * x2 + 0.3 * x1 * x1 + noise_imp
        runs.append(
            {
                "run_identifier": f"RUN-{idx + 1:03d}",
                "actual_values": {"Temp": temp, "Time": time_val},
                "response_values": {"Yield": yield_val, "Impurity": imp_val},
            }
        )
    return factors, responses, runs


def test_data_adapter_normalization_and_sign_flip():
    factors, responses, runs = _make_synthetic_dataset()
    ds = adapt_doe_runs(runs, factors, responses)

    assert ds.train_X.shape == (12, 2)
    assert ds.train_Y.shape == (12, 2)
    assert float(ds.train_X.min()) >= 0.0
    assert float(ds.train_X.max()) <= 1.0

    # Yield maximized (+1), Impurity minimized (-1)
    assert torch.allclose(ds.train_Y[:, 0], ds.train_Y_raw[:, 0])
    assert torch.allclose(ds.train_Y[:, 1], -ds.train_Y_raw[:, 1])

    # Un-normalizing restores original engineering bounds
    restored = unnormalize_X(ds.train_X, ds.bounds)
    assert math.isclose(float(restored[0, 0]), 60.0, abs_tol=1e-6)
    assert math.isclose(float(restored[-1, 0]), 100.0, abs_tol=1e-6)


def test_data_adapter_validations():
    factors, responses, runs = _make_synthetic_dataset()

    # Fewer than d + 2 runs (d=2 -> min 4)
    with pytest.raises(ValueError, match="At least 4 runs"):
        adapt_doe_runs(runs[:3], factors, responses)

    # Missing value
    bad_missing = [dict(r) for r in runs]
    bad_missing[0] = {
        "run_identifier": "RUN-001",
        "actual_values": {"Temp": 60.0, "Time": 30.0},
        "response_values": {"Yield": None, "Impurity": 1.0},
    }
    with pytest.raises(ValueError, match="Missing response value"):
        adapt_doe_runs(bad_missing, factors, responses)

    # Duplicate rows
    bad_dup = list(runs[:4]) + [dict(runs[0], run_identifier="RUN-DUP")]
    with pytest.raises(ValueError, match="Duplicate factor rows"):
        adapt_doe_runs(bad_dup, factors, responses)

    # Constant response column
    bad_const = [
        {
            "run_identifier": f"R-{i}",
            "actual_values": r["actual_values"],
            "response_values": {"Yield": 90.0, "Impurity": r["response_values"]["Impurity"]},
        }
        for i, r in enumerate(runs[:6])
    ]
    with pytest.raises(ValueError, match="Constant response column"):
        adapt_doe_runs(bad_const, factors, responses)


def test_gp_fit_predict_and_loo_cv():
    factors, responses, runs = _make_synthetic_dataset()
    ds = adapt_doe_runs(runs, factors, responses)

    cmobo_model = build_gp_model(
        ds.train_X,
        ds.train_Y,
        responses,
        objective_signs=ds.objective_signs,
    )

    mean, std = cmobo_model.predict(ds.train_X)
    assert mean.shape == (12, 2)
    assert std.shape == (12, 2)
    assert torch.all(std > 0)

    # Predictions at training points should match raw responses closely in original units
    assert float(torch.max(torch.abs(mean[:, 0] - ds.train_Y_raw[:, 0]))) < 0.35
    assert float(torch.max(torch.abs(mean[:, 1] - ds.train_Y_raw[:, 1]))) < 0.10

    loo = compute_loo_cv(ds.train_X, ds.train_Y, responses, objective_signs=ds.objective_signs)
    assert set(loo.keys()) == {"Yield", "Impurity"}
    assert loo["Yield"].r2 > 0.70
    assert loo["Impurity"].r2 > 0.85
    assert loo["Yield"].rmse < 1.5
    assert loo["Impurity"].rmse < 0.2
    assert loo["Yield"].reliable is True
    assert loo["Impurity"].reliable is True
