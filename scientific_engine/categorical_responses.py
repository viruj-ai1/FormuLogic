"""Non-continuous response modeling (Binary, Ordinal) and numeric proxy suggestions."""

from __future__ import annotations

from typing import Any, Dict, List, Sequence
import numpy as np
from scipy.optimize import minimize
from scipy.special import expit


SUGGESTED_NUMERIC_PROXIES: List[Dict[str, str]] = [
    {"qualitative": "Color / Appearance", "proxy": "Color (APHA)", "unit": "APHA"},
    {"qualitative": "Clarity / Turbidity", "proxy": "Turbidity (NTU)", "unit": "NTU"},
    {"qualitative": "Phase Separation", "proxy": "Settling Time", "unit": "min"},
    {"qualitative": "Residual Water / Dryness", "proxy": "Residual Water (KF)", "unit": "% w/w"},
    {"qualitative": "Solubility Class", "proxy": "Mother Liquor Loss", "unit": "%"},
]


def fit_binary_logistic(
    X: np.ndarray,
    y_binary: Sequence[int],
) -> Dict[str, Any]:
    """Fit binary logistic regression via MLE and return coefficients, odds ratios, and probabilities."""
    X_arr = np.asarray(X, dtype=float)
    if X_arr.ndim == 1:
        X_arr = X_arr.reshape(-1, 1)
    y_arr = np.asarray(y_binary, dtype=float)
    if not np.all(np.isin(y_arr, [0.0, 1.0])):
        raise ValueError("y_binary must contain only 0 and 1 values")

    n, p = X_arr.shape
    X_design = np.column_stack([np.ones(n), X_arr])

    def neg_log_lik(beta: np.ndarray) -> float:
        logits = np.clip(X_design @ beta, -30.0, 30.0)
        probs = expit(logits)
        eps = 1e-12
        # Tiny L2 regularization prevents divergence on perfectly separable small DoE sets
        reg = 1e-4 * float(np.sum(beta[1:] ** 2))
        return -float(np.sum(y_arr * np.log(probs + eps) + (1.0 - y_arr) * np.log(1.0 - probs + eps))) + reg

    res = minimize(neg_log_lik, np.zeros(p + 1), method="BFGS")
    beta = res.x
    probs = expit(np.clip(X_design @ beta, -30.0, 30.0))
    odds_ratios = np.exp(np.clip(beta, -20.0, 20.0))

    return {
        "model_type": "binary_logistic",
        "intercept": round(float(beta[0]), 6),
        "coefficients": [round(float(b), 6) for b in beta[1:]],
        "odds_ratios": [round(float(o), 6) for o in odds_ratios[1:]],
        "predicted_probabilities": [round(float(pr), 6) for pr in probs],
    }


def predict_binary_probability(
    model: Dict[str, Any],
    x: Sequence[float],
) -> float:
    """Predict probability of pass (y=1) for a new factor point."""
    beta0 = float(model["intercept"])
    coefs = model["coefficients"]
    logit = beta0 + sum(float(c) * float(v) for c, v in zip(coefs, x))
    return round(float(expit(np.clip(logit, -30.0, 30.0))), 6)


def fit_ordinal_logistic(
    X: np.ndarray,
    y_ordinal: Sequence[int],
) -> Dict[str, Any]:
    """Fit cumulative-logit ordinal regression (proportional odds) over ordered classes."""
    X_arr = np.asarray(X, dtype=float)
    if X_arr.ndim == 1:
        X_arr = X_arr.reshape(-1, 1)
    y_arr = np.asarray(y_ordinal, dtype=int)
    classes = sorted(set(int(v) for v in y_arr))
    if len(classes) < 2:
        raise ValueError("y_ordinal must contain at least 2 distinct ordered classes")

    # Map each class to 0..K-1
    class_to_idx = {c: i for i, c in enumerate(classes)}
    y_idx = np.array([class_to_idx[int(v)] for v in y_arr], dtype=int)
    K = len(classes)
    p = X_arr.shape[1]

    def unpack(params: np.ndarray):
        beta = params[:p]
        raw_cuts = params[p:]
        cuts = np.empty(K - 1)
        cuts[0] = raw_cuts[0]
        for j in range(1, K - 1):
            cuts[j] = cuts[j - 1] + np.exp(np.clip(raw_cuts[j], -10.0, 10.0))
        return beta, cuts

    def neg_log_lik(params: np.ndarray) -> float:
        beta, cuts = unpack(params)
        eta = X_arr @ beta
        eps = 1e-12
        ll = 0.0
        for i in range(len(y_idx)):
            c = y_idx[i]
            p_upper = 1.0 if c == K - 1 else float(expit(np.clip(cuts[c] - eta[i], -30.0, 30.0)))
            p_lower = 0.0 if c == 0 else float(expit(np.clip(cuts[c - 1] - eta[i], -30.0, 30.0)))
            ll += np.log(max(eps, p_upper - p_lower))
        reg = 1e-4 * float(np.sum(beta ** 2))
        return -ll + reg

    init = np.zeros(p + (K - 1))
    res = minimize(neg_log_lik, init, method="BFGS")
    beta, cuts = unpack(res.x)
    eta = X_arr @ beta

    probs_matrix: List[List[float]] = []
    for i in range(len(y_idx)):
        row_p: List[float] = []
        for c in range(K):
            p_upper = 1.0 if c == K - 1 else float(expit(np.clip(cuts[c] - eta[i], -30.0, 30.0)))
            p_lower = 0.0 if c == 0 else float(expit(np.clip(cuts[c - 1] - eta[i], -30.0, 30.0)))
            row_p.append(round(max(0.0, p_upper - p_lower), 6))
        probs_matrix.append(row_p)

    return {
        "model_type": "ordinal_logistic",
        "classes": classes,
        "coefficients": [round(float(b), 6) for b in beta],
        "odds_ratios": [round(float(np.exp(np.clip(b, -20.0, 20.0))), 6) for b in beta],
        "cutpoints": [round(float(c), 6) for c in cuts],
        "predicted_probabilities": probs_matrix,
    }


def probability_of_pass_desirability(prob_pass: float, min_prob_threshold: float = 0.8) -> float:
    """Convert probability-of-pass to a [0, 1] desirability score."""
    p = max(0.0, min(1.0, float(prob_pass)))
    thr = max(0.0, min(0.9999, float(min_prob_threshold)))
    if p < thr:
        return 0.0
    return round((p - thr) / (1.0 - thr), 6)
