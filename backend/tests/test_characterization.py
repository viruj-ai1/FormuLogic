import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import database
import main
from design_generator import evaluate_design, generate_coded_matrix
from optimization_engine import optimize_desirability
from scientific_engine.doe import generate_fractional_factorial
from stats_engine import run_statistical_analysis

FIXTURES_DIR = Path(__file__).parent / "fixtures"


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_char_qbd.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_characterization_full_factorial():
    expected = json.loads((FIXTURES_DIR / "design_full_factorial.json").read_text())
    rows, cp = generate_coded_matrix("2-Level Full Factorial", k=2, center_points=2)
    evaluation = evaluate_design(
        rows,
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=False,
        center_points=cp,
    )
    assert rows == expected["rows"]
    assert cp == expected["center_points"]
    assert evaluation == expected["evaluation"]


def test_characterization_fractional_factorial():
    expected = json.loads((FIXTURES_DIR / "design_fractional_factorial.json").read_text())
    res = generate_fractional_factorial(k=4, p=1, center_points=2, seed=42)
    assert res == expected


def test_characterization_ccd():
    expected = json.loads((FIXTURES_DIR / "design_ccd.json").read_text())
    rows, cp = generate_coded_matrix("Central Composite Design (CCD)", k=2, center_points=3)
    evaluation = evaluate_design(
        rows,
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=True,
        center_points=cp,
    )
    assert rows == expected["rows"]
    assert cp == expected["center_points"]
    assert evaluation == expected["evaluation"]


def test_characterization_bbd():
    expected = json.loads((FIXTURES_DIR / "design_bbd.json").read_text())
    rows, cp = generate_coded_matrix("Box-Behnken Design (BBD)", k=3, center_points=3)
    evaluation = evaluate_design(
        rows,
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=True,
        center_points=cp,
    )
    assert rows == expected["rows"]
    assert cp == expected["center_points"]
    assert evaluation == expected["evaluation"]


def test_characterization_stats_anova_fit():
    ccd_expected = json.loads((FIXTURES_DIR / "design_ccd.json").read_text())
    expected = json.loads((FIXTURES_DIR / "stats_anova_fit.json").read_text())

    runs = []
    for idx, r in enumerate(ccd_expected["rows"], start=1):
        x1, x2 = r[0], r[1]
        y = (
            85.0
            + 4.5 * x1
            - 2.0 * x2
            + 1.5 * x1 * x2
            - 3.0 * (x1 ** 2)
            - 1.5 * (x2 ** 2)
            + (0.2 if idx % 2 == 0 else -0.2)
        )
        runs.append(
            {
                "run_identifier": f"R{idx:02d}",
                "run_order": idx,
                "run_status": "Completed",
                "coded_values": {"A": x1, "B": x2},
                "response_values": {"Y1": round(y, 4)},
            }
        )

    result = run_statistical_analysis(
        runs=runs,
        factor_codes=["A", "B"],
        response_code="Y1",
        main_effects=True,
        two_factor_interactions=True,
        quadratic_effects=True,
        transformation="None",
    )
    assert result == expected


def test_characterization_optimization_run():
    stats_expected = json.loads((FIXTURES_DIR / "stats_anova_fit.json").read_text())
    expected = json.loads((FIXTURES_DIR / "optimization_run.json").read_text())

    factors = [
        {"code": "A", "low_level": 10.0, "high_level": 50.0, "center_level": 30.0},
        {"code": "B", "low_level": 1.0, "high_level": 5.0, "center_level": 3.0},
    ]
    responses = [
        {
            "code": "Y1",
            "goal": "Maximize",
            "lower_spec": 75.0,
            "upper_spec": 95.0,
            "target_value": None,
            "weight": 3,
        }
    ]
    coef_map = {c["term"]: c["estimate"] for c in stats_expected["coefficients"]}
    result = optimize_desirability(factors, responses, {"Y1": coef_map}, n_starts=25, seed=42)
    assert len(result) >= 1
    best = result[0]
    exp_best = expected[0]
    assert best["overall_desirability"] == exp_best["overall_desirability"]
    assert best["coded_settings"] == exp_best["coded_settings"]
    assert best["actual_settings"] == exp_best["actual_settings"]
    assert best["predicted_responses"] == exp_best["predicted_responses"]
    assert best["individual_desirabilities"] == exp_best["individual_desirabilities"]
    assert best["all_specs_met"] is True
    assert best["violated_responses"] == []
    assert best["infeasible_within_design_space"] is False
    assert best["seed"] == 42
    desirabilities = [r["overall_desirability"] for r in result]
    assert desirabilities == sorted(desirabilities, reverse=True)


