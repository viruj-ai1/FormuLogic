"""Tests for CSV bulk import, unit/numeric validation, file preservation, and dataset immutability."""

from pathlib import Path
import pytest
from fastapi.testclient import TestClient

import database
import main
from app.services import storage_service


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_import_qbd.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    monkeypatch.setattr(storage_service, "LOCAL_UPLOAD_DIR", tmp_path / "uploads")
    database.init_db(db_file)


def _setup_study(client: TestClient):
    pid = client.post("/api/products", json={"name": "ImpAPI", "api_name": "ImpAPI"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "ImpProj"}).json()["id"]
    uo = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Rxn", "operation_type": "Chemical Reaction"}).json()["id"]
    sid = client.post(f"/api/projects/{prid}/doe-studies", json={"unit_operation_id": uo, "name": "ImpStudy"}).json()["id"]
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Temp", "code": "A", "low_level": 20, "high_level": 60, "center_level": 40})
    client.post(f"/api/doe-studies/{sid}/factors", json={"name": "Time", "code": "B", "low_level": 1, "high_level": 5, "center_level": 3})
    client.post(f"/api/doe-studies/{sid}/responses", json={"name": "Yield", "code": "Y1", "goal": "Maximize"})
    client.post(f"/api/doe-studies/{sid}/generate-design", json={"design_name": "2-Level Full Factorial", "center_points": 2, "randomize": False})
    runs = client.get(f"/api/doe-studies/{sid}/runs").json()
    return sid, runs


def test_csv_bulk_import_validation_and_immutability():
    client = TestClient(main.app)
    sid, runs = _setup_study(client)
    r_id = runs[0]["run_identifier"]

    # 1. Invalid numeric/unit value -> 422
    bad_csv = f"run_identifier,Y1,batch_id\n{r_id},not_a_number,B01\n".encode("utf-8")
    r_bad = client.post(
        f"/api/doe-studies/{sid}/import-runs",
        files={"file": ("bad.csv", bad_csv, "text/csv")},
    )
    assert r_bad.status_code == 422

    # 2. Valid CSV -> updates run & preserves original file
    good_csv = f"run_identifier,Y1,batch_id,equipment_id,deviations\n{r_id},92.5,B01,EQ-1,None\n".encode("utf-8")
    r_ok = client.post(
        f"/api/doe-studies/{sid}/import-runs",
        files={"file": ("good.csv", good_csv, "text/csv")},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["updated_runs"] == 1
    assert Path(r_ok.json()["stored_file"]).exists()

    # 3. Lock dataset -> subsequent import is rejected with 409
    r_lock = client.post(f"/api/doe-studies/{sid}/lock-dataset")
    assert r_lock.status_code == 200
    r_locked = client.post(
        f"/api/doe-studies/{sid}/import-runs",
        files={"file": ("good.csv", good_csv, "text/csv")},
    )
    assert r_locked.status_code == 409
