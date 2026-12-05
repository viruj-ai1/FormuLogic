"""Tests for reasoning_service with mocked Anthropic API, retry, caching, and rules-only fallback."""

import json
import pytest

from app.services import reasoning_service


@pytest.fixture(autouse=True)
def clear_cache():
    reasoning_service.clear_reasoning_cache()


def test_reasoning_service_mocked_api_and_cache(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    calls = {"count": 0}

    def fake_call(prompt: str, api_key: str, model_name: str) -> str:
        calls["count"] += 1
        return json.dumps(
            {
                "recommendations": [
                    {
                        "factor": "Reaction temperature",
                        "operation": "Chemical Reaction",
                        "linked_cqa": "Assay / Purity",
                        "suggested_screening_range": "40 - 80 °C",
                        "why": "Controls reaction rate vs impurity formation.",
                        "expected_effect_direction": "Increases conversion",
                        "interaction_suspects": ["Reaction time"],
                        "risk_safety_flags": ["Stay below solvent boiling point"],
                        "confidence": "high",
                        "source": "KB:Assay / Purity:Reaction temperature (ICH Q11)",
                    }
                ]
            }
        )

    monkeypatch.setattr(reasoning_service, "_call_anthropic", fake_call)
    res1 = reasoning_service.generate_factor_recommendations(
        qtpp_items=[{"quality_attribute": "Assay"}],
        cqas=[{"attribute_name": "Assay / Purity"}],
        unit_operations=["Chemical Reaction"],
    )
    assert res1.fallback_used is False
    assert res1.recommendations[0].status == "suggested"
    assert calls["count"] == 1

    # Second call with identical inputs hits cache
    res2 = reasoning_service.generate_factor_recommendations(
        qtpp_items=[{"quality_attribute": "Assay"}],
        cqas=[{"attribute_name": "Assay / Purity"}],
        unit_operations=["Chemical Reaction"],
    )
    assert res2.input_hash == res1.input_hash
    assert calls["count"] == 1


def test_reasoning_service_retry_on_schema_failure(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    attempts = {"n": 0}

    def flaky_call(prompt: str, api_key: str, model_name: str) -> str:
        attempts["n"] += 1
        if attempts["n"] == 1:
            return "not valid json"
        return json.dumps(
            {
                "recommendations": [
                    {
                        "factor": "Cooling rate",
                        "operation": "Crystallization",
                        "linked_cqa": "Particle Size / PSD",
                        "suggested_screening_range": "0.1 - 1.0 °C/min",
                        "why": "Controls nucleation vs growth.",
                        "expected_effect_direction": "Faster cooling reduces D50",
                        "confidence": "high",
                        "source": "model-generated - verify",
                    }
                ]
            }
        )

    monkeypatch.setattr(reasoning_service, "_call_anthropic", flaky_call)
    res = reasoning_service.generate_factor_recommendations(
        qtpp_items=[],
        cqas=[{"attribute_name": "Particle Size / PSD"}],
        unit_operations=["Crystallization"],
    )
    assert attempts["n"] == 2
    assert res.fallback_used is False
    assert res.recommendations[0].source == "model-generated - verify"


def test_reasoning_service_fallback_on_api_error(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")

    def failing_call(prompt: str, api_key: str, model_name: str) -> str:
        raise RuntimeError("API down")

    monkeypatch.setattr(reasoning_service, "_call_anthropic", failing_call)
    res = reasoning_service.generate_factor_recommendations(
        qtpp_items=[],
        cqas=[{"attribute_name": "Assay / Purity"}],
        unit_operations=["Chemical Reaction"],
    )
    assert res.fallback_used is True
    assert len(res.recommendations) >= 1
    assert all(r.status == "suggested" for r in res.recommendations)
