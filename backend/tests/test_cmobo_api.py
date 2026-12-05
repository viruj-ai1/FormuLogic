"""API tests for CMOBO endpoints (/optimization/cmobo/suggest, /feedback, /history, /jobs)."""

import json
import pytest
from fastapi.testclient import TestClient

import database
import main


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_cmobo_api.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)


def _seed_study(client: TestClient, include_runs: bool = True) -> int:
    prod = client.post(
        "/api/products",
        json={"name": "Propofol", "api_name": "Propofol", "therapeutic_area": "Anesthetic"},
    ).json()
    proj = client.post(
        f"/api/products/{prod['id']}/projects",
        json={"name": "Alkylation Opt", "scale": "50 mL"},
    ).json()
    uo = client.post(
        f"/api/projects/{proj['id']}/unit-operations",
        json={"name": "Alkylation", "operation_type": "Chemical Reaction"},
    ).json()
    study = client.post(
        f"/api/projects/{proj['id']}/doe-studies",
        json={"unit_operation_id": uo["id"], "name": "CMOBO Study", "objective": "Optimization"},
    ).json()
    sid = study["id"]

    client.post(
        f"/api/doe-studies/{sid}/factors",
        json={"name": "Temperature", "code": "Temp", "low_level": 50.0, "center_level": 75.0, "high_level": 100.0, "unit": "C"},
    )
    client.post(
        f"/api/doe-studies/{sid}/factors",
        json={"name": "Solvent A", "code": "SolventA", "low_level": 0.0, "center_level": 0.5, "high_level": 1.0, "unit": "frac"},
    )
    client.post(
        f"/api/doe-studies/{sid}/responses",
        json={"name": "Yield", "code": "Yield", "goal": "Maximize", "lower_spec": 84.0, "unit": "%"},
    )
    client.post(
        f"/api/doe-studies/{sid}/responses",
        json={"name": "Impurity", "code": "Impurity", "goal": "Minimize", "upper_spec": 0.6, "unit": "%"},
    )

    if include_runs:
        conn = database.get_connection(database.DB_PATH)
        try:
            pts = [
                (50.0, 0.1),
                (60.0, 0.3),
                (70.0, 0.5),
                (75.0, 0.4),
                (80.0, 0.6),
                (85.0, 0.3),
                (90.0, 0.7),
                (95.0, 0.5),
            ]
            for idx, (temp, sa) in enumerate(pts, start=1):
                y_val = 80.0 + 0.25 * (temp - 50.0) + 2.0 * sa - 0.002 * (temp - 80.0) ** 2
                imp_val = 0.15 + 0.012 * max(0.0, temp - 70.0) ** 1.3 + 0.05 * sa
                conn.execute(
                    """
                    INSERT INTO doe_runs (
                        study_id, standard_order, run_order, run_identifier, block_id,
                        is_center_point, coded_values, actual_values, response_values,
                        actual_operating_conditions, run_status, outlier_flag, audit_log
                    ) VALUES (?, ?, ?, ?, 'Block 1', 0, '{}', ?, ?, '{}', 'Completed', 0, '[]')
                    """,
                    (
                        sid,
                        idx,
                        idx,
                        f"RUN-{idx:03d}",
                        json.dumps({"Temp": temp, "SolventA": sa}),
                        json.dumps({"Yield": y_val, "Impurity": imp_val}),
                    ),
                )
            conn.commit()
        finally:
            conn.close()
    return sid


def test_cmobo_suggest_feedback_and_history_flow():
    client = TestClient(main.app)
    sid = _seed_study(client, include_runs=True)

    # 1. Suggest candidates synchronously
    resp = client.post(
        "/optimization/cmobo/suggest",
        json={
            "experiment_id": sid,
            "n_candidates": 3,
            "mc_samples": 32,
            "seed": 42,
            "constraints": [
                {"kind": "factor_bound", "target_name": "Temp", "upper": 85.0},
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["experiment_id"] == sid
    assert data["round_id"] >= 1
    assert len(data["candidates"]) >= 1
    assert len(data["observed_pareto_front"]) >= 1
    assert set(data["model_quality"].keys()) == {"Yield", "Impurity"}

    # 2. Submit confirmation feedback
    chosen = data["candidates"][0]["factors"]
    fb = client.post(
        "/optimization/cmobo/feedback",
        json={
            "experiment_id": sid,
            "runs": [
                {
                    "factors": chosen,
                    "responses": {"Yield": 90.5, "Impurity": 0.28},
                    "batch_id": "CMOBO-BATCH-1",
                    "operator": "Chemist",
                }
            ],
        },
    )
    assert fb.status_code == 200
    fb_data = fb.json()
    assert fb_data["source"] == "cmobo_confirmation"
    assert len(fb_data["added_run_ids"]) == 1

    # Verify DB row has source = 'cmobo_confirmation'
    conn = database.get_connection(database.DB_PATH)
    try:
        row = conn.execute(
            "SELECT source, run_status FROM doe_runs WHERE id = ?",
            (fb_data["added_run_ids"][0],),
        ).fetchone()
        assert row["source"] == "cmobo_confirmation"
        assert row["run_status"] == "Completed"
    finally:
        conn.close()

    # 3. History lists the persisted round
    hist = client.get(f"/optimization/cmobo/history/{sid}")
    assert hist.status_code == 200
    hist_list = hist.json()
    assert len(hist_list) == 1
    assert hist_list[0]["round_id"] == data["round_id"]
    assert hist_list[0]["seed"] == 42


def test_cmobo_async_job_endpoint():
    client = TestClient(main.app)
    sid = _seed_study(client, include_runs=True)

    resp = client.post(
        "/optimization/cmobo/suggest",
        json={"experiment_id": sid, "n_candidates": 2, "mc_samples": 32, "seed": 7, "run_async": True},
    )
    assert resp.status_code == 202
    job = resp.json()
    assert "job_id" in job

    status_resp = client.get(f"/optimization/cmobo/jobs/{job['job_id']}")
    assert status_resp.status_code == 200
    status_data = status_resp.json()
    assert status_data["status"] == "completed"
    assert len(status_data["result"]["candidates"]) >= 1


def test_cmobo_api_validation_4xx_errors():
    client = TestClient(main.app)
    sid_empty = _seed_study(client, include_runs=False)
    sid_ok = _seed_study(client, include_runs=True)

    # 404 on unknown experiment
    r404 = client.post("/optimization/cmobo/suggest", json={"experiment_id": 99999})
    assert r404.status_code == 404

    # 400 on not enough data
    r_nodata = client.post("/optimization/cmobo/suggest", json={"experiment_id": sid_empty})
    assert r_nodata.status_code == 400
    assert "at least" in r_nodata.json()["detail"].lower()

    # 400 on infeasible factor bounds
    r_infeas = client.post(
        "/optimization/cmobo/suggest",
        json={
            "experiment_id": sid_ok,
            "constraints": [
                {"kind": "factor_bound", "target_name": "Temp", "lower": 90.0, "upper": 60.0}
            ],
        },
    )
    assert r_infeas.status_code == 400

    # 400 on unknown factor name in feedback
    r_unk = client.post(
        "/optimization/cmobo/feedback",
        json={
            "experiment_id": sid_ok,
            "runs": [{"factors": {"UnknownFactor": 1.0}, "responses": {"Yield": 90.0}}],
        },
    )
    assert r_unk.status_code == 400
    assert "unknown factor" in r_unk.json()["detail"].lower()
