from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator

from app.core.constants import (
    DEFAULT_PROJECT_DOSAGE_FORM,
    DEFAULT_PROJECT_SCALE,
    DEFAULT_PROJECT_VERSION,
)


class ProductCreate(BaseModel):
    name: str = Field(..., min_length=1)
    api_name: str = Field(..., min_length=1)
    therapeutic_area: str = ""
    description: str = ""


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    api_name: Optional[str] = None
    therapeutic_area: Optional[str] = None
    description: Optional[str] = None


class ProductOut(BaseModel):
    id: int
    name: str
    api_name: str
    therapeutic_area: str
    description: str
    created_at: str
    project_count: int = 0


class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=1)
    development_stage: str = "Process development"
    objective: str = ""
    dosage_form: Optional[str] = DEFAULT_PROJECT_DOSAGE_FORM
    scale: Optional[str] = DEFAULT_PROJECT_SCALE
    owner: str = ""
    version: Optional[str] = DEFAULT_PROJECT_VERSION


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    development_stage: Optional[str] = None
    objective: Optional[str] = None
    dosage_form: Optional[str] = None
    scale: Optional[str] = None
    owner: Optional[str] = None
    version: Optional[str] = None
    process_flow_approved: Optional[bool] = None


class ProjectOut(BaseModel):
    id: int
    product_id: int
    name: str
    development_stage: str
    objective: str
    dosage_form: str
    scale: str
    owner: str
    version: str
    process_flow_approved: bool
    created_at: str
    unit_operation_count: int = 0


class UnitOperationCreate(BaseModel):
    name: str = Field(..., min_length=1)
    operation_type: str = Field(..., min_length=1)
    description: str = ""
    suggested_factors: List[str] = Field(default_factory=list)
    suggested_responses: List[str] = Field(default_factory=list)


class UnitOperationUpdate(BaseModel):
    name: Optional[str] = None
    operation_type: Optional[str] = None
    description: Optional[str] = None
    suggested_factors: Optional[List[str]] = None
    suggested_responses: Optional[List[str]] = None


class UnitOperationReorder(BaseModel):
    ordered_ids: List[int]


class UnitOperationOut(BaseModel):
    id: int
    project_id: int
    name: str
    operation_type: str
    sequence_order: int
    description: str
    suggested_factors: List[str]
    suggested_responses: List[str]
    created_at: str


# --- Phase 2: DS-QTPP, CQAs, CMAs/CPPs, Risk Assessment ---
class QtppCreate(BaseModel):
    quality_attribute: str = Field(..., min_length=1)
    target_criteria: str = ""
    unit: str = ""
    analytical_method: str = ""
    scientific_justification: str = ""
    source_reference: str = ""
    approval_status: str = "Draft"


class QtppUpdate(BaseModel):
    quality_attribute: Optional[str] = None
    target_criteria: Optional[str] = None
    unit: Optional[str] = None
    analytical_method: Optional[str] = None
    scientific_justification: Optional[str] = None
    source_reference: Optional[str] = None
    approval_status: Optional[str] = None


class QtppOut(BaseModel):
    id: int
    product_id: int
    quality_attribute: str
    target_criteria: str
    unit: str
    analytical_method: str
    scientific_justification: str
    source_reference: str
    approval_status: str
    created_at: str


class CqaCreate(BaseModel):
    qtpp_id: Optional[int] = None
    attribute_name: str = Field(..., min_length=1)
    quality_impact: str = ""
    acceptance_criteria: str = ""
    severity: int = Field(default=3, ge=1, le=5)
    scientific_justification: str = ""
    source: str = ""
    criticality_decision: str = "Potential CQA"


class CqaUpdate(BaseModel):
    qtpp_id: Optional[int] = None
    attribute_name: Optional[str] = None
    quality_impact: Optional[str] = None
    acceptance_criteria: Optional[str] = None
    severity: Optional[int] = Field(default=None, ge=1, le=5)
    scientific_justification: Optional[str] = None
    source: Optional[str] = None
    criticality_decision: Optional[str] = None
    approval_note: Optional[str] = None


class CqaOut(BaseModel):
    id: int
    product_id: int
    qtpp_id: Optional[int]
    attribute_name: str
    quality_impact: str
    acceptance_criteria: str
    severity: int
    scientific_justification: str
    source: str
    criticality_decision: str
    approval_history: List[Dict[str, Any]]
    created_at: str


