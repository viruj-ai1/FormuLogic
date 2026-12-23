"""Tests for the Step 15 QA / RA QbD & DoE report payload."""

import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.api.doe import _row_to_run, compute_model_diagnostics  # noqa: E402
from optimization_engine import optimize_desirability  # noqa: E402
from reports.qbd_report import build_qbd_doe_report_payload  # noqa: E402


def _make_memory_db(include_cmobo: bool = False) -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.executescript(
        """
        CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT);
        CREATE TABLE projects (
            id INTEGER PRIMARY KEY, product_id INTEGER, name TEXT, version TEXT,
            scale TEXT, process_flow_approved INTEGER
        );
        CREATE TABLE unit_operations (id INTEGER PRIMARY KEY, project_id INTEGER, name TEXT, sequence_order INTEGER);
        CREATE TABLE ds_qtpp_items (
            id INTEGER PRIMARY KEY, product_id INTEGER, quality_attribute TEXT,
            target_criteria TEXT, scientific_justification TEXT
        );
        CREATE TABLE cqas (
            id INTEGER PRIMARY KEY, product_id INTEGER, qtpp_id INTEGER, attribute_name TEXT,
            quality_impact TEXT, acceptance_criteria TEXT, severity INTEGER,
            scientific_justification TEXT, criticality_decision TEXT
        );
        CREATE TABLE risk_assessments (id INTEGER PRIMARY KEY, project_id INTEGER, cqa_id INTEGER, occurrence INTEGER, rpn INTEGER);
        CREATE TABLE doe_studies (
            id INTEGER PRIMARY KEY, project_id INTEGER, objective TEXT, selected_design TEXT,
            center_points INTEGER, design_evaluation TEXT, design_review_notes TEXT
        );
        CREATE TABLE doe_factors (
            id INTEGER PRIMARY KEY, study_id INTEGER, code TEXT, name TEXT, unit TEXT,
            factor_type TEXT, low_level REAL, high_level REAL, center_level REAL, is_hard_to_change INTEGER
        );
        CREATE TABLE doe_responses (
            id INTEGER PRIMARY KEY, study_id INTEGER, code TEXT, name TEXT, unit TEXT,
            goal TEXT, lower_spec REAL, upper_spec REAL, target_value REAL, cqa_id INTEGER
        );
        CREATE TABLE doe_models (id INTEGER PRIMARY KEY, study_id INTEGER, main_effects INTEGER, two_factor_interactions INTEGER, quadratic_effects INTEGER);
        CREATE TABLE doe_runs (
            id INTEGER PRIMARY KEY, study_id INTEGER, run_order INTEGER, run_identifier TEXT,
            standard_order INTEGER, block_id TEXT, is_center_point INTEGER,
            actual_values TEXT, coded_values TEXT, response_values TEXT, run_status TEXT
        );
        CREATE TABLE doe_analyses (
            id INTEGER PRIMARY KEY, study_id INTEGER, response_code TEXT,
            transformation TEXT, model_config TEXT, results_json TEXT
        );
        CREATE TABLE confirmation_runs (id INTEGER PRIMARY KEY, study_id INTEGER);
        CREATE TABLE cmobo_suggestion_rounds (
            id INTEGER PRIMARY KEY, experiment_id INTEGER, seed INTEGER, request_json TEXT, result_json TEXT
        );
        """
    )

    conn.execute("INSERT INTO products (id, name) VALUES (1, 'Propofol')")
    conn.execute(
        "INSERT INTO projects (id, product_id, name, version, scale, process_flow_approved) VALUES (1, 1, 'Propofol Optimization', '1.0', 'Lab', 1)"
    )
    conn.execute("INSERT INTO unit_operations (id, project_id, name, sequence_order) VALUES (1, 1, 'Alkylation', 1)")
    conn.execute(
        "INSERT INTO ds_qtpp_items (id, product_id, quality_attribute, target_criteria, scientific_justification) VALUES (1, 1, 'Purity', '>= 99.5%', 'ICH Q3A')"
    )
    conn.execute(
        "INSERT INTO cqas (id, product_id, qtpp_id, attribute_name, quality_impact, acceptance_criteria, severity, scientific_justification, criticality_decision) VALUES (1, 1, 1, 'API Chemical Assay', 'High', '98.0 - 102.0%', 9, 'Potency', 'CQA')"
    )
    conn.execute(
        "INSERT INTO doe_studies (id, project_id, objective, selected_design, center_points, design_evaluation, design_review_notes) VALUES (1, 1, 'Optimization', 'Central Composite Design (CCD)', 3, ?, '')",
        (json.dumps({"num_runs": 17, "center_points": 3, "d_efficiency": 67.62, "aliasing_summary": "Moderate correlation between effects", "power_summary": "High (>85%)"}),),
    )
    conn.execute(
        "INSERT INTO doe_factors (id, study_id, code, name, unit, factor_type, low_level, high_level, center_level, is_hard_to_change) VALUES (1, 1, 'X1', 'Reaction Temperature', 'C', 'continuous', 90, 120, 105, 0)"
    )
    conn.execute(
        "INSERT INTO doe_responses (id, study_id, code, name, unit, goal, lower_spec, upper_spec, target_value, cqa_id) VALUES (1, 1, 'Y1', 'API Chemical Assay', '%', 'maximize', 98.0, 102.0, 100.0, 1)"
    )
    conn.execute(
        "INSERT INTO doe_analyses (id, study_id, response_code, transformation, model_config, results_json) VALUES (1, 1, 'Y1', 'None', '{}', ?)",
        (json.dumps({
            "quality": {"r2": 0.96, "adj_r2": 0.94, "pred_r2": 0.89, "adequate_precision": 18.2, "cv_percent": 0.4, "rmse": 0.12},
            "anova": {"p_model": 0.0001, "p_lack_of_fit": 0.42},
            "coefficients": [{"term": "Intercept", "estimate": 99.5, "p_value": 0.0001}, {"term": "X1", "estimate": 1.1, "p_value": 0.002}],
        }),),
    )
    if include_cmobo:
        conn.execute(
            "INSERT INTO cmobo_suggestion_rounds (id, experiment_id, seed, request_json, result_json) VALUES (1, 1, 42, '{}', ?)",
            (json.dumps({
                "seed": 42,
                "candidates": [{
                    "rank": 1,
                    "factors": {"X1": 110.5},
                    "predicted_means": {"Y1": 99.8},
                    "predicted_stds": {"Y1": 0.1},
                    "feasibility_probability": 0.95,
                    "robustness_score": 0.91,
                }],
            }),),
        )
    conn.commit()
    return conn


