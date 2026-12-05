"""Pydantic models for the curated QbD process-knowledge base."""

from typing import List, Literal, Optional
from pydantic import BaseModel


class SafetyConstraint(BaseModel):
    constraint_type: str
    limit_param: str
    description: str


class FactorRule(BaseModel):
    factor_name: str
    unit_operation: str
    mechanism: str
    typical_range: str
    units: str
    risk_level: Literal["High", "Medium", "Low"]
    source: Literal["ICH Q11", "textbook", "expert rule - needs review"]
    confidence: Literal["high", "medium", "low"]
    safety_constraints: List[SafetyConstraint] = []


class CqaKnowledgeEntry(BaseModel):
    cqa_type: str
    factors: List[FactorRule]


class KnowledgeBase(BaseModel):
    version: str
    entries: List[CqaKnowledgeEntry]
