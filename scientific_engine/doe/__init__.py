"""DOE design recommendation and generation subpackage."""

from scientific_engine.doe.generator import (
    _build_model_matrix,
    _d_optimal_coordinate_exchange,
    generate_ccd,
    generate_coded_matrix,
    generate_design,
    generate_fractional_factorial,
    randomize_rows,
)
from scientific_engine.doe.recommender import (
    estimate_model_coefficients,
    recommend_designs,
)

__all__ = [
    "estimate_model_coefficients",
    "recommend_designs",
    "generate_coded_matrix",
    "generate_design",
    "_d_optimal_coordinate_exchange",
    "_build_model_matrix",
]
