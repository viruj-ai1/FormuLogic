"""Thin shim re-exporting DOE recommendation functions from scientific_engine."""

from scientific_engine.doe.recommender import (
    estimate_model_coefficients,
    recommend_designs,
)

__all__ = ["estimate_model_coefficients", "recommend_designs"]
