"""Pydantic schemas for Constrained Multi-Objective Bayesian Optimization (CMOBO)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class FactorSpec(BaseModel):
    """Definition of a controllable process factor in the CMOBO search space."""

    name: str = Field(..., description="Unique factor code or name.")
    low: float = Field(..., description="Lower bound in actual engineering units.")
    high: float = Field(..., description="Upper bound in actual engineering units.")
    type: Literal["continuous", "discrete"] = Field(
        default="continuous",
        description="Whether the factor varies continuously or over discrete levels.",
    )
    levels: list[float] | None = Field(
        default=None,
        description="Optional explicit discrete levels when type is 'discrete'.",
    )


class ResponseSpec(BaseModel):
    """Definition of an optimization objective or CQA response."""

    name: str = Field(..., description="Unique response code or name.")
    goal: Literal["maximize", "minimize", "target"] = Field(
        ...,
        description="Optimization direction for this response.",
    )
    target: float | None = Field(
        default=None,
        description="Target value when goal is 'target'.",
    )
    min_limit: float | None = Field(
        default=None,
        description="Optional hard lower specification limit.",
    )
    max_limit: float | None = Field(
        default=None,
        description="Optional hard upper specification limit.",
    )
    weight: float = Field(
        default=1.0,
        ge=0.0,
        description="Relative importance weight for multi-objective trade-offs.",
    )


class ConstraintSpec(BaseModel):
    """Constraint specification over factor bounds, linear factor combinations, or response limits."""

    kind: Literal["factor_bound", "linear_factor", "response_limit"] = Field(
        ...,
        description="Category of constraint to enforce.",
    )
    enforcement: Literal["hard", "soft"] = Field(
        default="hard",
        description="Whether the constraint is enforced strictly (hard) or via penalty/probability (soft).",
    )
    name: str | None = Field(
        default=None,
        description="Optional human-readable constraint label.",
    )
    # factor_bound / response_limit fields
    target_name: str | None = Field(
        default=None,
        description="Factor or response name targeted by a bound/limit constraint.",
    )
    lower: float | None = Field(
        default=None,
        description="Optional lower bound for factor_bound or response_limit.",
    )
    upper: float | None = Field(
        default=None,
        description="Optional upper bound for factor_bound or response_limit.",
    )
    # linear_factor fields: sum(coefficients[f] * x_f) <= rhs (or >= rhs)
    coefficients: dict[str, float] = Field(
        default_factory=dict,
        description="Factor-to-coefficient mapping for linear_factor constraints.",
    )
    sense: Literal["<=", ">=", "=="] = Field(
        default="<=",
        description="Inequality or equality sense for linear_factor constraints.",
    )
    rhs: float | None = Field(
        default=None,
        description="Right-hand side scalar for linear_factor constraints.",
    )
    penalty_weight: float = Field(
        default=1.0,
        ge=0.0,
        description="Penalty weight when enforcement is 'soft'.",
    )


class CMOBORequest(BaseModel):
    """Input payload for running Constrained Multi-Objective Bayesian Optimization."""

    study_id: int | None = Field(
        default=None,
        description="Optional DOE study identifier from which to load historical runs.",
    )
    factors: list[FactorSpec] = Field(
        default_factory=list,
        description="Controllable factor specifications.",
    )
    responses: list[ResponseSpec] = Field(
        default_factory=list,
        description="Response objectives and optional hard limits.",
    )
    constraints: list[ConstraintSpec] = Field(
        default_factory=list,
        description="Additional factor, linear, or response constraints.",
    )
    observations: list[dict[str, Any]] = Field(
        default_factory=list,
        description="Optional inline experimental run records when not loading from study_id.",
    )
    n_candidates: int = Field(
        default=5,
        ge=1,
        le=50,
        description="Number of Pareto / next-experiment candidates to propose.",
    )
    mc_samples: int = Field(
        default=128,
        ge=16,
        description="Monte Carlo samples for acquisition and robustness evaluation.",
    )
    noise_std_fraction: float = Field(
        default=0.02,
        ge=0.0,
        description="Input perturbation fraction used in Monte Carlo robustness scoring.",
    )
    factor_tolerances: dict[str, float] = Field(
        default_factory=dict,
        description="Optional per-factor +/- process tolerances in engineering units (e.g. {'Temp': 2.0}).",
    )
    seed: int | None = Field(
        default=42,
        description="Random seed for reproducible optimization.",
    )


class RobustnessPercentiles(BaseModel):
    """5th, 50th, and 95th percentile predictions for a single response."""

    p5: float = Field(..., description="5th percentile prediction in original units.")
    p50: float = Field(..., description="50th percentile (median) prediction in original units.")
    p95: float = Field(..., description="95th percentile prediction in original units.")


class RobustnessReport(BaseModel):
    """Monte Carlo robustness analysis for a candidate operating point."""

    n_samples: int = Field(..., ge=1, description="Number of Monte Carlo posterior draws.")
    joint_pass_probability: float = Field(
        ...,
        ge=0.0,
        le=1.0,
        description="Probability of meeting all CQA limits jointly under GP posterior uncertainty.",
    )
    individual_pass_probabilities: dict[str, float] = Field(
        default_factory=dict,
        description="Probability of meeting each CQA's limits individually.",
    )
    perturbed_joint_pass_probability: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Joint pass probability when factors are perturbed by process tolerances.",
    )
    perturbed_individual_pass_probabilities: dict[str, float] | None = Field(
        default=None,
        description="Per-response pass probabilities under process tolerance perturbations.",
    )
    percentiles: dict[str, RobustnessPercentiles] = Field(
        default_factory=dict,
        description="5th/50th/95th percentile predictions per response.",
    )


class CandidateResult(BaseModel):
    """Proposed operating point returned by the CMOBO engine."""

    rank: int = Field(..., ge=1, description="1-based candidate rank.")
    factors: dict[str, float] = Field(
        default_factory=dict,
        description="Recommended factor settings in actual engineering units.",
    )
    predicted_means: dict[str, float] = Field(
        default_factory=dict,
        description="Posterior mean predictions for each response.",
    )
    predicted_stds: dict[str, float] = Field(
        default_factory=dict,
        description="Posterior standard deviations for each response.",
    )
    feasibility_probability: float = Field(
        default=1.0,
        ge=0.0,
        le=1.0,
        description="Estimated probability that all hard response constraints are satisfied.",
    )
    acquisition_value: float = Field(
        default=0.0,
        description="Acquisition function score (e.g., qNEHVI / qLogNEHVI).",
    )
    robustness_score: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Optional Monte Carlo robustness score under input perturbations.",
    )
    robustness: RobustnessReport | None = Field(
        default=None,
        description="Detailed Monte Carlo robustness report (pass probabilities and percentiles).",
    )
    is_pareto: bool = Field(
        default=True,
        description="Whether the candidate lies on the estimated feasible Pareto front.",
    )
