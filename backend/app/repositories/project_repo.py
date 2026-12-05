"""Project repository using SQLAlchemy 2.x ORM."""

from typing import List, Optional
from sqlalchemy import select

from app.models.project import Project
from app.repositories.base import BaseRepository


class ProjectRepository(BaseRepository):
    def list_by_product(self, product_id: int) -> List[Project]:
        with self.session_scope() as session:
            return list(
                session.scalars(
                    select(Project).where(Project.product_id == product_id).order_by(Project.id.desc())
                )
            )

    def get_by_id(self, project_id: int) -> Optional[Project]:
        with self.session_scope() as session:
            return session.get(Project, project_id)

    def delete(self, project_id: int) -> bool:
        with self.session_scope() as session:
            obj = session.get(Project, project_id)
            if not obj:
                return False
            session.delete(obj)
            return True
