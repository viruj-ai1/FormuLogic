"""Tests for Model Diagnostics and Response Surface PNG generation."""

import sys
from pathlib import Path
import numpy as np

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
for p in (str(ROOT_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from reports.diagnostics_plots import (
    generate_model_diagnostics_bundle,
    generate_response_surface_contours,
)


def test_diagnostics_and_contour_pngs_created(tmp_path):
    rng = np.random.default_rng(12)
    coded_rows = rng.uniform(-1.0, 1.0, size=(16, 3)).tolist()
    y_values = [
        99.0 + 1.5 * r[0] - 0.8 * r[1] + 0.4 * r[0] * r[1] + float(rng.normal(0, 0.15))
        for r in coded_rows
    ]

    diag = generate_model_diagnostics_bundle(
        coded_rows, y_values, ["A", "B", "C"], "Y1", tmp_path,
        main_effects=True, two_factor_interactions=True, quadratic_effects=False
    )
    diag_png = Path(diag["image_path"])
    assert diag_png.exists() and diag_png.stat().st_size > 1000
    assert len(diag["cooks_leverage_table"]) == 16

    contours = generate_response_surface_contours(
        factor_codes=["A", "B", "C"],
        model_coefs={"Intercept": 99.0, "A": 1.5, "B": -0.8, "A*B": 0.4},
        optimum_coded={"A": 0.5, "B": -0.5, "C": 0.0},
        factor_pairs=[("A", "B"), ("A", "C")],
        spec_limits=(98.0, 102.0),
        response_code="Y1",
        out_dir=tmp_path,
    )
    assert len(contours) == 2
    for p_str in contours:
        p = Path(p_str)
        assert p.exists() and p.stat().st_size > 1000
