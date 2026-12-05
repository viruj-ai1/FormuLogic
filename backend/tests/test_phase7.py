import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_phase7.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def test_phase7_prediction_optimization_design_space_and_robustness():
    client = TestClient(main.app)

    pid = client.post("/api/products", json={"name": "API-7", "api_name": "API-7"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "Dev 7"}).json()["id"]
    uo_id = client.post(
        f"/api/projects/{prid}/unit-operations",
        json={"name": "Reaction", "operation_type": "Chemical Reaction"},
    ).json()["id"]
    sid = client.post(
        f"/api/projects/{prid}/doe-studies",
        json={"unit_operation_id": uo_id, "name": "Opt Study", "objective": "Optimization", "center_points": 3},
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
        json={"name": "Yield", "code": "Y1", "unit": "%", "goal": "Maximize", "lower_spec": 80.0, "upper_spec": 100.0, "weight": 5},
    )
    client.patch(f"/api/doe-studies/{sid}", json={"selected_design": "Central Composite Design (CCD)"})
    client.post(f"/api/doe-studies/{sid}/generate-design")

    runs = client.get(f"/api/doe-studies/{sid}/runs").json()
    for r in runs:
        a = r["coded_values"]["A"]
        b = r["coded_values"]["B"]
        y = 85.0 + 4.0 * a + 2.5 * b - 1.5 * (a ** 2)
        client.patch(f"/api/doe-runs/{r['id']}", json={"response_values": {"Y1": round(y, 2)}})

    client.post(
        f"/api/doe-studies/{sid}/analyze",
        json={"response_code": "Y1", "main_effects": True, "two_factor_interactions": True, "quadratic_effects": True},
    )

    # Step 27: Predict
    pred = client.post(f"/api/doe-studies/{sid}/predict", json={"coded_settings": {"A": 0.5, "B": 0.5}})
    assert pred.status_code == 200
    assert "Y1" in pred.json()["predictions"]

    # Step 28: Optimize
    opt = client.post(f"/api/doe-studies/{sid}/optimize")
    assert opt.status_code == 200
    assert len(opt.json()) >= 1
    assert opt.json()[0]["overall_desirability"] > 0

    # Step 29: Design Space
    ds = client.post(f"/api/doe-studies/{sid}/design-space", json={"factor_x": "A", "factor_y": "B"})
    assert ds.status_code == 200
    assert len(ds.json()["cells"]) == 441

    # Step 30: Robustness Monte Carlo
    rob = client.post(
        f"/api/doe-studies/{sid}/robustness",
        json={"setpoint_coded": {"A": 0.5, "B": 0.5}, "sigmas_coded": {"A": 0.1, "B": 0.1}, "simulations": 1000},
    )
    assert rob.status_code == 200
    assert rob.json()["simulations"] == 1000
    assert 0 <= rob.json()["probability_of_success"] <= 100
