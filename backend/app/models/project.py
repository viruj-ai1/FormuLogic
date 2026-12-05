"""Project ORM model."""

from sqlalchemy import ForeignKey, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    development_stage: Mapped[str] = mapped_column(Text, nullable=False, default="Process development", server_default="Process development")
    objective: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    dosage_form: Mapped[str] = mapped_column(Text, default="", server_default="")
    scale: Mapped[str] = mapped_column(Text, nullable=False, default="Laboratory", server_default="Laboratory")
    owner: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    version: Mapped[str] = mapped_column(Text, nullable=False, default="1.0", server_default="1.0")
    process_flow_approved: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    created_at: Mapped[str] = mapped_column(Text, nullable=False)
