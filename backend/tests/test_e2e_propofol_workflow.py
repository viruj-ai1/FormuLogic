"""End-to-end scientific and API verification for 3-factor / 5-response Propofol DOE workflow."""

import json
import math
import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_e2e_propofol.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def _eval_frontend_poly(coefficients: list[dict], coded: dict[str, float]) -> float:
    """Exact mirror of frontend PredictionProfilerGrid.evaluatePolynomial."""
    y = 0.0
    for c in coefficients:
        term = c["term"].strip()
        if term == "Intercept":
            y += c["estimate"]
        elif "^2" in term:
            code = term.replace("^2", "").strip()
            x = coded.get(code, 0.0)
            y += c["estimate"] * x * x
        elif "*" in term:
            parts = [p.strip() for p in term.split("*")]
            prod = 1.0
            for p in parts:
                prod *= coded.get(p, 0.0)
            y += c["estimate"] * prod
        else:
            y += c["estimate"] * coded.get(term, 0.0)
    return y


def _seed_propofol_study(client: TestClient) -> int:
    prod = client.post(
        "/api/products",
        json={"name": "Propofol", "api_name": "Propofol", "therapeutic_area": "Anesthetic"},
    ).json()
    proj = client.post(
        f"/api/products/{prod['id']}/projects",
        json={"name": "Propofol Alkylation", "scale": "50 mL"},
    ).json()
    uo = client.post(
        f"/api/projects/{proj['id']}/unit-operations",
        json={"name": "Alkylation of Phenol", "operation_type": "Chemical Reaction"},
    ).json()
    sid = client.post(
        f"/api/projects/{proj['id']}/doe-studies",
        json={"unit_operation_id": uo["id"], "name": "Propofol E2E Study", "objective": "Optimization"},
    ).json()["id"]

    # 3 factors
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Reaction Temperature", "code": "A", "low_level": 80.0, "center_level": 100.0, "high_level": 120.0, "unit": "°C"})
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "End Cooling Temperature", "code": "B", "low_level": -15.0, "center_level": -10.0, "high_level": -5.0, "unit": "°C"})
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Propylene Dosing Equivalents", "code": "C", "low_level": 2.0, "center_level": 2.3, "high_level": 2.6, "unit": "eq"})

    # 5 responses
    client.post(f"/api/doe-studies/{sid}/responses", json={"name": "API Chemical Assay", "code": "Y1", "goal": "Maximize", "lower_spec": 98.0, "weight": 5, "unit": "%"})
    client.post(f"/api/doe-studies/{sid}/responses", json={"name": "2,4-Diisopropylphenol", "code": "Y2", "goal": "Minimize", "upper_spec": 0.25, "weight": 4, "unit": "%"})
    client.post(f"/api/doe-studies/{sid}/responses", json={"name": "2,4,6-Triisopropylphenol", "code": "Y3", "goal": "Minimize", "upper_spec": 0.15, "weight": 4, "unit": "%"})
    client.post(f"/api/doe-studies/{sid}/responses", json={"name": "Color & Appearance", "code": "Y4", "goal": "Minimize", "upper_spec": 20.0, "weight": 3, "unit": "APHA"})
    client.post(f"/api/doe-studies/{sid}/responses", json={"name": "Residual Heptane Content", "code": "Y5", "goal": "Minimize", "upper_spec": 350.0, "weight": 3, "unit": "ppm"})

    # 17-run CCD with smooth quadratic + interaction surfaces
    coded_pts = [
        (1, -1, 1), (0, 0, 0), (0, 0, 0), (1, 1, 1), (1.682, 0, 0),
        (0, 0, 1.682), (1, -1, -1), (-1, 1, -1), (1, 1, -1), (-1.682, 0, 0),
        (0, -1.682, 0), (0, 1.682, 0), (-1, -1, 1), (-1, -1, -1), (-1, 1, 1),
        (0, 0, -1.682), (0, 0, 0),
    ]
    noise = [0.06, -0.05, 0.04, -0.07, 0.05, -0.04, 0.08, -0.06, 0.03, -0.05, 0.07, -0.04, 0.05, -0.06, 0.04, -0.03, 0.02]

    conn = database.get_connection(database.DB_PATH)
    try:
        for idx, ((a, b, c), e) in enumerate(zip(coded_pts, noise), start=1):
            actual = {
                "A": round(100.0 + 20.0 * a, 2),
                "B": round(-10.0 + 5.0 * b, 2),
                "C": round(2.3 + 0.3 * c, 3),
            }
            resp = {
                "Y1": round(98.85 - 0.35 * a - 0.25 * b + 0.30 * c - 1.05 * a * a - 0.55 * b * b - 0.85 * c * c - 0.20 * a * c + e, 2),
                "Y2": round(0.14 + 0.07 * a + 0.02 * b + 0.05 * c + 0.03 * a * a + 0.02 * a * c + e * 0.15, 3),
                "Y3": round(0.07 + 0.03 * a + 0.01 * b + 0.06 * c + 0.02 * c * c + 0.02 * a * c + e * 0.10, 3),
                "Y4": round(12.0 + 5.5 * a + 3.0 * b + 1.5 * c + 2.5 * a * a + 1.2 * a * b + e * 4.0, 1),
                "Y5": round(260.0 - 45.0 * a + 95.0 * b + 25.0 * c + 40.0 * b * b + 20.0 * a * b + e * 40.0, 1),
            }
            conn.execute(
                """
                INSERT INTO doe_runs (
                    study_id, standard_order, run_order, run_identifier, block_id,
                    is_center_point, coded_values, actual_values, response_values,
                    actual_operating_conditions, run_status, outlier_flag, audit_log
                ) VALUES (?, ?, ?, ?, 'Block 1', ?, ?, ?, ?, '{}', 'Completed', 0, '[]')
                """,
                (
                    sid, idx, idx, f"RUN-{idx:03d}", 1 if (a == 0 and b == 0 and c == 0) else 0,
                    json.dumps({"A": a, "B": b, "C": c}),
                    json.dumps(actual),
                    json.dumps(resp),
                ),
            )
        conn.commit()
    finally:
        conn.close()
    return sid