class ProcessParamCreate(BaseModel):
    name: str = Field(..., min_length=1)
    category: str = "Potential CPP"
    unit: str = ""
    operating_range: str = ""
    scientific_rationale: str = ""


class ProcessParamUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    current_classification: Optional[str] = None
    change_reason: Optional[str] = None
    unit: Optional[str] = None
    operating_range: Optional[str] = None
    scientific_rationale: Optional[str] = None


class ProcessParamOut(BaseModel):
    id: int
    unit_operation_id: int
    name: str
    category: str
    original_classification: str
    current_classification: str
    classification_history: List[Dict[str, Any]]
    unit: str
    operating_range: str
    scientific_rationale: str
    created_at: str


class RiskAssessmentCreate(BaseModel):
    unit_operation_id: int
    process_parameter_id: int
    cqa_id: Optional[int] = None
    severity: int = Field(default=3, ge=1, le=5)
    occurrence: int = Field(default=3, ge=1, le=5)
    detectability: int = Field(default=3, ge=1, le=5)
    uncertainty_level: str = "Medium"
    scientific_evidence: str = ""
    risk_priority_decision: str = "Medium - Monitor / Evaluate"
    rationale: str = ""


class RiskAssessmentUpdate(BaseModel):
    cqa_id: Optional[int] = None
    severity: Optional[int] = Field(default=None, ge=1, le=5)
    occurrence: Optional[int] = Field(default=None, ge=1, le=5)
    detectability: Optional[int] = Field(default=None, ge=1, le=5)
    uncertainty_level: Optional[str] = None
    scientific_evidence: Optional[str] = None
    risk_priority_decision: Optional[str] = None
    rationale: Optional[str] = None


class RiskAssessmentOut(BaseModel):
    id: int
    project_id: int
    unit_operation_id: int
    process_parameter_id: int
    cqa_id: Optional[int]
    severity: int
    occurrence: int
    detectability: int
    rpn: int
    uncertainty_level: str
    scientific_evidence: str
    risk_priority_decision: str
    rationale: str
    created_at: str
    parameter_name: Optional[str] = None
    unit_operation_name: Optional[str] = None
    cqa_name: Optional[str] = None


# --- Phase 3: DOE Study Creation (Steps 7-12) ---
class DoeStudyCreate(BaseModel):
    unit_operation_id: int
    name: str = Field(..., min_length=1)
    objective: str = "Optimization"
    related_cqa_ids: List[int] = Field(default_factory=list)
    related_param_ids: List[int] = Field(default_factory=list)
    version: str = "1.0"
    factor_type_summary: str = "Continuous"
    run_budget: int = Field(default=20, ge=4)
    replicates: int = Field(default=0, ge=0)
    center_points: int = Field(default=3, ge=0)
    has_constraints: bool = False
    has_hard_to_change: bool = False


class DoeStudyUpdate(BaseModel):
    objective: Optional[str] = None
    status: Optional[str] = None
    factor_type_summary: Optional[str] = None
    run_budget: Optional[int] = None
    replicates: Optional[int] = None
    center_points: Optional[int] = None
    has_constraints: Optional[bool] = None
    has_hard_to_change: Optional[bool] = None
    selected_design: Optional[str] = None


class DoeStudyOut(BaseModel):
    id: int
    project_id: int
    unit_operation_id: int
    name: str
    objective: str
    related_cqa_ids: List[int]
    related_param_ids: List[int]
    version: str
    status: str
    factor_type_summary: str
    run_budget: int
    replicates: int
    center_points: int
    has_constraints: bool
    has_hard_to_change: bool
    selected_design: str
    design_evaluation: Dict[str, Any] = Field(default_factory=dict)
    design_approval_status: str = "Pending Review"
    design_review_notes: str = ""
    dataset_locked: bool = False
    dataset_version: str = "1.0"
    experimental_history: List[Dict[str, Any]]
    created_at: str


