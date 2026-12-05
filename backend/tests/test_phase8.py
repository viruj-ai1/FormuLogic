import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_phase8.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_phase8_confirmation_control_strategy_and_report():
    client = TestClient(main.app)

    pid = client.post("/api/products", json={"name": "API-8", "api_name": "API-8"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "Dev 8"}).json()["id"]
    uo_id = client.post(
        f"/api/projects/{prid}/unit-operations",
        json={"name": "Reaction", "operation_type": "Chemical Reaction"},
    ).json()["id"]
    sid = client.post(
        f"/api/projects/{prid}/doe-studies",
        json={"unit_operation_id": uo_id, "name": "Confirm Study", "objective": "Optimization"},
    ).json()["id"]

    # Step 31: Confirmation experiment
    conf = client.post(
        f"/api/doe-studies/{sid}/confirmations",
        json={
            "run_type": "Predicted Optimum",
            "factor_settings": {"A": 55, "B": 5},
            "predicted_responses": {"Y1": 90.0},
            "observed_responses": {"Y1": 89.2},
            "notes": "Within 95% PI",
        },
    )
    assert conf.status_code == 201
    assert conf.json()["prediction_errors"]["Y1"]["abs_error"] == -0.8

    # Step 32: Control Strategy
    cs = client.put(
        f"/api/projects/{prid}/control-strategy",
        json={
            "material_controls": "Reagent assay >= 99.0%",
            "cpp_operating_ranges": "Temp 52-58 C",
            "approval_status": "Approved",
            "approved_by": "QA Lead",
        },
    )
    assert cs.status_code == 200
    assert cs.json()["approval_status"] == "Approved"

    # Step 33: Final Development Report
    rep = client.get(f"/api/projects/{prid}/report")
    assert rep.status_code == 200
    assert "Q11" in rep.json()["regulatory_alignment"]
    assert len(rep.json()["doe_studies"]) == 1