def test_characterization_main_api_endpoints():
    client = TestClient(main.app)

    # Health & Library
    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    assert r_health.json()["status"] == "ok"

    r_lib = client.get("/api/library/unit-operations")
    assert r_lib.status_code == 200
    assert len(r_lib.json()) == 10

    # Product & Project
    r_prod = client.post(
        "/api/products",
        json={"name": "CharAPI", "api_name": "CharAPI", "therapeutic_area": "Oncology"},
    )
    assert r_prod.status_code == 201
    pid = r_prod.json()["id"]

    r_proj = client.post(
        f"/api/products/{pid}/projects",
        json={"name": "CharProject", "objective": "Optimization"},
    )
    assert r_proj.status_code == 201
    prid = r_proj.json()["id"]

    # Unit Operation & DOE Study
    r_uo = client.post(
        f"/api/projects/{prid}/unit-operations",
        json={"name": "Reaction", "operation_type": "Chemical Reaction"},
    )
    assert r_uo.status_code == 201
    uo_id = r_uo.json()["id"]

    r_study = client.post(
        f"/api/projects/{prid}/doe-studies",
        json={
            "unit_operation_id": uo_id,
            "name": "CharStudy",
            "objective": "Optimization",
        },
    )
    assert r_study.status_code == 201
    sid = r_study.json()["id"]

    # Factors & Responses
    r_f1 = client.post(
        f"/api/doe-studies/{sid}/factors",
        json={"name": "Temp", "code": "A", "low_level": 20.0, "high_level": 60.0, "center_level": 40.0},
    )
    r_f2 = client.post(
        f"/api/doe-studies/{sid}/factors",
        json={"name": "Time", "code": "B", "low_level": 1.0, "high_level": 5.0, "center_level": 3.0},
    )
    assert r_f1.status_code == 201
    assert r_f2.status_code == 201

    r_resp = client.post(
        f"/api/doe-studies/{sid}/responses",
        json={"name": "Yield", "code": "Y1", "goal": "Maximize", "lower_spec": 70.0, "upper_spec": 99.0},
    )
    assert r_resp.status_code == 201

    # Model & Design Recommendation & Generation
    r_mod = client.put(
        f"/api/doe-studies/{sid}/model",
        json={"main_effects": True, "two_factor_interactions": True, "quadratic_effects": True},
    )
    assert r_mod.status_code == 200

    r_rec = client.post(f"/api/doe-studies/{sid}/recommend-designs")
    assert r_rec.status_code == 200
    assert len(r_rec.json()) >= 1

    r_gen = client.post(
        f"/api/doe-studies/{sid}/generate-design",
        json={"design_name": "Central Composite Design (CCD)", "center_points": 3, "randomize": False},
    )
    assert r_gen.status_code == 200

    r_runs = client.get(f"/api/doe-studies/{sid}/runs")
    assert r_runs.status_code == 200
    runs = r_runs.json()
    assert len(runs) == 20

    # Populate responses & Analyze & Optimize
    for idx, run in enumerate(runs):
        x1 = run["coded_values"]["A"]
        x2 = run["coded_values"]["B"]
        y = 85.0 + 4.0 * x1 - 2.0 * x2 - 3.0 * (x1 ** 2) - 1.5 * (x2 ** 2) + (0.1 if idx % 2 == 0 else -0.1)
        r_patch = client.patch(
            f"/api/doe-runs/{run['id']}",
            json={"response_values": {"Y1": round(y, 4)}, "run_status": "Completed"},
        )
        assert r_patch.status_code == 200

    r_ana = client.post(f"/api/doe-studies/{sid}/analyze", json={"response_code": "Y1"})
    assert r_ana.status_code == 200
    assert "id" in r_ana.json()

    r_opt = client.post(f"/api/doe-studies/{sid}/optimize")
    assert r_opt.status_code == 200
    assert len(r_opt.json()) >= 1
