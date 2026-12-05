"""Loader, query API, and safety constraint checker for the process-knowledge base."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional

from scientific_engine.knowledge.models import FactorRule, KnowledgeBase

_KB_PATH = Path(__file__).parent / "kb_v1.json"


@lru_cache(maxsize=1)
def load_knowledge_base() -> KnowledgeBase:
    """Load and validate the versioned process-knowledge base."""
    data = json.loads(_KB_PATH.read_text(encoding="utf-8"))
    return KnowledgeBase(**data)


def get_candidate_factors(
    cqa: str,
    operation_type: Optional[str] = None,
) -> List[FactorRule]:
    """Query candidate influencing factors for a CQA type and optional unit operation."""
    kb = load_knowledge_base()
    cqa_lower = cqa.strip().lower()
    op_lower = operation_type.strip().lower() if operation_type else None

    matches: List[FactorRule] = []
    for entry in kb.entries:
        if cqa_lower in entry.cqa_type.lower() or entry.cqa_type.lower() in cqa_lower:
            for rule in entry.factors:
                if op_lower is None or op_lower in rule.unit_operation.lower():
                    matches.append(rule)
    return matches


def check_safety_constraints(
    factor_name: str,
    proposed_value: float,
    context: Dict[str, float],
) -> List[str]:
    """Check if proposed_value exceeds known safety/feasibility limits (e.g. solvent_bp, degradation_temp)."""
    kb = load_knowledge_base()
    fn_lower = factor_name.strip().lower()
    warnings: List[str] = []
    seen = set()

    for entry in kb.entries:
        for rule in entry.factors:
            if rule.factor_name.lower() != fn_lower:
                continue
            for sc in rule.safety_constraints:
                if sc.limit_param in context and sc.constraint_type == "upper_bound":
                    limit_val = context[sc.limit_param]
                    if proposed_value >= limit_val:
                        msg = f"{rule.factor_name} ({proposed_value} {rule.units}) >= {sc.limit_param} ({limit_val}): {sc.description}"
                        if msg not in seen:
                            seen.add(msg)
                            warnings.append(msg)
    return warnings
