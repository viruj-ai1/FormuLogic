"""Product repository using SQLAlchemy 2.x ORM."""

from typing import Dict, List, Optional
from sqlalchemy import func, select

from app.models.product import Product
from app.models.project import Project
from app.repositories.base import BaseRepository


class ProductRepository(BaseRepository):
    def list_all(self) -> List[Product]:
        with self.session_scope() as session:
            return list(session.scalars(select(Product).order_by(Product.id.desc())))

    def count_projects_by_product(self) -> Dict[int, int]:
        with self.session_scope() as session:
            rows = session.execute(
                select(Project.product_id, func.count(Project.id)).group_by(Project.product_id)
            ).all()
            return {int(pid): int(cnt) for pid, cnt in rows}

    def count_projects(self, product_id: int) -> int:
        with self.session_scope() as session:
            cnt = session.scalar(
                select(func.count(Project.id)).where(Project.product_id == product_id)
            )
            return int(cnt or 0)

    def get_by_id(self, product_id: int) -> Optional[Product]:
        with self.session_scope() as session:
            return session.get(Product, product_id)

    def create(self, name: str, api_name: str, therapeutic_area: str, description: str, created_at: str) -> Product:
        with self.session_scope() as session:
            obj = Product(
                name=name,
                api_name=api_name,
                therapeutic_area=therapeutic_area,
                description=description,
                created_at=created_at,
            )
            session.add(obj)
            session.flush()
            session.refresh(obj)
            return obj

    def delete(self, product_id: int) -> bool:
        with self.session_scope() as session:
            obj = session.get(Product, product_id)
            if not obj:
                return False
            session.delete(obj)
            return True
