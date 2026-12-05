"""Tests for scientific_engine.doe_advisor and POST /api/studies/{id}/recommend-design."""

import pytest
from fastapi.testclient import TestClient

import database
import main
from scientific_engine.doe_advisor import advise_doe_design


def test_advisor_more_than_5_factors_screening_and_budget_warning():
    factors = [{"name": f"Factor {i}", "code": f"F{i}", "low_level": 1.0, "high_level": 10.0} for i in range(7)]
    res = advise_doe_design(factors, curvature_suspected=True, run_budget=12)
    assert "Screening" in res["design_name"]
    assert "7 factors" in res["reason"]
    assert res["estimated_runs"] == 17
    assert len(res["budget_warnings"]) == 1


def test_advisor_2_to_5_factors_curvature_and_safety_capping():
    factors = [
        {"name": "Reaction temperature", "code": "A", "low_level": 20.0, "high_level": 90.0},
        {"name": "Reaction time", "code": "B", "low_level": 1.0, "high_level": 5.0},
        {"name": "Catalyst loading", "code": "C", "low_level": 0.5, "high_level": 2.0},
    ]
    res = advise_doe_design(
        factors,
        curvature_suspected=True,
        run_budget=20,
        safety_context={"solvent_bp": 78.0},
    )
    assert res["design_name"] == "Box-Behnken Design (BBD)"
    assert len(res["safety_warnings"]) == 1
    assert res["capped_factors"][0]["high_level"] == 77.0


def test_advisor_endpoint(tmp_path, monkeypatch):
    db_file = tmp_path / "test_advisor.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)

    client = TestClient(main.app)
    pid = client.post("/api/products", json={"name": "AdvAPI", "api_name": "AdvAPI"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "AdvProj"}).json()["id"]
    uo = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Rxn", "operation_type": "Chemical Reaction"}).json()["id"]
    sid = client.post(f"/api/projects/{prid}/doe-studies", json={"unit_operation_id": uo, "name": "AdvStudy"}).json()["id"]
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Temp", "code": "A", "low_level": 20, "high_level": 60, "center_level": 40})
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Time", "code": "B", "low_level": 1, "high_level": 5, "center_level": 3})

    r = client.post(f"/api/studies/{sid}/recommend-design", json={"curvature_suspected": True})
    assert r.status_code == 200
    assert r.json()["design_name"] == "Central Composite Design (CCD)"
