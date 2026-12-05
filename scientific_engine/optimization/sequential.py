"""Sequential experimentation via Gaussian Process Expected Improvement."""

from typing import Any, Dict, List, Optional
import numpy as np
from scipy.stats import norm


def _rbf_kernel(X1: np.ndarray, X2: np.ndarray, length_scale: float = 1.0) -> np.ndarray:
    sqdist = np.sum(X1 ** 2, axis=1, keepdims=True) + np.sum(X2 ** 2, axis=1) - 2.0 * (X1 @ X2.T)
    return np.exp(-0.5 * np.maximum(0.0, sqdist) / (length_scale ** 2))


def recommend_next_runs(
    coded_X: List[List[float]],
    y: List[float],
    factor_codes: List[str],
    n_next: int = 3,
    goal: str = "Maximize",
    seed: int = 42,
    coded_bounds: Optional[List[tuple[float, float]]] = None,
    n_candidates: int = 200,
) -> List[Dict[str, Any]]:
    """Recommend next runs using GP Expected Improvement within safety-capped coded bounds."""
    X_train = np.array(coded_X, dtype=float)
    y_arr = np.array(y, dtype=float)
    k = X_train.shape[1]
    bounds = coded_bounds or [(-1.0, 1.0)] * k

    y_mean = float(np.mean(y_arr))
    y_std = float(np.std(y_arr)) or 1.0
    y_norm = (y_arr - y_mean) / y_std

    K = _rbf_kernel(X_train, X_train) + 1e-4 * np.eye(len(X_train))
    K_inv = np.linalg.pinv(K)

    rng = np.random.default_rng(seed)
    cands = np.column_stack([rng.uniform(lo, hi, size=n_candidates) for lo, hi in bounds])

    K_s = _rbf_kernel(cands, X_train)
    mu_norm = K_s @ K_inv @ y_norm
    var_norm = np.maximum(1e-9, 1.0 - np.sum((K_s @ K_inv) * K_s, axis=1))
    sigma = np.sqrt(var_norm) * y_std
    mu = mu_norm * y_std + y_mean

    y_best = float(np.max(y_arr)) if goal == "Maximize" else float(np.min(y_arr))
    imp = (mu - y_best) if goal == "Maximize" else (y_best - mu)
    z = imp / np.maximum(1e-9, sigma)
    ei = imp * norm.cdf(z) + sigma * norm.pdf(z)

    top_idx = np.argsort(ei)[::-1][:n_next]
    recs = []
    for idx in top_idx:
        recs.append(
            {
                "coded_settings": {factor_codes[j]: round(float(cands[idx, j]), 3) for j in range(k)},
                "predicted_mean": round(float(mu[idx]), 4),
                "uncertainty": round(float(sigma[idx]), 4),
                "expected_improvement": round(float(ei[idx]), 4),
                "status": "pending_approval",
            }
        )
    return recs
