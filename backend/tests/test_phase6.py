import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_phase6.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_phase6_statistical_analysis_anova_and_adequacy():
    client = TestClient(main.app)

    pid = client.post("/api/products", json={"name": "API-6", "api_name": "API-6"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "Dev 6"}).json()["id"]
    uo_id = client.post(
        f"/api/projects/{prid}/unit-operations",
        json={"name": "Reaction", "operation_type": "Chemical Reaction"},
    ).json()["id"]
    sid = client.post(
        f"/api/projects/{prid}/doe-studies",
        json={"unit_operation_id": uo_id, "name": "Stats Study", "objective": "Optimization", "center_points": 3},
    ).json()["id"]

    client.post(
        f"/api/doe-studies/{sid}/factors",
        json={"name": "Temp", "code": "A", "factor_type": "Continuous", "low_level": 40, "center_level": 50, "high_level": 60},
    )
    client.post(
        f"/api/doe-studies/{sid}/factors",
        json={"name": "Time", "code": "B", "factor_type": "Continuous", "low_level": 2, "center_level": 4, "high_level": 6},
    )
    client.post(
        f"/api/doe-studies/{sid}/responses",
        json={"name": "Yield", "code": "Y1", "unit": "%", "goal": "Maximize"},
    )
    client.patch(f"/api/doe-studies/{sid}", json={"selected_design": "Central Composite Design (CCD)"})
    client.post(f"/api/doe-studies/{sid}/generate-design")

    runs = client.get(f"/api/doe-studies/{sid}/runs").json()
    for r in runs:
        a = r["coded_values"]["A"]
        b = r["coded_values"]["B"]
        y = 85.0 + 4.0 * a + 2.5 * b - 2.0 * (a ** 2) + 0.1 * r["run_order"]
        client.patch(f"/api/doe-runs/{r['id']}", json={"response_values": {"Y1": round(y, 2)}})

    # Run Statistical Analysis
    res = client.post(
        f"/api/doe-studies/{sid}/analyze",
        json={
            "response_code": "Y1",
            "transformation": "None",
            "main_effects": True,
            "two_factor_interactions": True,
            "quadratic_effects": True,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["results"]["quality"]["r2"] > 0.9
    assert data["results"]["anova"]["p_model"] < 0.01
    assert data["results"]["preprocessing"]["pure_error_df"] >= 2

    # Update Adequacy Decision
    adeq = client.patch(
        f"/api/doe-analyses/{data['id']}/adequacy",
        json={"adequacy_decision": "Suitable for interpretation and prediction within the studied domain", "adequacy_notes": "R2 & PRESS-R2 strong"},
    )
    assert adeq.status_code == 200
    assert adeq.json()["adequacy_decision"].startswith("Suitable")
