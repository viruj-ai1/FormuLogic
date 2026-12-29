"""Unit tests for Scale-Up Verification calculations."""

import pytest

from scientific_engine.scaleup import compare_scales, compute_scale_metrics, verify_cqa_batches


def test_compute_scale_metrics_and_validation():
    m = compute_scale_metrics(
        working_volume_l=1.0,
        impeller_diameter_m=0.05,
        agitation_rpm=600.0,
    )
    assert m["p_per_v_w_m3"] > 0
    assert m["tip_speed_m_s"] > 0
    assert m["reynolds"] > 0
    assert m["mixing_time_s"] > 0
    assert m["kla_s_inv"] > 0

    with pytest.raises(ValueError):
        compute_scale_metrics(working_volume_l=0.0, impeller_diameter_m=0.05, agitation_rpm=600.0)


def test_compare_scales_flags_large_differences():
    lab = {"working_volume_l": 1.0, "impeller_diameter_m": 0.05, "agitation_rpm": 600.0}
    pilot = {"working_volume_l": 100.0, "impeller_diameter_m": 0.25, "agitation_rpm": 300.0}
    res = compare_scales(lab, pilot, threshold_pct=20.0)
    assert not res["all_within_threshold"]
    assert len(res["flagged_metrics"]) > 0


def test_verify_cqa_batches():
    rows = verify_cqa_batches(
        [
            {"name": "Yield %", "lab_value": 91.0, "pilot_value": 89.5, "pi_low": 88.0, "pi_high": 94.0},
            {"name": "Purity %", "lab_value": 99.1, "pilot_value": 96.0, "pi_low": 98.0, "pi_high": 99.9},
        ]
    )
    assert rows[0]["overall_pass"] is True
    assert rows[1]["lab_pass"] is True
    assert rows[1]["pilot_pass"] is False
    assert rows[1]["overall_pass"] is False