def test_report_payload_contains_all_sections_and_generates_rationale():
    conn = _make_memory_db(include_cmobo=False)
    payload = build_qbd_doe_report_payload(
        conn=conn,
        project_id=1,
        compute_diagnostics_fn=compute_model_diagnostics,
        optimize_desirability_fn=optimize_desirability,
        row_to_run_fn=_row_to_run,
    )
    assert payload is not None
    for key in ("qtpp", "cqa", "design", "factors", "responses", "run_matrix", "optimal_settings", "anova", "model_quality"):
        assert key in payload

    assert len(payload["qtpp"]) == 1
    assert payload["cqa"][0]["linked_qtpp_element"] == "Purity"
    assert payload["design"]["rationale"]
    assert "67.62%" in payload["design"]["rationale"]
    # Rationale persisted back to DB
    saved_notes = conn.execute("SELECT design_review_notes FROM doe_studies WHERE id = 1").fetchone()[0]
    assert saved_notes == payload["design"]["rationale"]
    # Bayesian block absent when no CMOBO rounds exist
    assert payload["bayesian_optimization"] is None
    assert "qyndr" not in json.dumps(payload).lower()


def test_report_payload_includes_bayesian_only_when_present():
    conn = _make_memory_db(include_cmobo=True)
    payload = build_qbd_doe_report_payload(
        conn=conn,
        project_id=1,
        compute_diagnostics_fn=compute_model_diagnostics,
        optimize_desirability_fn=optimize_desirability,
        row_to_run_fn=_row_to_run,
    )
    assert payload is not None
    assert payload["bayesian_optimization"] is not None
    assert payload["bayesian_optimization"]["rounds"] == 1
    assert payload["bayesian_optimization"]["best_factors"]["X1"] == 110.5
