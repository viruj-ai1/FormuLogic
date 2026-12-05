"""DOE repository using SQLAlchemy 2.x ORM."""

from typing import List, Optional
from sqlalchemy import select

from app.models.doe import (
    ConfirmationRun,
    DoeAnalysis,
    DoeFactor,
    DoeModel,
    DoeResponse,
    DoeRun,
    DoeStudy,
)
from app.repositories.base import BaseRepository


class DoeRepository(BaseRepository):
    def list_studies(self, project_id: int) -> List[DoeStudy]:
        with self.session_scope() as session:
            return list(
                session.scalars(
                    select(DoeStudy).where(DoeStudy.project_id == project_id).order_by(DoeStudy.id.desc())
                )
            )

    def get_study(self, study_id: int) -> Optional[DoeStudy]:
        with self.session_scope() as session:
            return session.get(DoeStudy, study_id)

    def list_factors(self, study_id: int) -> List[DoeFactor]:
        with self.session_scope() as session:
            return list(
                session.scalars(select(DoeFactor).where(DoeFactor.study_id == study_id).order_by(DoeFactor.id.asc()))
            )

    def list_responses(self, study_id: int) -> List[DoeResponse]:
        with self.session_scope() as session:
            return list(
                session.scalars(
                    select(DoeResponse).where(DoeResponse.study_id == study_id).order_by(DoeResponse.id.asc())
                )
            )

    def get_model(self, study_id: int) -> Optional[DoeModel]:
        with self.session_scope() as session:
            return session.scalar(select(DoeModel).where(DoeModel.study_id == study_id))

    def list_runs(self, study_id: int) -> List[DoeRun]:
        with self.session_scope() as session:
            return list(
                session.scalars(select(DoeRun).where(DoeRun.study_id == study_id).order_by(DoeRun.run_order.asc()))
            )

    def list_analyses(self, study_id: int) -> List[DoeAnalysis]:
        with self.session_scope() as session:
            return list(
                session.scalars(
                    select(DoeAnalysis).where(DoeAnalysis.study_id == study_id).order_by(DoeAnalysis.id.desc())
                )
            )

    def list_confirmations(self, study_id: int) -> List[ConfirmationRun]:
        with self.session_scope() as session:
            return list(
                session.scalars(
                    select(ConfirmationRun)
                    .where(ConfirmationRun.study_id == study_id)
                    .order_by(ConfirmationRun.id.desc())
                )
            )