class DoeRunOut(BaseModel):
    id: int
    study_id: int
    standard_order: int
    run_order: int
    run_identifier: str
    block_id: str
    is_center_point: bool
    coded_values: Dict[str, float]
    actual_values: Dict[str, Any]
    response_values: Dict[str, Any]
    actual_operating_conditions: Dict[str, Any] = Field(default_factory=dict)
    batch_id: str = ""
    equipment_id: str = ""
    operator: str = ""
    start_time: str = ""
    end_time: str = ""
    deviations: str = ""
    observations: str = ""
    run_status: str = "Pending"
    outlier_flag: bool = False
    exclusion_reason: str = ""
    audit_log: List[Dict[str, Any]] = Field(default_factory=list)
    instructions: str


class DoeRunUpdate(BaseModel):
    response_values: Optional[Dict[str, Any]] = None
    actual_operating_conditions: Optional[Dict[str, Any]] = None
    batch_id: Optional[str] = None
    equipment_id: Optional[str] = None
    operator: Optional[str] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    deviations: Optional[str] = None
    observations: Optional[str] = None
    run_status: Optional[str] = None
    outlier_flag: Optional[bool] = None
    exclusion_reason: Optional[str] = None
    changed_by: Optional[str] = None
    change_reason: Optional[str] = None

    @field_validator("response_values")
    @classmethod
    def validate_response_values_numeric(cls, v: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        if v is None:
            return None
        cleaned: Dict[str, Any] = {}
        for k, val in v.items():
            if val is None or val == "":
                cleaned[k] = val
                continue
            if isinstance(val, bool):
                raise ValueError(f"Response '{k}' must be a valid number, not boolean.")
            try:
                num = float(val)
            except (TypeError, ValueError):
                raise ValueError(f"Response '{k}' must be a valid number (got {val!r}).")
            if num != num:  # NaN check
                raise ValueError(f"Response '{k}' cannot be NaN.")
            cleaned[k] = num
        return cleaned


class DesignReviewRequest(BaseModel):
    status: str  # Approved | Rejected
    notes: str = ""


class DoeFactorCreate(BaseModel):
    name: str = Field(..., min_length=1)
    code: str = Field(..., min_length=1)
    factor_type: str = "Continuous"
    unit: str = ""
    low_level: Optional[float] = None
    center_level: Optional[float] = None
    high_level: Optional[float] = None
    levels_json: List[str] = Field(default_factory=list)
    is_hard_to_change: bool = False
    constraint_note: str = ""
    source: str = ""
    justification: str = ""
    unit_operation_id: Optional[int] = None


class DoeFactorOut(BaseModel):
    id: int
    study_id: int
    name: str
    code: str
    factor_type: str
    unit: str
    low_level: Optional[float]
    center_level: Optional[float]
    high_level: Optional[float]
    levels_json: List[str]
    is_hard_to_change: bool
    constraint_note: str
    source: str
    justification: str
    unit_operation_id: Optional[int]
    created_at: str


class DoeResponseCreate(BaseModel):
    name: str = Field(..., min_length=1)
    code: str = Field(..., min_length=1)
    unit: str = ""
    analytical_method: str = ""
    lower_spec: Optional[float] = None
    upper_spec: Optional[float] = None
    target_value: Optional[float] = None
    goal: str = "Maximize"
    weight: int = Field(default=3, ge=1, le=5)
    cqa_id: Optional[int] = None
    measurement_type: str = "Continuous"
    goal_justification: str = ""


class DoeResponseOut(BaseModel):
    id: int
    study_id: int
    name: str
    code: str
    unit: str
    analytical_method: str
    lower_spec: Optional[float]
    upper_spec: Optional[float]
    target_value: Optional[float]
    goal: str
    weight: int
    cqa_id: Optional[int]
    measurement_type: str
    goal_justification: str
    created_at: str


class DoeModelUpsert(BaseModel):
    main_effects: bool = True
    two_factor_interactions: bool = True
    quadratic_effects: bool = True
    higher_order_terms: bool = False
    blocking_effects: bool = False
    custom_terms: List[str] = Field(default_factory=list)


class DoeModelOut(BaseModel):
    id: int
    study_id: int
    main_effects: bool
    two_factor_interactions: bool
    quadratic_effects: bool
    higher_order_terms: bool
    blocking_effects: bool
    custom_terms: List[str]
    estimated_coefficients: int
    min_runs_for_fit: int = 1
    recommended_min_runs: int = 5
    created_at: str

