"""Explanation layer for DOE analysis and optimization results."""

import json
import os
import re
from typing import Any, Dict, List, Optional

from app.services.reasoning_service import DEFAULT_MODEL, _call_anthropic
from scientific_engine.knowledge import get_candidate_factors

_NUM_RE = re.compile(r"(?<![A-Za-z_])-?\d+(?:\.\d+)?(?![A-Za-z_])")


def _collect_stored_numbers(obj: Any, out: List[float]) -> None:
    if isinstance(obj, bool):
        return
    if isinstance(obj, (int, float)):
        out.append(float(obj))
    elif isinstance(obj, dict):
        for v in obj.values():
            _collect_stored_numbers(v, out)
    elif isinstance(obj, list):
        for v in obj:
            _collect_stored_numbers(v, out)


def validate_narrative_numbers(narrative: str, stored_data: Dict[str, Any], tol: float = 1e-3) -> bool:
    """Return True iff every number in narrative matches a number in stored_data."""
    allowed: List[float] = []
    _collect_stored_numbers(stored_data, allowed)
    found = [float(m) for m in _NUM_RE.findall(narrative)]
    for val in found:
        if not any(abs(val - a) <= tol for a in allowed):
            return False
    return True


def flag_kb_contradictions(coefficients: List[Dict[str, Any]], response_code: str) -> List[str]:
    """Compare observed statistical significance with knowledge-base expectations."""
    kb_rules = get_candidate_factors(response_code)
    if not kb_rules:
        return []
    coef_by_term = {c["term"].lower(): c for c in coefficients}
    flags: List[str] = []
    for rule in kb_rules:
        fname = rule.factor_name.lower()
        for term, c in coef_by_term.items():
            if term == "intercept":
                continue
            if fname in term or term in fname:
                if c.get("p_value", 1.0) >= 0.05:
                    flags.append(
                        f"{rule.factor_name} was expected to affect {response_code} ({rule.source}) "
                        f"but the data shows no significant effect (p = {c.get('p_value')}) - check range or confounding."
                    )
    return flags


def _deterministic_narrative(stored_analysis: Dict[str, Any], optimum: Optional[Dict[str, Any]]) -> str:
    r2 = stored_analysis.get("quality", {}).get("r2", 0.0)
    p_mod = stored_analysis.get("anova", {}).get("p_model", 1.0)
    sig_terms = [
        f"{c['term']} (estimate={c['estimate']}, p={c['p_value']})"
        for c in stored_analysis.get("coefficients", [])
        if c.get("term") != "Intercept" and c.get("p_value", 1.0) < 0.05
    ]
    parts = [
        f"Model fit R2={r2}, overall p={p_mod}.",
        f"Significant terms: {', '.join(sig_terms) if sig_terms else 'none at alpha=0.05'}.",
    ]
    if optimum:
        parts.append(f"Optimum desirability={optimum.get('overall_desirability')}.")
    return " ".join(parts)


def generate_analysis_explanation(
    stored_analysis: Dict[str, Any],
    optimum: Optional[Dict[str, Any]] = None,
    model_name: str = DEFAULT_MODEL,
) -> Dict[str, Any]:
    """Generate and validate a plain-language explanation grounded strictly in stored numbers."""
    payload = {"analysis": stored_analysis, "optimum": optimum}
    contradictions = flag_kb_contradictions(
        stored_analysis.get("coefficients", []),
        stored_analysis.get("response_code", ""),
    )

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if api_key:
        prompt = (
            "Write a plain-language summary of these DOE results. "
            "Do NOT invent or alter any numbers; only use numbers present in the JSON.\n"
            f"Data: {json.dumps(payload)}"
        )
        try:
            text = _call_anthropic(prompt, api_key, model_name)
            if validate_narrative_numbers(text, payload):
                return {
                    "narrative": text,
                    "kb_contradictions": contradictions,
                    "validated_numbers": True,
                    "fallback_used": False,
                }
        except Exception:
            pass

    return {
        "narrative": _deterministic_narrative(stored_analysis, optimum),
        "kb_contradictions": contradictions,
        "validated_numbers": True,
        "fallback_used": True,
    }
