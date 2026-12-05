"""Tests for QTPP -> CQA -> Factor -> Unit Operation traceability endpoint."""

import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_traceability.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_traceability_endpoint():
    client = TestClient(main.app)
    pid = client.post("/api/products", json={"name": "TrAPI", "api_name": "TrAPI"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "TrProj"}).json()["id"]
    qtpp = client.post(f"/api/products/{pid}/qtpp", json={"quality_attribute": "Assay", "target_criteria": "98-102%"}).json()["id"]
    cqa = client.post(f"/api/products/{pid}/cqas", json={"qtpp_id": qtpp, "attribute_name": "Purity", "severity": 4}).json()["id"]
    uo = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Reaction", "operation_type": "Chemical Reaction"}).json()["id"]
    param = client.post(f"/api/unit-operations/{uo}/parameters", json={"name": "Temp", "original_classification": "CPP", "current_classification": "CPP"}).json()["id"]
    client.post(
        f"/api/projects/{prid}/risk-assessments",
        json={"unit_operation_id": uo, "process_parameter_id": param, "cqa_id": cqa, "severity": 4, "occurrence": 3, "detectability": 2},
    )

    r = client.get(f"/api/projects/{prid}/traceability")
    assert r.status_code == 200
    links = r.json()["traceability"]
    assert len(links) == 1
    assert links[0]["qtpp"] == "Assay"
    assert links[0]["cqa"] == "Purity"
    assert links[0]["factor"] == "Temp"
    assert links[0]["operation"] == "Reaction"
    assert links[0]["rpn_aid"] == 24