def test_e2e_propofol_fitting_prediction_explorer_and_optimization():
    client = TestClient(main.app)
    sid = _seed_propofol_study(client)

    # Test 1: Model fitting for all 5 responses + version tracking + validation summary
    analyses = {}
    for code in ("Y1", "Y2", "Y3", "Y4", "Y5"):
        r = client.post(
            f"/api/doe-studies/{sid}/analyze",
            json={
                "response_code": code,
                "transformation": "None",
                "main_effects": True,
                "two_factor_interactions": True,
                "quadratic_effects": True,
            },
        )
        assert r.status_code == 200
        body = r.json()
        assert body["version"] == 1
        val = body["results"]["validation"]
        assert val["overall_status"] in ("Acceptable", "Review Recommended")
        assert val["model_fit"] == "Good"
        assert val["lack_of_fit"] == "No significant lack of fit detected"
        analyses[code] = body["results"]

    # Re-fitting Y1 increments version to 2
    r_v2 = client.post(
        f"/api/doe-studies/{sid}/analyze",
        json={"response_code": "Y1", "transformation": "None", "main_effects": True, "two_factor_interactions": True, "quadratic_effects": True},
    )
    assert r_v2.status_code == 200
    assert r_v2.json()["version"] == 2

    # Test 2 & 5: Prediction API matches polynomial evaluation (including interactions & quadratics)
    test_coded = {"A": -0.35, "B": 0.4, "C": -0.2}
    pred_resp = client.post(f"/api/doe-studies/{sid}/predict", json={"coded_settings": test_coded})
    assert pred_resp.status_code == 200
    pred_json = pred_resp.json()
    for code in ("Y1", "Y2", "Y3", "Y4", "Y5"):
        poly_val = _eval_frontend_poly(analyses[code]["coefficients"], test_coded)
        assert math.isclose(pred_json["predictions"][code], poly_val, abs_tol=1e-3)

    # Test 4: Multi-response desirability optimization
    opt_resp = client.post(f"/api/doe-studies/{sid}/optimize")
    assert opt_resp.status_code == 200
    solutions = opt_resp.json()
    assert len(solutions) >= 1
    best = solutions[0]
    assert 0.0 < best["overall_desirability"] <= 1.0
    assert 80.0 <= best["actual_settings"]["A"] <= 120.0
    assert -15.0 <= best["actual_settings"]["B"] <= -5.0
    assert 2.0 <= best["actual_settings"]["C"] <= 2.6

    # Loading optimal coded settings into /predict reproduces the same predictions
    opt_pred = client.post(
        f"/api/doe-studies/{sid}/predict",
        json={"coded_settings": best["coded_settings"]},
    ).json()["predictions"]
    for code in ("Y1", "Y2", "Y3", "Y4", "Y5"):
        assert math.isclose(opt_pred[code], best["predicted_responses"][code], rel_tol=1e-3, abs_tol=0.05)

    # Final QbD/DOE PDF report generation
    pdf_resp = client.post(
        f"/api/doe-studies/{sid}/final-report/pdf",
        json={
            "model_version": "Y1:2|Y2:1|Y3:1|Y4:1|Y5:1",
            "iterations": [
                {
                    "iteration": 1,
                    "engine": "Derringer–Suich",
                    "status": "Accepted",
                    "modelUpdated": False,
                    "modelVersion": "Y1:2|Y2:1|Y3:1|Y4:1|Y5:1",
                    "modelNote": "Initial desirability optimization",
                }
            ],
            "approval": {
                "status": "Approved",
                "approved_by": "Lead Process Chemist",
                "approved_at": "2026-12-07T11:00:00Z",
                "comments": "Approved for lab confirmation batch.",
                "iteration_number": 1,
                "algorithm": "Derringer–Suich",
                "desirability": f"{best['overall_desirability']:.2f}",
                "actual_settings": best["actual_settings"],
                "predicted_responses": best["predicted_responses"],
            },
        },
    )
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers.get("content-type", "").startswith("application/pdf")
    assert pdf_resp.content.startswith(b"%PDF-")


