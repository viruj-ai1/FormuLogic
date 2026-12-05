"""Tests for project dashboard counts and history."""

import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_proj_dash.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_project_dashboard_counts():
    client = TestClient(main.app)
    pid = client.post("/api/products", json={"name": "DashAPI", "api_name": "DashAPI"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "DashProj"}).json()["id"]
    uo = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Rxn", "operation_type": "Chemical Reaction"}).json()["id"]
    client.post(f"/api/projects/{prid}/doe-studies", json={"unit_operation_id": uo, "name": "DashStudy"})

    r = client.get(f"/api/projects/{prid}/dashboard")
    assert r.status_code == 200
    data = r.json()
    assert data["unit_operations_count"] == 1
    assert data["doe_studies_count"] == 1
    assert data["experiments_count"] == 0
