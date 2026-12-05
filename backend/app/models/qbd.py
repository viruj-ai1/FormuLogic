"""QbD domain ORM models: UnitOperation, DsQtppItem, Cqa, ProcessParameter, RiskAssessment, ControlStrategy."""

from typing import Optional
from sqlalchemy import ForeignKey, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class UnitOperation(Base):
    __tablename__ = "unit_operations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    operation_type: Mapped[str] = mapped_column(Text, nullable=False)
    sequence_order: Mapped[int] = mapped_column(Integer, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    suggested_factors: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    suggested_responses: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    materials: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    equipment: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class DsQtppItem(Base):
    __tablename__ = "ds_qtpp_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    quality_attribute: Mapped[str] = mapped_column(Text, nullable=False)
    target_criteria: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    unit: Mapped[str] = mapped_column(Text, default="", server_default="")
    analytical_method: Mapped[str] = mapped_column(Text, default="", server_default="")
    scientific_justification: Mapped[str] = mapped_column(Text, default="", server_default="")
    source_reference: Mapped[str] = mapped_column(Text, default="", server_default="")
    approval_status: Mapped[str] = mapped_column(Text, nullable=False, default="Draft", server_default="Draft")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class Cqa(Base):
    __tablename__ = "cqas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    qtpp_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("ds_qtpp_items.id", ondelete="SET NULL"), nullable=True)
    attribute_name: Mapped[str] = mapped_column(Text, nullable=False)
    quality_impact: Mapped[str] = mapped_column(Text, default="", server_default="")
    acceptance_criteria: Mapped[str] = mapped_column(Text, default="", server_default="")
    severity: Mapped[int] = mapped_column(Integer, nullable=False, default=3, server_default="3")
    scientific_justification: Mapped[str] = mapped_column(Text, default="", server_default="")
    source: Mapped[str] = mapped_column(Text, default="", server_default="")
    criticality_decision: Mapped[str] = mapped_column(Text, nullable=False, default="Potential CQA", server_default="Potential CQA")
    approval_history: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class ProcessParameter(Base):
    __tablename__ = "process_parameters"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    unit_operation_id: Mapped[int] = mapped_column(Integer, ForeignKey("unit_operations.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False, default="Potential CPP", server_default="Potential CPP")
    original_classification: Mapped[str] = mapped_column(Text, nullable=False)
    current_classification: Mapped[str] = mapped_column(Text, nullable=False)
    classification_history: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    unit: Mapped[str] = mapped_column(Text, default="", server_default="")
    operating_range: Mapped[str] = mapped_column(Text, default="", server_default="")
    scientific_rationale: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class RiskAssessment(Base):
    __tablename__ = "risk_assessments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    unit_operation_id: Mapped[int] = mapped_column(Integer, ForeignKey("unit_operations.id", ondelete="CASCADE"), nullable=False)
    process_parameter_id: Mapped[int] = mapped_column(Integer, ForeignKey("process_parameters.id", ondelete="CASCADE"), nullable=False)
    cqa_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("cqas.id", ondelete="SET NULL"), nullable=True)
    severity: Mapped[int] = mapped_column(Integer, nullable=False, default=3, server_default="3")
    occurrence: Mapped[int] = mapped_column(Integer, nullable=False, default=3, server_default="3")
    detectability: Mapped[int] = mapped_column(Integer, nullable=False, default=3, server_default="3")
    rpn: Mapped[int] = mapped_column(Integer, nullable=False, default=27, server_default="27")
    uncertainty_level: Mapped[str] = mapped_column(Text, nullable=False, default="Medium", server_default="Medium")
    scientific_evidence: Mapped[str] = mapped_column(Text, default="", server_default="")
    risk_priority_decision: Mapped[str] = mapped_column(Text, nullable=False, default="Medium - Monitor / Evaluate", server_default="Medium - Monitor / Evaluate")
    rationale: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class ControlStrategy(Base):
    __tablename__ = "control_strategies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, unique=True)
    material_controls: Mapped[str] = mapped_column(Text, default="", server_default="")
    cpp_operating_ranges: Mapped[str] = mapped_column(Text, default="", server_default="")
    in_process_controls: Mapped[str] = mapped_column(Text, default="", server_default="")
    finished_api_specs: Mapped[str] = mapped_column(Text, default="", server_default="")
    analytical_monitoring: Mapped[str] = mapped_column(Text, default="", server_default="")
    process_monitoring: Mapped[str] = mapped_column(Text, default="", server_default="")
    approval_status: Mapped[str] = mapped_column(Text, nullable=False, default="Draft", server_default="Draft")
    approved_by: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)


class ProcessEdge(Base):
    __tablename__ = "process_edges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    source_uo_id: Mapped[int] = mapped_column(Integer, ForeignKey("unit_operations.id", ondelete="CASCADE"), nullable=False)
    target_uo_id: Mapped[int] = mapped_column(Integer, ForeignKey("unit_operations.id", ondelete="CASCADE"), nullable=False)
    edge_type: Mapped[str] = mapped_column(Text, nullable=False, default="normal", server_default="normal")
    label: Mapped[str] = mapped_column(Text, default="", server_default="")
