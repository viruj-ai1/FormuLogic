import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_phase5.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_phase5_execution_validation_and_locking():
    client = TestClient(main.app)

    pid = client.post("/api/products", json={"name": "API-5", "api_name": "API-5"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "Dev 5"}).json()["id"]
    uo_id = client.post(
        f"/api/projects/{prid}/unit-operations",
        json={"name": "Reaction", "operation_type": "Chemical Reaction"},
    ).json()["id"]
    sid = client.post(
        f"/api/projects/{prid}/doe-studies",
        json={"unit_operation_id": uo_id, "name": "Exec Study", "objective": "Optimization"},
    ).json()["id"]

    client.post(
        f"/api/doe-studies/{sid}/factors",
        json={"name": "Temp", "code": "A", "factor_type": "Continuous", "low_level": 40, "center_level": 50, "high_level": 60},
    )
    client.post(
        f"/api/doe-studies/{sid}/responses",
        json={"name": "Yield", "code": "Y1", "unit": "%", "goal": "Maximize"},
    )
    client.post(f"/api/doe-studies/{sid}/generate-design")
    runs = client.get(f"/api/doe-studies/{sid}/runs").json()
    assert len(runs) > 0

    # Step 17: Record execution data
    r0 = runs[0]
    upd = client.patch(
        f"/api/doe-runs/{r0['id']}",
        json={
            "batch_id": "BATCH-01",
            "operator": "Dr. Rao",
            "run_status": "Completed",
            "response_values": {"Y1": 88.5},
        },
    )
    assert upd.status_code == 200
    assert upd.json()["response_values"]["Y1"] == 88.5

    # Step 18: Validate data (other runs still missing Y1)
    val = client.post(f"/api/doe-studies/{sid}/validate-data").json()
    assert val["valid"] is False
    assert val["issue_count"] > 0

    # Step 19: Lock dataset & verify audit trail requirement
    lock = client.post(f"/api/doe-studies/{sid}/lock-dataset")
    assert lock.status_code == 200
    assert lock.json()["dataset_locked"] is True

    # Editing response without reason should fail
    fail_edit = client.patch(f"/api/doe-runs/{r0['id']}", json={"response_values": {"Y1": 89.0}})
    assert fail_edit.status_code == 400

    # Editing response with reason should succeed and record audit_log
    ok_edit = client.patch(
        f"/api/doe-runs/{r0['id']}",
        json={"response_values": {"Y1": 89.0}, "changed_by": "Dr. Rao", "change_reason": "Re-integrated HPLC peak"},
    )
    assert ok_edit.status_code == 200
    assert len(ok_edit.json()["audit_log"]) == 1
