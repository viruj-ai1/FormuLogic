"""DOE domain ORM models: DoeStudy, DoeFactor, DoeResponse, DoeModel, DoeRun, DoeAnalysis, ConfirmationRun."""

from typing import Optional
from sqlalchemy import Float, ForeignKey, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class DoeStudy(Base):
    __tablename__ = "doe_studies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    unit_operation_id: Mapped[int] = mapped_column(Integer, ForeignKey("unit_operations.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    objective: Mapped[str] = mapped_column(Text, nullable=False, default="Optimization", server_default="Optimization")
    related_cqa_ids: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    related_param_ids: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    version: Mapped[str] = mapped_column(Text, nullable=False, default="1.0", server_default="1.0")
    status: Mapped[str] = mapped_column(Text, nullable=False, default="Draft", server_default="Draft")
    factor_type_summary: Mapped[str] = mapped_column(Text, nullable=False, default="Continuous", server_default="Continuous")
    run_budget: Mapped[int] = mapped_column(Integer, nullable=False, default=20, server_default="20")
    replicates: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    center_points: Mapped[int] = mapped_column(Integer, nullable=False, default=3, server_default="3")
    has_constraints: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    has_hard_to_change: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    selected_design: Mapped[str] = mapped_column(Text, default="", server_default="")
    design_evaluation: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    design_approval_status: Mapped[str] = mapped_column(Text, nullable=False, default="Pending Review", server_default="Pending Review")
    design_review_notes: Mapped[str] = mapped_column(Text, default="", server_default="")
    dataset_locked: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    dataset_version: Mapped[str] = mapped_column(Text, nullable=False, default="1.0", server_default="1.0")
    seed: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    generation_config: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    engine_version: Mapped[str] = mapped_column(Text, nullable=False, default="0.1.0", server_default="0.1.0")
    calculation_settings: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    experimental_history: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class DoeFactor(Base):
    __tablename__ = "doe_factors"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    study_id: Mapped[int] = mapped_column(Integer, ForeignKey("doe_studies.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    code: Mapped[str] = mapped_column(Text, nullable=False)
    factor_type: Mapped[str] = mapped_column(Text, nullable=False, default="Continuous", server_default="Continuous")
    unit: Mapped[str] = mapped_column(Text, default="", server_default="")
    low_level: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    center_level: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    high_level: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    levels_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    is_hard_to_change: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    constraint_note: Mapped[str] = mapped_column(Text, default="", server_default="")
    source: Mapped[str] = mapped_column(Text, default="", server_default="")
    justification: Mapped[str] = mapped_column(Text, default="", server_default="")
    unit_operation_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class DoeResponse(Base):
    __tablename__ = "doe_responses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    study_id: Mapped[int] = mapped_column(Integer, ForeignKey("doe_studies.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    code: Mapped[str] = mapped_column(Text, nullable=False)
    unit: Mapped[str] = mapped_column(Text, default="", server_default="")
    analytical_method: Mapped[str] = mapped_column(Text, default="", server_default="")
    lower_spec: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    upper_spec: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    target_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    goal: Mapped[str] = mapped_column(Text, nullable=False, default="Maximize", server_default="Maximize")
    weight: Mapped[int] = mapped_column(Integer, nullable=False, default=3, server_default="3")
    cqa_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    measurement_type: Mapped[str] = mapped_column(Text, nullable=False, default="Continuous", server_default="Continuous")
    goal_justification: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class DoeModel(Base):
    __tablename__ = "doe_models"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    study_id: Mapped[int] = mapped_column(Integer, ForeignKey("doe_studies.id", ondelete="CASCADE"), nullable=False, unique=True)
    main_effects: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    two_factor_interactions: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    quadratic_effects: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    higher_order_terms: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    blocking_effects: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    custom_terms: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    estimated_coefficients: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class DoeRun(Base):
    __tablename__ = "doe_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    study_id: Mapped[int] = mapped_column(Integer, ForeignKey("doe_studies.id", ondelete="CASCADE"), nullable=False)
    standard_order: Mapped[int] = mapped_column(Integer, nullable=False)
    run_order: Mapped[int] = mapped_column(Integer, nullable=False)
    run_identifier: Mapped[str] = mapped_column(Text, nullable=False)
    block_id: Mapped[str] = mapped_column(Text, nullable=False, default="Block 1", server_default="Block 1")
    is_center_point: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    coded_values: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    actual_values: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    response_values: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    actual_operating_conditions: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    batch_id: Mapped[str] = mapped_column(Text, default="", server_default="")
    equipment_id: Mapped[str] = mapped_column(Text, default="", server_default="")
    operator: Mapped[str] = mapped_column(Text, default="", server_default="")
    start_time: Mapped[str] = mapped_column(Text, default="", server_default="")
    end_time: Mapped[str] = mapped_column(Text, default="", server_default="")
    deviations: Mapped[str] = mapped_column(Text, default="", server_default="")
    observations: Mapped[str] = mapped_column(Text, default="", server_default="")
    run_status: Mapped[str] = mapped_column(Text, nullable=False, default="Pending", server_default="Pending")
    outlier_flag: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    exclusion_reason: Mapped[str] = mapped_column(Text, default="", server_default="")
    audit_log: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    instructions: Mapped[str] = mapped_column(Text, default="", server_default="")
    source: Mapped[str] = mapped_column(Text, default="", server_default="")


class DoeAnalysis(Base):
    __tablename__ = "doe_analyses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    study_id: Mapped[int] = mapped_column(Integer, ForeignKey("doe_studies.id", ondelete="CASCADE"), nullable=False)
    response_code: Mapped[str] = mapped_column(Text, nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    transformation: Mapped[str] = mapped_column(Text, nullable=False, default="None", server_default="None")
    model_config: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    results_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    adequacy_decision: Mapped[str] = mapped_column(Text, nullable=False, default="Requires further investigation", server_default="Requires further investigation")
    adequacy_notes: Mapped[str] = mapped_column(Text, default="", server_default="")
    seed: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    engine_version: Mapped[str] = mapped_column(Text, nullable=False, default="0.1.0", server_default="0.1.0")
    calculation_settings: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class ConfirmationRun(Base):
    __tablename__ = "confirmation_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    study_id: Mapped[int] = mapped_column(Integer, ForeignKey("doe_studies.id", ondelete="CASCADE"), nullable=False)
    run_type: Mapped[str] = mapped_column(Text, nullable=False, default="Predicted Optimum", server_default="Predicted Optimum")
    factor_settings: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    predicted_responses: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    observed_responses: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    prediction_errors: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    status: Mapped[str] = mapped_column(Text, nullable=False, default="Planned", server_default="Planned")
    notes: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class DoeStudyVersion(Base):
    """Immutable snapshot of a DOE study on approval."""

    __tablename__ = "doe_study_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    study_id: Mapped[int] = mapped_column(Integer, ForeignKey("doe_studies.id", ondelete="CASCADE"), nullable=False)
    version: Mapped[str] = mapped_column(Text, nullable=False)
    snapshot_json: Mapped[str] = mapped_column(Text, nullable=False)
    seed: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    generation_config: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    engine_version: Mapped[str] = mapped_column(Text, nullable=False, default="0.1.0", server_default="0.1.0")
    calculation_settings: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    approved_by: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class CmoboSuggestionRound(Base):
    """Persisted CMOBO suggestion round (inputs, outputs, GP metrics, seed, timestamp)."""

    __tablename__ = "cmobo_suggestion_rounds"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    experiment_id: Mapped[int] = mapped_column(Integer, ForeignKey("doe_studies.id", ondelete="CASCADE"), nullable=False)
    seed: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    request_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    result_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}", server_default="{}")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)
