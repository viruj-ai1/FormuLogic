"""QbD Reasoning Service: grounds LLM recommendations in scientific_engine.knowledge."""

import hashlib
import json
import os
from typing import Any, Dict, List, Literal, Optional

import httpx
from pydantic import BaseModel, ValidationError

from scientific_engine.knowledge import get_candidate_factors, load_knowledge_base


class FactorRecommendation(BaseModel):
    factor: str
    operation: str
    linked_cqa: str
    suggested_screening_range: str
    why: str
    expected_effect_direction: str
    interaction_suspects: List[str] = []
    risk_safety_flags: List[str] = []
    confidence: Literal["high", "medium", "low"]
    source: str
    status: Literal["suggested"] = "suggested"


class ReasoningOutput(BaseModel):
    recommendations: List[FactorRecommendation]
    fallback_used: bool = False
    model_name: str
    kb_version: str = "1.0.0"
    input_hash: str


_CACHE: Dict[str, ReasoningOutput] = {}
DEFAULT_MODEL = "claude-3-5-sonnet-20241022"


def clear_reasoning_cache() -> None:
    _CACHE.clear()


def _compute_hash(payload: Dict[str, Any]) -> str:
    raw = json.dumps(payload, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _rules_only_recommendations(
    cqas: List[Dict[str, Any]],
    unit_operations: List[str],
) -> List[FactorRecommendation]:
    recs: List[FactorRecommendation] = []
    seen = set()
    for cqa in cqas:
        cqa_name = cqa.get("attribute_name", "")
        for op in unit_operations or [None]:
            for rule in get_candidate_factors(cqa_name, op):
                key = (rule.factor_name, rule.unit_operation, cqa_name)
                if key in seen:
                    continue
                seen.add(key)
                recs.append(
                    FactorRecommendation(
                        factor=rule.factor_name,
                        operation=rule.unit_operation,
                        linked_cqa=cqa_name,
                        suggested_screening_range=f"{rule.typical_range} {rule.units}".strip(),
                        why=rule.mechanism,
                        expected_effect_direction="Depends on operating window; see mechanism",
                        interaction_suspects=[],
                        risk_safety_flags=[sc.description for sc in rule.safety_constraints],
                        confidence=rule.confidence,
                        source=f"KB:{cqa_name}:{rule.factor_name} ({rule.source})",
                        status="suggested",
                    )
                )
    return recs


def _call_anthropic(prompt: str, api_key: str, model_name: str) -> str:
    resp = httpx.post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        },
        json={
            "model": model_name,
            "max_tokens": 1500,
            "messages": [{"role": "user", "content": prompt}],
        },
        timeout=30.0,
    )
    resp.raise_for_status()
    data = resp.json()
    return data["content"][0]["text"]


def _record_audit(prompt: str, model_name: str, response_text: str, input_hash: str) -> None:
    try:
        from app.services.audit_service import record_audit_log

        record_audit_log(
            actor="reasoning_service",
            action="generate_qbd_recommendations",
            entity_type="reasoning_cache",
            entity_id=input_hash[:16],
            new_value={"model": model_name, "prompt": prompt[:500], "response": response_text[:500]},
        )
    except Exception:
        pass


def generate_factor_recommendations(
    qtpp_items: List[Dict[str, Any]],
    cqas: List[Dict[str, Any]],
    unit_operations: List[str],
    notes: Optional[str] = None,
    model_name: str = DEFAULT_MODEL,
) -> ReasoningOutput:
    """Query KB, call Anthropic API with strict JSON schema + retry, or fall back to rules-only."""
    payload = {
        "qtpp_items": qtpp_items,
        "cqas": cqas,
        "unit_operations": unit_operations,
        "notes": notes or "",
    }
    input_hash = _compute_hash(payload)
    if input_hash in _CACHE:
        return _CACHE[input_hash]

    rules_recs = _rules_only_recommendations(cqas, unit_operations)
    api_key = os.environ.get("ANTHROPIC_API_KEY")

    if not api_key:
        out = ReasoningOutput(
            recommendations=rules_recs,
            fallback_used=True,
            model_name="rules-only",
            input_hash=input_hash,
        )
        _CACHE[input_hash] = out
        return out

    kb_context = [r.model_dump() for r in rules_recs]
    prompt = (
        "You are a pharmaceutical QbD expert. Return ONLY a JSON object with a 'recommendations' list "
        "matching FactorRecommendation schema. Cite rule IDs from kb_context for KB claims, and label "
        "anything else 'model-generated - verify'.\n"
        f"Context: {json.dumps({'qtpp': qtpp_items, 'cqas': cqas, 'operations': unit_operations, 'notes': notes, 'kb_context': kb_context})}"
    )

    last_raw = ""
    for _attempt in range(2):
        try:
            last_raw = _call_anthropic(prompt, api_key, model_name)
            parsed = json.loads(last_raw)
            recs = [FactorRecommendation(**item, status="suggested") for item in parsed["recommendations"]]
            out = ReasoningOutput(
                recommendations=recs,
                fallback_used=False,
                model_name=model_name,
                input_hash=input_hash,
            )
            _record_audit(prompt, model_name, last_raw, input_hash)
            _CACHE[input_hash] = out
            return out
        except Exception:
            continue

    _record_audit(prompt, "rules-only-fallback", last_raw, input_hash)
    out = ReasoningOutput(
        recommendations=rules_recs,
        fallback_used=True,
        model_name="rules-only-fallback",
        input_hash=input_hash,
    )
    _CACHE[input_hash] = out
    return out
