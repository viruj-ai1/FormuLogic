"""Thin shim re-exporting DOE design generation and evaluation from scientific_engine."""

from scientific_engine.design_evaluation.evaluator import evaluate_design
from scientific_engine.doe.generator import (
    _build_model_matrix,
    _d_optimal_coordinate_exchange,
    generate_coded_matrix,
    generate_design,
)

__all__ = [
    "evaluate_design",
    "generate_coded_matrix",
    "generate_design",
    "_build_model_matrix",
    "_d_optimal_coordinate_exchange",
]
