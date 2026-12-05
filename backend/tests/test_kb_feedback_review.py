"""Tests for suggestion feedback logging, KB review ranking, and kb_version tracking."""

import pytest
from fastapi.testclient import TestClient

import database
import main
from app.services import reasoning_service


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_kb_review.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(main, "DB_PATH", db_file)
    database.init_db(db_file)
    reasoning_service.clear_reasoning_cache()


def test_reasoning_stores_kb_version():
    res = reasoning_service.generate_factor_recommendations(
        qtpp_items=[],
        cqas=[{"attribute_name": "Assay / Purity"}],
        unit_operations=["Chemical Reaction"],
    )
    assert res.kb_version == "1.0.0"


def test_suggestion_feedback_and_kb_review_ranking():
    client = TestClient(main.app)
    client.post(
        "/api/qbd/suggestions/feedback",
        json={"decision": "rejected", "source": "KB:RuleA", "factor": "Temp", "comment": "Too high", "kb_version": "1.0.0"},
    )
    client.post(
        "/api/qbd/suggestions/feedback",
        json={"decision": "rejected", "source": "KB:RuleA", "factor": "Temp", "comment": "Degrades", "kb_version": "1.0.0"},
    )
    client.post(
        "/api/qbd/suggestions/feedback",
        json={"decision": "edited", "source": "KB:RuleB", "factor": "Time", "comment": "Narrowed", "kb_version": "1.0.0"},
    )

    r_rev = client.get("/api/qbd/kb-review")
    assert r_rev.status_code == 200
    rules = r_rev.json()["rules"]
    assert rules[0]["rule_id"] == "KB:RuleA"
    assert rules[0]["rejected"] == 2
    assert rules[1]["rule_id"] == "KB:RuleB"
    assert rules[1]["edited"] == 1
