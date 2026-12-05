"""QbD repository using SQLAlchemy 2.x ORM."""

from typing import List, Optional
from sqlalchemy import select

from app.models.qbd import (
    ControlStrategy,
    Cqa,
    DsQtppItem,
    ProcessParameter,
    RiskAssessment,
    UnitOperation,
)
from app.repositories.base import BaseRepository


class QbdRepository(BaseRepository):
    def list_unit_operations(self, project_id: int) -> List[UnitOperation]:
        with self.session_scope() as session:
            return list(
                session.scalars(
                    select(UnitOperation)
                    .where(UnitOperation.project_id == project_id)
                    .order_by(UnitOperation.sequence_order.asc())
                )
            )

    def list_qtpp(self, product_id: int) -> List[DsQtppItem]:
        with self.session_scope() as session:
            return list(
                session.scalars(
                    select(DsQtppItem).where(DsQtppItem.product_id == product_id).order_by(DsQtppItem.id.asc())
                )
            )

    def list_cqas(self, product_id: int) -> List[Cqa]:
        with self.session_scope() as session:
            return list(
                session.scalars(select(Cqa).where(Cqa.product_id == product_id).order_by(Cqa.id.asc()))
            )

    def list_parameters(self, unit_operation_id: int) -> List[ProcessParameter]:
        with self.session_scope() as session:
            return list(
                session.scalars(
                    select(ProcessParameter)
                    .where(ProcessParameter.unit_operation_id == unit_operation_id)
                    .order_by(ProcessParameter.id.asc())
                )
            )

    def list_risk_assessments(self, project_id: int) -> List[RiskAssessment]:
        with self.session_scope() as session:
            return list(
                session.scalars(
                    select(RiskAssessment)
                    .where(RiskAssessment.project_id == project_id)
                    .order_by(RiskAssessment.id.asc())
                )
            )

    def get_control_strategy(self, project_id: int) -> Optional[ControlStrategy]:
        with self.session_scope() as session:
            return session.scalar(
                select(ControlStrategy).where(ControlStrategy.project_id == project_id)
            )
