"""Tests for explanation_service number validation, KB contradiction flagging, and /explain endpoint."""

import pytest
from fastapi.testclient import TestClient

import database
import main
from app.services import explanation_service


def test_validate_narrative_numbers_rejects_invented_numbers():
    stored = {"quality": {"r2": 0.985}, "anova": {"p_model": 0.001}}
    assert explanation_service.validate_narrative_numbers("The R2 is 0.985 and p is 0.001.", stored) is True
    assert explanation_service.validate_narrative_numbers("The R2 is 0.999 and p is 0.001.", stored) is False


def test_kb_contradiction_flagging():
    coefs = [{"term": "Reaction temperature", "estimate": 0.1, "p_value": 0.72}]
    flags = explanation_service.flag_kb_contradictions(coefs, "Assay / Purity")
    assert len(flags) == 1
    assert "Reaction temperature" in flags[0]


def test_explain_endpoint_saves_narrative(tmp_path, monkeypatch):
    db_file = tmp_path / "test_explain.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)

    client = TestClient(main.app)
    pid = client.post("/api/products", json={"name": "ExpAPI", "api_name": "ExpAPI"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "ExpProj"}).json()["id"]
    uo = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Rxn", "operation_type": "Chemical Reaction"}).json()["id"]
    sid = client.post(f"/api/projects/{prid}/doe-studies", json={"unit_operation_id": uo, "name": "ExpStudy"}).json()["id"]
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Temp", "code": "A", "low_level": 20, "high_level": 60, "center_level": 40})
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Time", "code": "B", "low_level": 1, "high_level": 5, "center_level": 3})
    client.post(f"/api/doe-studies/{sid}/responses", json={"name": "Yield", "code": "Y1", "goal": "Maximize"})
    client.post(f"/api/doe-studies/{sid}/generate-design", json={"design_name": "2-Level Full Factorial", "center_points": 2, "randomize": False})

    runs = client.get(f"/api/doe-studies/{sid}/runs").json()
    for idx, run in enumerate(runs):
        y = 85.0 + 4.0 * run["coded_values"]["A"] - 2.0 * run["coded_values"]["B"] + (0.1 if idx % 2 == 0 else -0.1)
        client.patch(f"/api/doe-runs/{run['id']}", json={"response_values": {"Y1": y}, "run_status": "Completed"})

    ana = client.post(f"/api/doe-studies/{sid}/analyze", json={"response_code": "Y1"}).json()
    r_exp = client.post(f"/api/doe-analyses/{ana['id']}/explain")
    assert r_exp.status_code == 200
    assert r_exp.json()["validated_numbers"] is True
    assert "Model fit R2=" in r_exp.json()["narrative"]
