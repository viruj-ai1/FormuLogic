import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scientific_engine.analysis.stats import run_statistical_analysis


def test_two_level_design_drops_aliased_quadratic_terms():
    """A 2-level +/-1 design cannot estimate pure quadratic terms; they must be dropped."""
    runs = []
    for a in (-1.0, 1.0):
        for b in (-1.0, 1.0):
            for c in (-1.0, 1.0):
                for d in (-1.0, 1.0):
                    runs.append(
                        {
                            "run_identifier": f"RUN-{len(runs)+1:03d}",
                            "run_order": len(runs) + 1,
                            "coded_values": {"A": a, "B": b, "C": c, "D": d},
                            "response_values": {"Y1": 98.2 + 0.3 * a - 0.2 * b + 0.1 * c},
                        }
                    )

    res = run_statistical_analysis(
        runs=runs,
        factor_codes=["A", "B", "C", "D"],
        response_code="Y1",
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=True,
    )

    terms = {c["term"]: c["estimate"] for c in res["coefficients"]}
    for q in ("A^2", "B^2", "C^2", "D^2"):
        assert q not in terms, f"{q} should be dropped when aliased with Intercept"
    assert abs(terms["Intercept"] - 98.2) < 1e-6


def test_ccd_with_axial_points_keeps_quadratic_terms():
    """A CCD with axial and center points must retain all quadratic terms."""
    runs = []
    for a in (-1.0, 1.0):
        for b in (-1.0, 1.0):
            runs.append(
                {
                    "run_identifier": f"RUN-{len(runs)+1:03d}",
                    "run_order": len(runs) + 1,
                    "coded_values": {"A": a, "B": b},
                    "response_values": {"Y1": 98.0 - 0.5 * a * a - 0.3 * b * b + 0.2 * a},
                }
            )
    for ax in (-1.414, 1.414):
        runs.append(
            {
                "run_identifier": f"RUN-{len(runs)+1:03d}",
                "run_order": len(runs) + 1,
                "coded_values": {"A": ax, "B": 0.0},
                "response_values": {"Y1": 98.0 - 0.5 * ax * ax + 0.2 * ax},
            }
        )
        runs.append(
            {
                "run_identifier": f"RUN-{len(runs)+1:03d}",
                "run_order": len(runs) + 1,
                "coded_values": {"A": 0.0, "B": ax},
                "response_values": {"Y1": 98.0 - 0.3 * ax * ax},
            }
        )
    for _ in range(3):
        runs.append(
            {
                "run_identifier": f"RUN-{len(runs)+1:03d}",
                "run_order": len(runs) + 1,
                "coded_values": {"A": 0.0, "B": 0.0},
                "response_values": {"Y1": 98.0},
            }
        )

    res = run_statistical_analysis(
        runs=runs,
        factor_codes=["A", "B"],
        response_code="Y1",
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=True,
    )

    terms = {c["term"]: c["estimate"] for c in res["coefficients"]}
    assert "A^2" in terms and "B^2" in terms
    assert abs(terms["Intercept"] - 98.0) < 1e-4
    assert abs(terms["A^2"] - (-0.5)) < 1e-4
    assert abs(terms["B^2"] - (-0.3)) < 1e-4
