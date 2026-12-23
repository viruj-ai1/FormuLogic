"""Thin shim re-exporting statistical analysis from scientific_engine."""

from scientific_engine.analysis.stats import (
    MODEL_VALIDATION_THRESHOLDS,
    _build_terms_and_matrix,
    backward_elimination,
    compute_factor_response_analysis,
    compute_model_diagnostics,
    get_remediation,
    predict_with_intervals,
    run_statistical_analysis,
    validate_model,
)

__all__ = [
    "MODEL_VALIDATION_THRESHOLDS",
    "get_remediation",
    "validate_model",
    "run_statistical_analysis",
    "backward_elimination",
    "predict_with_intervals",
    "compute_factor_response_analysis",
    "compute_model_diagnostics",
    "_build_terms_and_matrix",
]

