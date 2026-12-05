# Current State of Backend & Scientific Engine

## Backend Modules (`backend/`)

- `backend/main.py`: Thin shim re-exporting `app` and `DB_PATH` from `app.main`.
- `backend/database.py`: SQLite `DB_PATH`, `get_connection()`, and `init_db()` (via SQLAlchemy `Base.metadata.create_all`).
- `backend/models.py`: Pydantic request/response schemas (`ProductCreate`, `ProjectCreate`, `DoeStudyCreate`, etc.).
- `backend/doe_engine.py`, `backend/design_generator.py`, `backend/stats_engine.py`, `backend/optimization_engine.py`: Thin shims re-exporting from `scientific_engine`.
- `backend/library.py`: `UNIT_OPERATION_LIBRARY` reference data.
- `backend/app/main.py`: FastAPI `app`, CORS, startup, and router registration (`/api/*` and `/api/v1/*`).
- `backend/app/api/`: Domain routers (`health.py`, `products.py`, `projects.py`, `qbd.py`, `doe.py`, `jobs.py`).
- `backend/app/services/`: `doe_service.py`, `qbd_library.py`, `storage_service.py`, `audit_service.py`, `report_service.py`, `reasoning_service.py`, `explanation_service.py`.
- `backend/app/models/`: SQLAlchemy 2.x ORM models (`product.py`, `project.py`, `qbd.py`, `doe.py`, `user.py` with `AuditLog`).
- `backend/app/repositories/`: `BaseRepository`, `ProductRepository`, `ProjectRepository`, `QbdRepository`, `DoeRepository`.

## Scientific Engine (`scientific_engine/`)

- `scientific_engine/doe/`: `estimate_model_coefficients`, `recommend_designs`, `generate_coded_matrix`, `generate_design`, `generate_fractional_factorial`, `generate_ccd`, `randomize_rows`.
- `scientific_engine/design_evaluation/`: `evaluate_design`, `evaluate_design_detailed`.
- `scientific_engine/analysis/`: `run_statistical_analysis`, `compare_models`.
- `scientific_engine/diagnostics/`: `run_statistical_analysis`, `run_extended_diagnostics`.
- `scientific_engine/prediction/`: `_eval_model_row`, `predict_with_intervals`.
- `scientific_engine/optimization/`: `optimize_desirability`, `optimize_constrained_de`, `run_monte_carlo_robustness`, `recommend_next_runs`.
- `scientific_engine/knowledge/`: `load_knowledge_base`, `get_candidate_factors`, `check_safety_constraints`.
- `scientific_engine/doe_advisor/`: `advise_doe_design`.

## Test Results (`pytest -v`)

All **49** tests pass, including:
- `tests/test_characterization.py`: Full factorial, fractional factorial (`seed=42`), CCD, BBD, regression + ANOVA fit, optimization run (`seed=42`), and main API endpoints via `TestClient`.
- `tests/test_api.py`, `tests/test_phase2.py`–`tests/test_phase8.py`, `tests/test_benchmarks.py`, `tests/test_scientific_engine_smoke.py`.
- `tests/test_doe_spec.py`, `tests/test_analysis_diagnostics_prediction.py`, `tests/test_optimization_jobs.py`, `tests/test_execution_import.py`, `tests/test_reports_audit.py`, `tests/test_qbd_process_doe_spec.py`.
- `tests/test_knowledge_base.py`, `tests/test_reasoning_service.py`, `tests/test_doe_advisor.py`, `tests/test_explanation_service.py`, `tests/test_sequential_experimentation.py`, `tests/test_kb_feedback_review.py`.
