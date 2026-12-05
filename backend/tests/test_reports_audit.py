"""Tests for confirmation PI checks, ReportLab PDF reports, audit_logs, and permissions."""

from pathlib import Path
import pytest
from fastapi.testclient import TestClient

import database
import main
from app.services import storage_service


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_reports_audit.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    monkeypatch.setattr(storage_service, "LOCAL_UPLOAD_DIR", tmp_path / "uploads")
    database.init_db(db_file)


def test_confirmation_pi_check_pdf_report_and_audit_logs():
    client = TestClient(main.app)
    pid = client.post("/api/products", json={"name": "RptAPI", "api_name": "RptAPI"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "RptProj"}).json()["id"]
    uo = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Rxn", "operation_type": "Chemical Reaction"}).json()["id"]
    sid = client.post(f"/api/projects/{prid}/doe-studies", json={"unit_operation_id": uo, "name": "RptStudy"}).json()["id"]

    # 1. Confirmation PI check
    r_conf = client.post(
        f"/api/doe-studies/{sid}/confirmations/evaluate",
        json={
            "predicted_responses": {"Y1": 90.0},
            "observed_responses": {"Y1": 89.2},
            "prediction_intervals": {"Y1": {"pi_low": 87.0, "pi_high": 93.0}},
        },
    )
    assert r_conf.status_code == 200
    assert r_conf.json()["all_inside_pi"] is True

    # 2. Control strategy approval
    r_app = client.post(
        f"/api/projects/{prid}/control-strategy/approve",
        json={"approved_by": "Dr. Scientist"},
    )
    assert r_app.status_code == 200
    assert r_app.json()["approval_status"] == "Approved"

    # 3. ReportLab PDF generation
    r_pdf = client.post(f"/api/projects/{prid}/report-pdf")
    assert r_pdf.status_code == 200
    pdf_data = r_pdf.json()
    assert pdf_data["report_id"].startswith("RPT-")
    assert Path(pdf_data["storage_path"]).exists()
    assert Path(pdf_data["storage_path"]).read_bytes().startswith(b"%PDF")

    # 4. Audit logs recorded
    r_logs = client.get("/api/audit-logs")
    assert r_logs.status_code == 200
    actions = {entry["action"] for entry in r_logs.json()}
    assert {"evaluate_confirmation", "approve_control_strategy", "generate_pdf_report"}.issubset(actions)
