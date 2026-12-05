import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_phase3.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_phase3_doe_study_and_recommendation_engine():
    client = TestClient(main.app)

    pid = client.post("/api/products", json={"name": "API-Z", "api_name": "API-Z"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "Dev Z"}).json()["id"]
    uo_id = client.post(
        f"/api/projects/{prid}/unit-operations",
        json={"name": "Reaction", "operation_type": "Chemical Reaction"},
    ).json()["id"]

    # Step 7 & 8: Create DOE Study
    study = client.post(
        f"/api/projects/{prid}/doe-studies",
        json={
            "unit_operation_id": uo_id,
            "name": "Reaction Optimization Study",
            "objective": "Optimization",
            "run_budget": 20,
            "center_points": 3,
        },
    )
    assert study.status_code == 201
    sid = study.json()["id"]

    # Step 9: Add 3 continuous factors
    for code, name, lo, mid, hi in [
        ("A", "Reaction temperature", 40, 50, 60),
        ("B", "Reaction time", 2, 4, 6),
        ("C", "Reagent concentration", 1.0, 1.5, 2.0),
    ]:
        r = client.post(
            f"/api/doe-studies/{sid}/factors",
            json={
                "name": name,
                "code": code,
                "factor_type": "Continuous",
                "low_level": lo,
                "center_level": mid,
                "high_level": hi,
            },
        )
        assert r.status_code == 201

    # Step 10: Add Response
    resp = client.post(
        f"/api/doe-studies/{sid}/responses",
        json={"name": "Yield", "code": "Y1", "unit": "%", "goal": "Maximize", "weight": 5},
    )
    assert resp.status_code == 201

    # Step 11: Define Statistical Model (1 + 3 + 3 + 3 = 10 coefficients)
    mod = client.put(
        f"/api/doe-studies/{sid}/model",
        json={
            "main_effects": True,
            "two_factor_interactions": True,
            "quadratic_effects": True,
        },
    )
    assert mod.status_code == 200
    assert mod.json()["estimated_coefficients"] == 10

    # Step 12: Recommendation Engine
    recs = client.post(f"/api/doe-studies/{sid}/recommend-designs")
    assert recs.status_code == 200
    data = recs.json()
    assert len(data) >= 3
    assert data[0]["suitability_score"] >= data[1]["suitability_score"]
