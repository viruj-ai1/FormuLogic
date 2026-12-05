"""Thin shim re-exporting statistical analysis from scientific_engine."""

from scientific_engine.analysis.stats import (
    _build_terms_and_matrix,
    run_statistical_analysis,
)

__all__ = ["run_statistical_analysis", "_build_terms_and_matrix"]
