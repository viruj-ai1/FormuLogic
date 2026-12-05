"""Tests for QbD CQA suggest/approve, process graph edges (branches/recycles), and DOE study versioning."""

import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_spec_qbd.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_cqa_suggest_and_approve():
    client = TestClient(main.app)
    pid = client.post("/api/products", json={"name": "SpecAPI", "api_name": "SpecAPI"}).json()["id"]

    r_sug = client.post(
        f"/api/products/{pid}/cqas/suggest",
        json=[{"attribute_name": "Impurity A", "severity": 4, "scientific_justification": "Genotoxic"}],
    )
    assert r_sug.status_code == 201
    cqa = r_sug.json()[0]
    assert cqa["approval_status"] == "suggested"

    r_app = client.post(f"/api/cqas/{cqa['id']}/approve")
    assert r_app.status_code == 200
    assert r_app.json()["approval_status"] == "approved"


def test_process_graph_edges_with_branch_and_recycle():
    client = TestClient(main.app)
    pid = client.post("/api/products", json={"name": "GraphAPI", "api_name": "GraphAPI"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "GraphProj"}).json()["id"]
    uo1 = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Reaction", "operation_type": "Chemical Reaction"}).json()["id"]
    uo2 = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Quench", "operation_type": "Quenching"}).json()["id"]

    r_put = client.put(
        f"/api/projects/{prid}/process-graph",
        json={
            "edges": [
                {"source_uo_id": uo1, "target_uo_id": uo2, "edge_type": "normal", "label": "main"},
                {"source_uo_id": uo2, "target_uo_id": uo1, "edge_type": "recycle", "label": "recycle stream"},
            ]
        },
    )
    assert r_put.status_code == 200
    assert len(r_put.json()["edges"]) == 2

    r_get = client.get(f"/api/projects/{prid}/process-graph")
    assert r_get.status_code == 200
    assert len(r_get.json()["nodes"]) == 2
    assert len(r_get.json()["edges"]) == 2


def test_doe_study_new_version_snapshot():
    client = TestClient(main.app)
    pid = client.post("/api/products", json={"name": "VerAPI", "api_name": "VerAPI"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "VerProj"}).json()["id"]
    uo = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Reaction", "operation_type": "Chemical Reaction"}).json()["id"]
    sid = client.post(f"/api/projects/{prid}/doe-studies", json={"unit_operation_id": uo, "name": "VerStudy"}).json()["id"]

    r_ver = client.post(f"/api/doe-studies/{sid}/new-version")
    assert r_ver.status_code == 201
    assert r_ver.json()["archived_version"] == "1.0"
    assert r_ver.json()["new_version"] == "1.1"
