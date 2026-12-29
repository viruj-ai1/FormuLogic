"""Unit tests for biocatalysis derived metric calculations."""

import pytest

from scientific_engine.biocatalysis import (
    BIOCATALYSIS_TEMPLATE,
    calculate_e_factor,
    calculate_pmi,
    calculate_sty,
    calculate_ttn,
    compute_biocatalysis_metrics,
)


def test_calculate_sty():
    assert calculate_sty(100.0, 2.0, 5.0) == 10.0
    assert calculate_sty(0.0, 1.0, 4.0) == 0.0
    with pytest.raises(ValueError):
        calculate_sty(-1.0, 1.0, 1.0)
    with pytest.raises(ValueError):
        calculate_sty(10.0, 0.0, 1.0)
    with pytest.raises(ValueError):
        calculate_sty(10.0, 1.0, 0.0)


def test_calculate_ttn():
    assert calculate_ttn(5.0, 0.001) == 5000.0
    assert calculate_ttn(0.0, 1.0) == 0.0
    with pytest.raises(ValueError):
        calculate_ttn(-1.0, 1.0)
    with pytest.raises(ValueError):
        calculate_ttn(1.0, 0.0)


def test_calculate_pmi_and_e_factor():
    assert calculate_pmi(50.0, 2.0) == 25.0
    assert calculate_e_factor(50.0, 2.0) == 24.0
    assert calculate_e_factor(2.0, 2.0) == 0.0
    with pytest.raises(ValueError):
        calculate_pmi(10.0, 0.0)
    with pytest.raises(ValueError):
        calculate_e_factor(1.0, 2.0)


def test_compute_biocatalysis_metrics_partial():
    res = compute_biocatalysis_metrics(
        product_mass_g=20.0,
        volume_l=0.5,
        time_h=4.0,
    )
    assert res["sty"] == 10.0
    assert res["ttn"] is None
    assert res["pmi"] is None
    assert res["e_factor"] is None


def test_biocatalysis_template_structure():
    assert BIOCATALYSIS_TEMPLATE["id"] == "biocatalysis"
    assert len(BIOCATALYSIS_TEMPLATE["factors"]) == 5
    assert len(BIOCATALYSIS_TEMPLATE["responses"]) == 6
