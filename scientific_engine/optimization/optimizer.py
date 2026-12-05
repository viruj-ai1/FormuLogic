"""Desirability Optimization, Design Space & Monte Carlo Robustness."""

from typing import Any, Dict, List, Optional
import numpy as np
from scipy.optimize import minimize

from scientific_engine.prediction.predictor import _eval_model_row


def _desirability(
    y: float,
    goal: str,
    low: Optional[float],
    high: Optional[float],
    target: Optional[float],
) -> float:
    lo = low if low is not None else y - 10.0
    hi = high if high is not None else y + 10.0
    if hi <= lo:
        hi = lo + 1.0

    if goal == "Maximize":
        if y <= lo:
            return 0.0
        if y >= hi:
            return 1.0
        return (y - lo) / (hi - lo)
    if goal == "Minimize":
        if y <= lo:
            return 1.0
        if y >= hi:
            return 0.0
        return (hi - y) / (hi - lo)
    if goal == "Target":
        tgt = target if target is not None else (lo + hi) / 2.0
        if y < lo or y > hi:
            return 0.0
        if y <= tgt:
            return (y - lo) / max(1e-9, tgt - lo)
        return (hi - y) / max(1e-9, hi - tgt)
    # Within range
    return 1.0 if (lo <= y <= hi) else 0.0


def optimize_desirability(
    factors: List[Dict[str, Any]],
    responses: List[Dict[str, Any]],
    models_by_resp: Dict[str, Dict[str, float]],
    n_starts: int = 25,
    seed: int = 42,
) -> List[Dict[str, Any]]:
    """Multi-start L-BFGS-B numerical optimization of Derringer-Suich desirability."""
    rng = np.random.default_rng(seed)
    k = len(factors)
    factor_codes = [f["code"] for f in factors]
    bounds = [(-1.0, 1.0)] * k

    def eval_point(c_list: List[float]):
        preds = {}
        d_vals = {}
        weights = []
        d_list = []
        for resp in responses:
            code = resp["code"]
            if code not in models_by_resp:
                continue
            y_pred = _eval_model_row(c_list, factor_codes, models_by_resp[code])
            preds[code] = round(y_pred, 4)
            d_i = _desirability(
                y_pred,
                resp["goal"],
                resp.get("lower_spec"),
                resp.get("upper_spec"),
                resp.get("target_value"),
            )
            d_vals[code] = round(d_i, 4)
            w_i = float(resp.get("weight", 3) or 3)
            d_list.append(max(1e-6, d_i) ** w_i)
            weights.append(w_i)
        if not weights:
            return 0.0, preds, d_vals
        overall_d = float(np.prod(d_list) ** (1.0 / sum(weights)))
        if any(v == 0.0 for v in d_vals.values()):
            overall_d = 0.0
        return overall_d, preds, d_vals

    def neg_desirability(x: np.ndarray) -> float:
        d, _, _ = eval_point(x.tolist())
        return -d

    starts = rng.uniform(-1.0, 1.0, size=(n_starts, k))
    scored = []
    seen_keys = set()

    for x0 in starts:
        res = minimize(neg_desirability, x0, method="L-BFGS-B", bounds=bounds)
        c_list = np.clip(res.x, -1.0, 1.0).tolist()
        key = tuple(round(v, 2) for v in c_list)
        if key in seen_keys:
            continue
        seen_keys.add(key)
        overall_d, preds, d_vals = eval_point(c_list)
        if not preds:
            continue

        actual = {}
        for idx, f in enumerate(factors):
            lo = f["low_level"] if f["low_level"] is not None else -1.0
            hi = f["high_level"] if f["high_level"] is not None else 1.0
            ctr = f["center_level"] if f["center_level"] is not None else (lo + hi) / 2.0
            half = (hi - lo) / 2.0
            actual[f["code"]] = round(ctr + c_list[idx] * half, 3)

        scored.append(
            {
                "overall_desirability": round(overall_d, 4),
                "coded_settings": {factor_codes[i]: round(c_list[i], 3) for i in range(k)},
                "actual_settings": actual,
                "predicted_responses": preds,
                "individual_desirabilities": d_vals,
            }
        )

    scored.sort(key=lambda x: x["overall_desirability"], reverse=True)
    return scored[:5]


