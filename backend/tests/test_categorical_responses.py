"""Unit tests for binary and ordinal logistic response modeling."""

import numpy as np

from scientific_engine.categorical_responses import (
    SUGGESTED_NUMERIC_PROXIES,
    fit_binary_logistic,
    fit_ordinal_logistic,
    predict_binary_probability,
    probability_of_pass_desirability,
)


def test_binary_logistic_and_prediction():
    X = np.array([[-2.0], [-1.0], [-0.5], [0.5], [1.0], [2.0]])
    y = [0, 0, 0, 1, 1, 1]
    model = fit_binary_logistic(X, y)
    assert model["model_type"] == "binary_logistic"
    assert model["coefficients"][0] > 0
    assert model["odds_ratios"][0] > 1.0
    assert predict_binary_probability(model, [2.0]) > 0.8
    assert predict_binary_probability(model, [-2.0]) < 0.2


def test_ordinal_logistic_probabilities_sum_to_one():
    X = np.array([[-2.0], [-1.5], [-0.5], [0.0], [0.5], [1.5], [2.0]])
    y = [1, 1, 2, 2, 2, 3, 3]
    model = fit_ordinal_logistic(X, y)
    assert model["model_type"] == "ordinal_logistic"
    assert model["classes"] == [1, 2, 3]
    assert len(model["cutpoints"]) == 2
    assert model["cutpoints"][0] < model["cutpoints"][1]
    for row in model["predicted_probabilities"]:
        assert abs(sum(row) - 1.0) < 1e-4


def test_probability_of_pass_desirability_and_proxies():
    assert probability_of_pass_desirability(0.5, 0.8) == 0.0
    assert probability_of_pass_desirability(0.9, 0.8) == 0.5
    assert probability_of_pass_desirability(1.0, 0.8) == 1.0
    assert len(SUGGESTED_NUMERIC_PROXIES) >= 4
