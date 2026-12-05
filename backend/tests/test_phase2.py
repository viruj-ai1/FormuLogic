import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_phase2.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_phase2_quality_understanding_flow():
    client = TestClient(main.app)

    # Setup Product + Project + Unit Operation
    pid = client.post("/api/products", json={"name": "API-X", "api_name": "API-X"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "Dev 1"}).json()["id"]
    uo_id = client.post(
        f"/api/projects/{prid}/unit-operations",
        json={"name": "Reaction", "operation_type": "Chemical Reaction"},
    ).json()["id"]

    # Step 3: DS-QTPP
    qtpp = client.post(
        f"/api/products/{pid}/qtpp",
        json={
            "quality_attribute": "Assay",
            "target_criteria": "98.0 - 102.0%",
            "unit": "% w/w",
            "analytical_method": "HPLC",
            "scientific_justification": "Potency requirement",
            "source_reference": "ICH Q6A",
            "approval_status": "Approved",
        },
    )
    assert qtpp.status_code == 201
    qtpp_id = qtpp.json()["id"]

    # Step 4: Derive CQA
    cqa = client.post(
        f"/api/products/{pid}/cqas",
        json={
            "qtpp_id": qtpp_id,
            "attribute_name": "Related Substances",
            "quality_impact": "Safety & Efficacy",
            "acceptance_criteria": "NMT 0.15%",
            "severity": 5,
            "scientific_justification": "Impurity toxicity",
            "source": "ICH Q3A",
            "criticality_decision": "CQA",
        },
    )
    assert cqa.status_code == 201
    cqa_id = cqa.json()["id"]
    assert len(cqa.json()["approval_history"]) == 1

    # Step 5: CMAs & CPPs
    param = client.post(
        f"/api/unit-operations/{uo_id}/parameters",
        json={
            "name": "Reaction temperature",
            "category": "Potential CPP",
            "unit": "°C",
            "operating_range": "60 - 80",
            "scientific_rationale": "Drives impurity formation",
        },
    )
    assert param.status_code == 201
    param_id = param.json()["id"]
    assert param.json()["original_classification"] == "Potential CPP"

    # Update classification and verify original is preserved
    upd_param = client.patch(
        f"/api/parameters/{param_id}",
        json={"current_classification": "CPP", "change_reason": "Confirmed by FMEA"},
    )
    assert upd_param.status_code == 200
    assert upd_param.json()["original_classification"] == "Potential CPP"
    assert upd_param.json()["current_classification"] == "CPP"
    assert len(upd_param.json()["classification_history"]) == 2

    # Step 6: FMEA Risk Assessment
    ra = client.post(
        f"/api/projects/{prid}/risk-assessments",
        json={
            "unit_operation_id": uo_id,
            "process_parameter_id": param_id,
            "cqa_id": cqa_id,
            "severity": 5,
            "occurrence": 4,
            "detectability": 3,
            "uncertainty_level": "High",
            "scientific_evidence": "Lab screening showed thermal degradation",
            "risk_priority_decision": "High - Include in DOE",
            "rationale": "High severity and uncertainty warrant DOE",
        },
    )
    assert ra.status_code == 201
    assert ra.json()["rpn"] == 60
    assert ra.json()["parameter_name"] == "Reaction temperature"
