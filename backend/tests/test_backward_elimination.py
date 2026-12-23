"""Unit tests for hierarchical backward elimination on synthetic DoE data."""

import sys
from pathlib import Path
import numpy as np

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
for p in (str(ROOT_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from stats_engine import backward_elimination


def test_backward_elimination_synthetic_hierarchy_and_metrics():
    rng = np.random.default_rng(42)
    # 20-run design in 3 factors A, B, C
    coded_rows = rng.uniform(-1.0, 1.0, size=(20, 3)).tolist()
    # True active model: y = 50 + 5*A + 3*A^2 + 2*A*B + noise (C, B^2, C^2, A*C, B*C are inactive)
    # Note: B has no linear effect, but A*B is active -> hierarchy must keep B!
    y = [
        50.0 + 5.0 * r[0] + 3.0 * (r[0] ** 2) + 2.0 * r[0] * r[1] + float(rng.normal(0, 0.1))
        for r in coded_rows
    ]

    res = backward_elimination(
        coded_rows,
        y,
        factor_codes=["A", "B", "C"],
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=True,
        alpha=0.10,
        max_r2_drop=0.02,
    )

    reduced_terms = set(res["reduced_model"]["terms"])
    # Active terms + hierarchical parent B must be retained
    assert {"Intercept", "A", "B", "A^2", "A*B"}.issubset(reduced_terms)
    # Inactive terms should be removed
    assert len(res["terms_removed"]) > 0
    assert res["active_model_type"] == "reduced_model"
    assert res["before_after"]["after"]["residual_df"] > res["before_after"]["before"]["residual_df"]
    assert res["before_after"]["after"]["adj_r2"] >= res["before_after"]["before"]["adj_r2"] - 0.02

    # Toggle to full model
    res_full = backward_elimination(
        coded_rows, y, factor_codes=["A", "B", "C"], use_full_model=True
    )
    assert res_full["active_model_type"] == "full_model"
    assert len(res_full["active_model"]["terms"]) == 10
