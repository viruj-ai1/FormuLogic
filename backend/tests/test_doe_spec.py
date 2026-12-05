"""Tests for 2^3, 2^(4-1) Res IV, 3-factor CCD/BBD, evaluation, seed reproducibility, and endpoints."""

import pytest
from fastapi.testclient import TestClient

import database
import main
from scientific_engine.design_evaluation import evaluate_design_detailed
from scientific_engine.doe import (
    generate_ccd,
    generate_coded_matrix,
    generate_fractional_factorial,
)


def test_2_pow_3_full_factorial():
    rows, cp = generate_coded_matrix("2-Level Full Factorial", k=3, center_points=2)
    assert len(rows) == 8 + 2
    assert cp == 2
    ev = evaluate_design_detailed(rows, main_effects=True, two_factor_interactions=True, quadratic_effects=False, center_points=cp)
    assert ev["estimable"] is True
    assert ev["rank"] == 7
    assert ev["condition_number"] is not None
    assert ev["a_efficiency"] > 0


def test_2_pow_4_minus_1_resolution_iv():
    res = generate_fractional_factorial(k=4, p=1, center_points=0, seed=42)
    assert len(res["rows"]) == 8
    assert res["resolution"] == "IV"
    assert res["defining_relation"] == "I = ABCD"
    assert "D = ABC" in res["generators"]
    assert res["aliases"]["AB"] == "CD"


def test_3_factor_ccd_variants():
    circ = generate_ccd(k=3, face_type="circumscribed", center_points=3)
    assert len(circ["rows"]) == 8 + 6 + 3
    assert len(circ["warnings"]) == 1  # alpha > 1 warning

    insc = generate_ccd(k=3, face_type="inscribed", center_points=3)
    assert all(abs(v) <= 1.0 for r in insc["rows"] for v in r)
    assert insc["warnings"] == []

    fc = generate_ccd(k=3, face_type="face_centered", center_points=3)
    assert fc["alpha"] == 1.0
    assert fc["warnings"] == []


def test_3_factor_bbd_and_unestimable_metrics():
    rows, cp = generate_coded_matrix("Box-Behnken Design (BBD)", k=3, center_points=3)
    assert len(rows) == 15
    # Test rank-deficient matrix reports unestimable metrics instead of failing silently
    ev_bad = evaluate_design_detailed(rows[:4], main_effects=True, two_factor_interactions=True, quadratic_effects=True)
    assert ev_bad["estimable"] is False
    assert "d_efficiency" in ev_bad["unestimable_metrics"]
    assert "condition_number" in ev_bad["unestimable_metrics"]


def test_fixed_seed_reproducibility():
    r1 = generate_ccd(k=3, face_type="circumscribed", center_points=3, seed=123)
    r2 = generate_ccd(k=3, face_type="circumscribed", center_points=3, seed=123)
    assert r1["rows"] == r2["rows"]


def test_design_options_and_designs_endpoints(tmp_path, monkeypatch):
    db_file = tmp_path / "test_doe_spec.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)

    client = TestClient(main.app)
    pid = client.post("/api/products", json={"name": "DAPI", "api_name": "DAPI"}).json()["id"]
    prid = client.post(f"/api/products/{pid}/projects", json={"name": "DProj"}).json()["id"]
    uo = client.post(f"/api/projects/{prid}/unit-operations", json={"name": "Rxn", "operation_type": "Chemical Reaction"}).json()["id"]
    sid = client.post(f"/api/projects/{prid}/doe-studies", json={"unit_operation_id": uo, "name": "DStudy"}).json()["id"]

    r_opts = client.get(f"/api/doe-studies/{sid}/design-options")
    assert r_opts.status_code == 200
    assert len(r_opts.json()["options"]) >= 5

    r_des = client.get(f"/api/doe-studies/{sid}/designs")
    assert r_des.status_code == 200
    assert r_des.json()["study_id"] == sid
