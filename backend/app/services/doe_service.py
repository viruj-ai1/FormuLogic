"""DOE, Statistical Analysis, and Optimization service backed by scientific_engine."""

from scientific_engine.analysis import run_statistical_analysis
from scientific_engine.design_evaluation import evaluate_design
from scientific_engine.doe import (
    estimate_model_coefficients,
    generate_coded_matrix,
    recommend_designs,
)
from scientific_engine.optimization import (
    optimize_desirability,
    run_monte_carlo_robustness,
)
from scientific_engine.prediction import _eval_model_row as eval_model_row

__all__ = [
    "estimate_model_coefficients",
    "recommend_designs",
    "generate_coded_matrix",
    "evaluate_design",
    "run_statistical_analysis",
    "optimize_desirability",
    "run_monte_carlo_robustness",
    "eval_model_row",
]