def test_insufficient_data_handling():
    client = TestClient(main.app)
    prod = client.post("/api/products", json={"name": "EmptyAPI", "api_name": "EmptyAPI"}).json()
    proj = client.post(f"/api/products/{prod['id']}/projects", json={"name": "EmptyProj"}).json()
    uo = client.post(f"/api/projects/{proj['id']}/unit-operations", json={"name": "Step1", "operation_type": "Chemical Reaction"}).json()
    sid = client.post(f"/api/projects/{proj['id']}/doe-studies", json={"unit_operation_id": uo["id"], "name": "EmptyStudy", "objective": "Optimization"}).json()["id"]
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Temp", "code": "A", "low_level": 50, "high_level": 100})
    client.post(f"/api/doe-studies/{sid}/responses", json={"name": "Yield", "code": "Y1", "goal": "Maximize"})

    r = client.post(
        f"/api/doe-studies/{sid}/analyze",
        json={"response_code": "Y1", "transformation": "None", "main_effects": True, "two_factor_interactions": False, "quadratic_effects": False},
    )
    assert r.status_code == 400


def test_e2e_revised_cmobo_iterative_and_report_workflow():
    """Verify the 10-step revised workflow: Fit -> Derringer-Suich -> CMBO -> Feedback -> Re-fit -> Approval -> PDF."""
    client = TestClient(main.app)
    sid = _seed_propofol_study(client)

    # 1-2. Fit and validate all 5 response models
    model_versions = []
    for code in ("Y1", "Y2", "Y3", "Y4", "Y5"):
        r = client.post(
            f"/api/doe-studies/{sid}/analyze",
            json={
                "response_code": code,
                "transformation": "None",
                "main_effects": True,
                "two_factor_interactions": True,
                "quadratic_effects": True,
            },
        )
        assert r.status_code == 200
        model_versions.append(f"{code}:{r.json()['version']}")

    # 3-4. Initial Derringer-Suich optimization
    ds_opt = client.post(f"/api/doe-studies/{sid}/optimize")
    assert ds_opt.status_code == 200
    initial_sol = ds_opt.json()[0]
    assert 0.0 < initial_sol["overall_desirability"] <= 1.0

    # 5-7. CMBO receives initial bounds/objectives and generates feasible candidates
    cmobo_r1 = client.post(
        "/optimization/cmobo/suggest",
        json={
            "experiment_id": sid,
            "n_candidates": 5,
            "mc_samples": 32,
            "seed": 42,
            "run_async": False,
        },
    )
    assert cmobo_r1.status_code == 200
    cands_r1 = cmobo_r1.json()["candidates"]
    assert len(cands_r1) == 5
    for cand in cands_r1:
        assert set(["A", "B", "C"]).issubset(cand["factors"].keys())
        assert set(["Y1", "Y2", "Y3", "Y4", "Y5"]).issubset(cand["predicted_means"].keys())
        assert set(["Y1", "Y2", "Y3", "Y4", "Y5"]).issubset(cand["predicted_stds"].keys())

    # 8. Incorporate new experimental confirmation observation via CMBO feedback & reoptimize
    top_r1 = cands_r1[0]
    fb_resp = client.post(
        "/optimization/cmobo/feedback",
        json={
            "experiment_id": sid,
            "runs": [
                {
                    "factors": top_r1["factors"],
                    "responses": {"Y1": 99.7, "Y2": 0.09, "Y3": 0.06, "Y4": 8.5, "Y5": 240.0},
                    "batch_id": "CMBO-CONF-01",
                    "operator": "Process Chemist",
                    "observations": "Lab confirmation run for CMBO candidate #1",
                }
            ],
        },
    )
    assert fb_resp.status_code == 200

    # Re-fit Y1 after new experimental observation (version increments to 2)
    refit_y1 = client.post(
        f"/api/doe-studies/{sid}/analyze",
        json={"response_code": "Y1", "transformation": "None", "main_effects": True, "two_factor_interactions": True, "quadratic_effects": True},
    )
    assert refit_y1.status_code == 200
    assert refit_y1.json()["version"] == 2

    cmobo_r2 = client.post(
        "/optimization/cmobo/suggest",
        json={
            "experiment_id": sid,
            "n_candidates": 5,
            "mc_samples": 32,
            "seed": 43,
            "run_async": False,
        },
    )
    assert cmobo_r2.status_code == 200
    cands_r2 = cmobo_r2.json()["candidates"]
    assert 1 <= len(cands_r2) <= 5

    # Verify CMBO history persisted both rounds
    hist_resp = client.get(f"/optimization/cmobo/history/{sid}")
    assert hist_resp.status_code == 200
    assert len(hist_resp.json()) >= 2

    # 9-10. Final chemist approval & PDF report generation
    final_cand = cands_r2[0]
    pdf_resp = client.post(
        f"/api/doe-studies/{sid}/final-report/pdf",
        json={
            "model_version": "Y1:2|Y2:1|Y3:1|Y4:1|Y5:1",
            "iterations": [
                {
                    "iteration": 1,
                    "engine": "Derringer–Suich",
                    "status": "Superseded",
                    "modelUpdated": False,
                    "modelVersion": "|".join(model_versions),
                    "modelNote": "Initial desirability optimization",
                },
                {
                    "iteration": 2,
                    "engine": "CMOBO",
                    "status": "Accepted",
                    "modelUpdated": True,
                    "modelVersion": "Y1:2|Y2:1|Y3:1|Y4:1|Y5:1",
                    "modelNote": "New experimental observations incorporated into surrogate models",
                },
            ],
            "approval": {
                "status": "Approved",
                "approved_by": "Lead Process Chemist",
                "approved_at": "2026-12-07T11:40:00Z",
                "comments": "Final CMBO candidate approved after lab confirmation.",
                "iteration_number": 2,
                "algorithm": "CMOBO",
                "desirability": "N/A (CMBO)",
                "actual_settings": final_cand["factors"],
                "predicted_responses": final_cand["predicted_means"],
            },
        },
    )
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers.get("content-type", "").startswith("application/pdf")
    assert pdf_resp.content.startswith(b"%PDF-")
