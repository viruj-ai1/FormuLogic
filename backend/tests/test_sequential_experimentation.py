"""Tests for sequential experimentation (GP Expected Improvement + chemist approval)."""

import pytest
from fastapi.testclient import TestClient

import database
import main
from scientific_engine.optimization.sequential import recommend_next_runs


def test_recommend_next_runs_gp_ei():
    X = [[-1.0, -1.0], [1.0, -1.0], [-1.0, 1.0], [1.0, 1.0], [0.0, 0.0]]
    y = [75.0, 82.0, 78.0, 88.0, 85.0]
    recs = recommend_next_runs(X, y, ["A", "B"], n_next=2, goal="Maximize", seed=42)
    assert len(recs) == 2
    assert all(r["status"] == "pending_approval" for r in recs)
    assert all("expected_improvement" in r and "uncertainty" in r for r in recs)


def test_sequential_recommend_and_approve_endpoints(tmp_path, monkeypatch):
    db_file = tmp_path / "test_seq.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)

    client = TestClient(main.app)
    pid = client.post("/api/products", json={"name": "SeqAPI", "api_name": "SeqAPI"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "SeqProj"}).json()["id"]
    uo = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Rxn", "operation_type": "Chemical Reaction"}).json()["id"]
    sid = client.post(f"/api/projects/{prid}/doe-studies", json={"unit_operation_id": uo, "name": "SeqStudy"}).json()["id"]
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Temp", "code": "A", "low_level": 20, "high_level": 60, "center_level": 40})
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Time", "code": "B", "low_level": 1, "high_level": 5, "center_level": 3})
    client.post(f"/api/doe-studies/{sid}/responses", json={"name": "Yield", "code": "Y1", "goal": "Maximize"})
    client.post(f"/api/doe-studies/{sid}/generate-design", json={"design_name": "2-Level Full Factorial", "center_points": 2, "randomize": False})

    runs = client.get(f"/api/doe-studies/{sid}/runs").json()
    for run in runs:
        y = 85.0 + 4.0 * run["coded_values"]["A"]
        client.patch(f"/api/doe-runs/{run['id']}", json={"response_values": {"Y1": y}, "run_status": "Completed"})

    r_rec = client.post(f"/api/doe-studies/{sid}/sequential-recommend", json={"n_next": 2, "seed": 42})
    assert r_rec.status_code == 200
    recs = r_rec.json()["recommended_runs"]
    assert len(recs) == 2

    r_app = client.post(f"/api/doe-studies/{sid}/sequential-approve", json={"runs": recs})
    assert r_app.status_code == 201
    assert r_app.json()["added_runs"] == 2
