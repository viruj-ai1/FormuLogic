"""Typed Pydantic input/output models for scientific_engine."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class DesignResult(BaseModel):
    """Common typed result for generated DOE designs."""

    design_name: str
    coded_rows: List[List[float]]
    center_points: int
    num_runs: int
    num_factors: int
    evaluation: Optional[Dict[str, Any]] = None


class DesignEvaluationResult(BaseModel):
    """Typed output for design evaluation metrics."""

    num_runs: int
    num_coefficients: int
    residual_df: int
    center_points: int
    replicates: int
    estimable: bool
    d_efficiency: float
    max_effect_correlation: float
    avg_prediction_variance: float
    max_prediction_variance: float
    aliasing_summary: str
    power_summary: str


class OptimizationResult(BaseModel):
    """Typed output for a single desirability optimization solution."""

    overall_desirability: float
    coded_settings: Dict[str, float]
    actual_settings: Dict[str, float]
    predicted_responses: Dict[str, float]
    individual_desirabilities: Dict[str, float]


class RobustnessResult(BaseModel):
    """Typed output for Monte Carlo robustness simulation."""

    simulations: int
    acceptable_outcomes: int
    failures: int
    probability_of_success: float
