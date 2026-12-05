"""Tests for scientific_engine.knowledge loader, query API, confidence, and safety constraints."""

from scientific_engine.knowledge import (
    KnowledgeBase,
    check_safety_constraints,
    get_candidate_factors,
    load_knowledge_base,
)


def test_load_knowledge_base_and_coverage():
    kb = load_knowledge_base()
    assert isinstance(kb, KnowledgeBase)
    assert kb.version == "1.0.0"
    cqa_types = {e.cqa_type for e in kb.entries}
    assert {
        "Assay / Purity",
        "Specific Impurities",
        "Particle Size / PSD",
        "Polymorphic Form",
        "Residual Solvents & Water Content",
        "Color / Appearance",
        "Bulk Density",
        "Yield",
    }.issubset(cqa_types)


def test_get_candidate_factors_and_confidence():
    factors = get_candidate_factors("Particle Size / PSD", operation_type="Crystallization")
    names = {f.factor_name for f in factors}
    assert {"Cooling rate", "Antisolvent addition rate", "Agitation speed", "Seed loading"}.issubset(names)
    for f in factors:
        assert f.confidence in ("high", "medium", "low")
        assert f.source in ("ICH Q11", "textbook", "expert rule - needs review")


def test_safety_constraints_flag_exceeding_limits():
    warnings = check_safety_constraints(
        "Reaction temperature",
        proposed_value=85.0,
        context={"solvent_bp": 78.0, "degradation_temp": 120.0},
    )
    assert len(warnings) == 1
    assert "solvent_bp" in warnings[0]
