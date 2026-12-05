import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_phase4.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_phase4_design_generation_evaluation_and_approval():
    client = TestClient(main.app)

    pid = client.post("/api/products", json={"name": "API-4", "api_name": "API-4"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "Dev 4"}).json()["id"]
    uo_id = client.post(
        f"/api/projects/{prid}/unit-operations",
        json={"name": "Reaction", "operation_type": "Chemical Reaction"},
    ).json()["id"]

    sid = client.post(
        f"/api/projects/{prid}/doe-studies",
        json={
            "unit_operation_id": uo_id,
            "name": "BBD Study",
            "objective": "Optimization",
            "center_points": 3,
        },
    ).json()["id"]

    for code, name, lo, mid, hi in [
        ("A", "Temp", 40, 50, 60),
        ("B", "Time", 2, 4, 6),
        ("C", "Conc", 0.8, 1.0, 1.2),
    ]:
        client.post(
            f"/api/doe-studies/{sid}/factors",
            json={
                "name": name,
                "code": code,
                "factor_type": "Continuous",
                "low_level": lo,
                "center_level": mid,
                "high_level": hi,
            },
        )

    client.put(
        f"/api/doe-studies/{sid}/model",
        json={"main_effects": True, "two_factor_interactions": True, "quadratic_effects": True},
    )
    client.patch(f"/api/doe-studies/{sid}", json={"selected_design": "Box-Behnken Design (BBD)"})

    # Step 13 & 14: Generate & Evaluate
    gen = client.post(f"/api/doe-studies/{sid}/generate-design")
    assert gen.status_code == 200
    ev = gen.json()["evaluation"]
    assert ev["num_runs"] == 15  # 12 BBD + 3 center points
    assert ev["estimable"] is True
    assert ev["d_efficiency"] > 0

    # Step 15: List runs & Export CSV
    runs = client.get(f"/api/doe-studies/{sid}/runs").json()
    assert len(runs) == 15
    csv_res = client.get(f"/api/doe-studies/{sid}/export-csv")
    assert csv_res.status_code == 200
    assert "RUN-001" in csv_res.text

    # Step 16: Scientist Review & Approval
    rev = client.post(
        f"/api/doe-studies/{sid}/review-design",
        json={"status": "Approved", "notes": "Verified D-efficiency and factor ranges"},
    )
    assert rev.status_code == 200
    assert rev.json()["design_approval_status"] == "Approved"
    assert rev.json()["status"] == "Released for Execution"
