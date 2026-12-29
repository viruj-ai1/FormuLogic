"""Biocatalysis template preset and derived metric calculations."""

from __future__ import annotations

from typing import Any, Dict, Optional


def calculate_sty(product_mass_g: float, volume_l: float, time_h: float) -> float:
    """Calculate Space-Time Yield (STY) in g / (L * h)."""
    if product_mass_g < 0:
        raise ValueError("product_mass_g must be non-negative")
    if volume_l <= 0:
        raise ValueError("volume_l must be greater than zero")
    if time_h <= 0:
        raise ValueError("time_h must be greater than zero")
    return round(product_mass_g / (volume_l * time_h), 6)


def calculate_ttn(product_moles: float, enzyme_moles: float) -> float:
    """Calculate Total Turnover Number (TTN) in mol product / mol enzyme."""
    if product_moles < 0:
        raise ValueError("product_moles must be non-negative")
    if enzyme_moles <= 0:
        raise ValueError("enzyme_moles must be greater than zero")
    return round(product_moles / enzyme_moles, 6)


def calculate_pmi(total_input_mass_kg: float, product_mass_kg: float) -> float:
    """Calculate Process Mass Intensity (PMI) in kg total input / kg API."""
    if total_input_mass_kg < 0:
        raise ValueError("total_input_mass_kg must be non-negative")
    if product_mass_kg <= 0:
        raise ValueError("product_mass_kg must be greater than zero")
    return round(total_input_mass_kg / product_mass_kg, 6)


def calculate_e_factor(total_input_mass_kg: float, product_mass_kg: float) -> float:
    """Calculate E-factor in kg waste / kg API = (total_input - product) / product."""
    if product_mass_kg <= 0:
        raise ValueError("product_mass_kg must be greater than zero")
    if total_input_mass_kg < product_mass_kg:
        raise ValueError("total_input_mass_kg must be >= product_mass_kg")
    return round((total_input_mass_kg - product_mass_kg) / product_mass_kg, 6)


def compute_biocatalysis_metrics(
    *,
    product_mass_g: Optional[float] = None,
    volume_l: Optional[float] = None,
    time_h: Optional[float] = None,
    product_moles: Optional[float] = None,
    enzyme_moles: Optional[float] = None,
    total_input_mass_kg: Optional[float] = None,
    product_mass_kg: Optional[float] = None,
) -> Dict[str, Optional[float]]:
    """Compute available derived biocatalysis metrics from raw inputs."""
    result: Dict[str, Optional[float]] = {
        "sty": None,
        "ttn": None,
        "pmi": None,
        "e_factor": None,
    }
    if product_mass_g is not None and volume_l is not None and time_h is not None:
        result["sty"] = calculate_sty(product_mass_g, volume_l, time_h)
    if product_moles is not None and enzyme_moles is not None:
        result["ttn"] = calculate_ttn(product_moles, enzyme_moles)
    if total_input_mass_kg is not None and product_mass_kg is not None:
        result["pmi"] = calculate_pmi(total_input_mass_kg, product_mass_kg)
        result["e_factor"] = calculate_e_factor(total_input_mass_kg, product_mass_kg)
    return result


BIOCATALYSIS_TEMPLATE: Dict[str, Any] = {
    "id": "biocatalysis",
    "name": "Biocatalysis",
    "description": "Pre-configured enzymatic synthesis factors and KPI responses (Yield, ee, STY, TTN, E-factor/PMI, Purity).",
    "factors": [
        {
            "name": "Temperature",
            "code": "A",
            "factor_type": "Continuous",
            "unit": "°C",
            "low_level": 25.0,
            "center_level": 37.0,
            "high_level": 50.0,
            "justification": "Controls enzymatic reaction rate and thermal stability / denaturation.",
        },
        {
            "name": "pH",
            "code": "B",
            "factor_type": "Continuous",
            "unit": "pH",
            "low_level": 6.0,
            "center_level": 7.2,
            "high_level": 8.5,
            "justification": "Governs enzyme catalytic activity and substrate/product ionization.",
        },
        {
            "name": "Buffer Concentration",
            "code": "C",
            "factor_type": "Continuous",
            "unit": "mM",
            "low_level": 20.0,
            "center_level": 100.0,
            "high_level": 200.0,
            "justification": "Controls buffering capacity, ionic strength, and aqueous solubility.",
        },
        {
            "name": "Enzyme Loading",
            "code": "D",
            "factor_type": "Continuous",
            "unit": "wt%",
            "low_level": 0.5,
            "center_level": 2.0,
            "high_level": 5.0,
            "justification": "Impacts conversion rate, total turnover number (TTN), and catalyst cost.",
        },
        {
            "name": "Reaction Time",
            "code": "E",
            "factor_type": "Continuous",
            "unit": "h",
            "low_level": 1.0,
            "center_level": 4.0,
            "high_level": 12.0,
            "justification": "Determines conversion completeness and space-time yield (STY).",
        },
    ],
    "responses": [
        {
            "name": "Yield",
            "code": "Y1",
            "unit": "%",
            "goal": "Maximize",
            "measurement_type": "Continuous",
            "weight": 5,
        },
        {
            "name": "ee",
            "code": "Y2",
            "unit": "%",
            "goal": "Maximize",
            "measurement_type": "Continuous",
            "weight": 5,
        },
        {
            "name": "STY",
            "code": "Y3",
            "unit": "g/(L·h)",
            "goal": "Maximize",
            "measurement_type": "Continuous",
            "weight": 4,
        },
        {
            "name": "TTN",
            "code": "Y4",
            "unit": "mol product/mol enzyme",
            "goal": "Maximize",
            "measurement_type": "Continuous",
            "weight": 4,
        },
        {
            "name": "E-factor/PMI",
            "code": "Y5",
            "unit": "kg waste/kg API",
            "goal": "Minimize",
            "measurement_type": "Continuous",
            "weight": 3,
        },
        {
            "name": "Purity",
            "code": "Y6",
            "unit": "%",
            "goal": "Maximize",
            "measurement_type": "Continuous",
            "weight": 5,
        },
    ],
}
