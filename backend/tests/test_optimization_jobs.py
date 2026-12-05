"""Tests for constrained differential_evolution optimization and /api/jobs endpoints."""

from fastapi.testclient import TestClient
import main
from scientific_engine.optimization.optimizer import optimize_constrained_de


def test_constrained_de_reproducibility_and_bounds():
    factors = [
        {"code": "A", "low_level": 10.0, "high_level": 50.0, "center_level": 30.0},
        {"code": "B", "low_level": 1.0, "high_level": 5.0, "center_level": 3.0},
    ]
    responses = [
        {"code": "Y1", "goal": "Maximize", "lower_spec": 70.0, "upper_spec": 95.0, "weight": 3},
    ]
    models = {"Y1": {"Intercept": 85.0, "A": 4.0, "B": -2.0, "A^2": -3.0, "B^2": -1.5}}

    r1 = optimize_constrained_de(factors, responses, models, seed=42, maxiter=20)
    r2 = optimize_constrained_de(factors, responses, models, seed=42, maxiter=20)
    assert r1["best"] == r2["best"]
    assert all(-1.0 <= v <= 1.0 for v in r1["best"]["coded_settings"].values())
    assert r1["settings"]["seed"] == 42


def test_jobs_lifecycle_and_cancel():
    client = TestClient(main.app)
    r_create = client.post("/api/jobs", json={"task_type": "optimization", "study_id": 1})
    assert r_create.status_code == 202
    job_id = r_create.json()["job_id"]

    r_get = client.get(f"/api/jobs/{job_id}")
    assert r_get.status_code == 200
    assert r_get.json()["status"] in ("queued", "running", "completed")

    r_cancel = client.post(f"/api/jobs/{job_id}/cancel")
    assert r_cancel.status_code == 200
    assert r_cancel.json()["status"] == "cancelled"
