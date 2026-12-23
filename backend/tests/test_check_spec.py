"""Unit tests for check_spec in backend/reports/qbd_report.py."""

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from reports.qbd_report import check_spec


def test_nlt_lower_bound():
    assert check_spec(99.0, "NLT 98.0%") is True
    assert check_spec(98.0, "NLT 98.0") is True  # boundary
    assert check_spec(97.99, "NLT 98.0%") is False


def test_nmt_upper_bound():
    assert check_spec(0.05, "NMT 0.10%") is True
    assert check_spec(0.10, "NMT 0.10") is True  # boundary
    assert check_spec(0.1741, "NMT 0.10") is False


def test_range():
    assert check_spec(100.0, "98.0-102.0") is True
    assert check_spec(98.0, "98.0 - 102.0%") is True  # lower boundary
    assert check_spec(102.0, "98.0-102.0") is True  # upper boundary
    assert check_spec(97.69, "98.0-102.0") is False
    assert check_spec(102.01, "98.0-102.0") is False


def test_target():
    assert check_spec(7.0, "Target: 7.0") is True
    assert check_spec(7.1, "Target: 7.0") is False


def test_missing_spec():
    assert check_spec(97.69, None) == "No spec"
    assert check_spec(97.69, "") == "No spec"
    assert check_spec(97.69, "N/A") == "No spec"
    assert check_spec(97.69, "Maximize") == "No spec"
    assert check_spec(None, "98.0-102.0") == "No spec"