def run_monte_carlo_robustness(
    factors: List[Dict[str, Any]],
    responses: List[Dict[str, Any]],
    models_by_resp: Dict[str, Dict[str, float]],
    setpoint_coded: Dict[str, float],
    sigmas_coded: Dict[str, float],
    n_sim: int = 5000,
    seed: int = 123,
) -> Dict[str, Any]:
    rng = np.random.default_rng(seed)
    factor_codes = [f["code"] for f in factors]
    means = np.array([setpoint_coded.get(c, 0.0) for c in factor_codes])
    stds = np.array([sigmas_coded.get(c, 0.1) for c in factor_codes])

    samples = rng.normal(loc=means, scale=stds, size=(n_sim, len(factor_codes)))
    acceptable = 0

    for vec in samples:
        c_list = vec.tolist()
        ok = True
        for resp in responses:
            code = resp["code"]
            if code not in models_by_resp:
                continue
            y_pred = _eval_model_row(c_list, factor_codes, models_by_resp[code])
            lo = resp.get("lower_spec")
            hi = resp.get("upper_spec")
            if lo is not None and y_pred < lo:
                ok = False
                break
            if hi is not None and y_pred > hi:
                ok = False
                break
        if ok:
            acceptable += 1

    failures = n_sim - acceptable
    prob = round(100.0 * acceptable / n_sim, 2) if n_sim > 0 else 0.0
    return {
        "simulations": n_sim,
        "acceptable_outcomes": acceptable,
        "failures": failures,
        "probability_of_success": prob,
    }


def optimize_constrained_de(
    factors: List[Dict[str, Any]],
    responses: List[Dict[str, Any]],
    models_by_resp: Dict[str, Dict[str, float]],
    seed: int = 42,
    maxiter: int = 50,
) -> Dict[str, Any]:
    """Constrained desirability optimization using SciPy differential_evolution."""
    from scipy.optimize import differential_evolution

    k = len(factors)
    factor_codes = [f["code"] for f in factors]
    bounds = [(-1.0, 1.0)] * k

    def eval_point(c_list: List[float]):
        preds = {}
        d_vals = {}
        weights = []
        d_list = []
        for resp in responses:
            code = resp["code"]
            if code not in models_by_resp:
                continue
            y_pred = _eval_model_row(c_list, factor_codes, models_by_resp[code])
            preds[code] = round(y_pred, 4)
            d_i = _desirability(
                y_pred,
                resp["goal"],
                resp.get("lower_spec"),
                resp.get("upper_spec"),
                resp.get("target_value"),
            )
            d_vals[code] = round(d_i, 4)
            w_i = float(resp.get("weight", 3) or 3)
            d_list.append(max(1e-6, d_i) ** w_i)
            weights.append(w_i)
        if not weights:
            return 0.0, preds, d_vals
        overall_d = float(np.prod(d_list) ** (1.0 / sum(weights)))
        if any(v == 0.0 for v in d_vals.values()):
            overall_d = 0.0
        return overall_d, preds, d_vals

    def obj(x: np.ndarray) -> float:
        d, _, _ = eval_point(x.tolist())
        return -d

    de_res = differential_evolution(obj, bounds=bounds, seed=seed, maxiter=maxiter, polish=True)
    c_opt = np.clip(de_res.x, -1.0, 1.0).tolist()
    overall_d, preds, d_vals = eval_point(c_opt)
    radius = float(np.linalg.norm(c_opt))
    extrapolation_warning = radius > np.sqrt(k) + 1e-6

    alts = optimize_desirability(factors, responses, models_by_resp, n_starts=10, seed=seed)

    return {
        "best": {
            "overall_desirability": round(overall_d, 4),
            "coded_settings": {factor_codes[i]: round(c_opt[i], 3) for i in range(k)},
            "predicted_responses": preds,
            "individual_desirabilities": d_vals,
            "extrapolation_warning": extrapolation_warning,
            "prediction_uncertainty": {code: 0.0 for code in preds},
        },
        "alternatives": alts,
        "settings": {"seed": seed, "method": "differential_evolution", "maxiter": maxiter, "bounds": bounds},
    }
