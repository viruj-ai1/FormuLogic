import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scientific_engine.optimization.optimizer import _desirability, _parse_spec_bounds


def test_maximize_desirability_with_two_limits():
    mode, lo, hi, tgt = _parse_spec_bounds(
        {"code": "Y1", "goal": "Maximize", "lower_spec": 75.0, "upper_spec": 95.0, "target_value": None}
    )
    assert mode == "Maximize"
    assert _desirability(75.0, mode, lo, hi, tgt) == 0.0
    assert 0.0 < _desirability(85.0, mode, lo, hi, tgt) < 1.0
    assert _desirability(95.0, mode, lo, hi, tgt) == 1.0
    assert _desirability(99.0, mode, lo, hi, tgt) == 1.0


def test_minimize_desirability_with_two_limits():
    mode, lo, hi, tgt = _parse_spec_bounds(
        {"code": "Y2", "goal": "Minimize", "lower_spec": 0.0, "upper_spec": 0.1, "target_value": None}
    )
    assert mode == "Minimize"
    assert _desirability(0.0, mode, lo, hi, tgt) == 1.0
    assert 0.0 < _desirability(0.05, mode, lo, hi, tgt) < 1.0
    assert _desirability(0.1, mode, lo, hi, tgt) == 0.0


def test_target_desirability_with_midpoint_fallback():
    mode, lo, hi, tgt = _parse_spec_bounds(
        {"code": "Y3", "goal": "Target", "lower_spec": 75.0, "upper_spec": 95.0, "target_value": None}
    )
    assert mode == "Target"
    assert tgt == 85.0
    assert _desirability(75.0, mode, lo, hi, tgt) == 0.0
    assert _desirability(85.0, mode, lo, hi, tgt) == 1.0
    assert _desirability(95.0, mode, lo, hi, tgt) == 0.0


def test_one_sided_limits():
    assert _desirability(80.0, "Maximize", 80.0, None, None) == 0.0
    assert _desirability(84.0, "Maximize", 80.0, None, None) > 0.0
    assert _desirability(0.1, "Minimize", None, 0.1, None) == 0.0
    assert _desirability(0.0, "Minimize", None, 0.1, None) == 1.0
