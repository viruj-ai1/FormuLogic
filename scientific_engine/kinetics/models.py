"""ODE-based enzyme kinetic models fitted with scipy.integrate and scipy.optimize."""

from __future__ import annotations

from typing import Any, Callable, Dict, List, Sequence, Tuple
import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import least_squares


def _aic_bic(sse: float, n: int, k: int) -> Tuple[float, float]:
    eps = 1e-12
    sigma2 = max(eps, sse / max(1, n))
    aic = n * np.log(sigma2) + 2 * k
    bic = n * np.log(sigma2) + k * np.log(max(2, n))
    return round(float(aic), 4), round(float(bic), 4)


def _param_stderrs(res: Any, n: int, k: int) -> List[float]:
    if n <= k or res.jac is None:
        return [0.0] * k
    sse = float(np.sum(res.fun ** 2))
    s2 = sse / max(1, n - k)
    try:
        cov = np.linalg.pinv(res.jac.T @ res.jac) * s2
        return [round(float(np.sqrt(max(0.0, cov[i, i]))), 6) for i in range(k)]
    except Exception:
        return [0.0] * k


def _fit_ode_model(
    name: str,
    t: Sequence[float],
    s_obs: Sequence[float],
    param_names: List[str],
    p0: List[float],
    bounds: Tuple[List[float], List[float]],
    rhs_fn: Callable[[float, Sequence[float], np.ndarray], List[float]],
) -> Dict[str, Any]:
    t_arr = np.asarray(t, dtype=float)
    s_arr = np.asarray(s_obs, dtype=float)
    s0 = float(s_arr[0])
    t_span = (float(t_arr[0]), float(t_arr[-1]))

    def simulate(params: np.ndarray) -> np.ndarray:
        sol = solve_ivp(
            lambda ti, y: rhs_fn(ti, y, params),
            t_span,
            [s0],
            t_eval=t_arr,
            method="RK45",
            rtol=1e-6,
            atol=1e-8,
        )
        if not sol.success or sol.y.shape[1] != len(t_arr):
            return np.full_like(t_arr, 1e6)
        return sol.y[0]

    def residuals(params: np.ndarray) -> np.ndarray:
        return simulate(params) - s_arr

    res = least_squares(residuals, np.asarray(p0, dtype=float), bounds=bounds, max_nfev=400)
    pred = simulate(res.x)
    resid = (s_arr - pred).tolist()
    sse = float(np.sum((s_arr - pred) ** 2))
    n = len(t_arr)
    k = len(param_names)
    rmse = float(np.sqrt(sse / max(1, n)))
    aic, bic = _aic_bic(sse, n, k)
    stderrs = _param_stderrs(res, n, k)

    params_out = {param_names[i]: round(float(res.x[i]), 6) for i in range(k)}
    ci_95 = {
        param_names[i]: [
            round(float(res.x[i] - 1.96 * stderrs[i]), 6),
            round(float(res.x[i] + 1.96 * stderrs[i]), 6),
        ]
        for i in range(k)
    }

    return {
        "model": name,
        "parameters": params_out,
        "ci_95": ci_95,
        "sse": round(sse, 6),
        "rmse": round(rmse, 6),
        "aic": aic,
        "bic": bic,
        "predicted": [round(float(v), 6) for v in pred],
        "residuals": [round(float(v), 6) for v in resid],
    }


def fit_michaelis_menten(t: Sequence[float], substrate: Sequence[float]) -> Dict[str, Any]:
    s0 = max(1e-3, float(substrate[0]))
    t_end = max(1e-3, float(t[-1] - t[0]))
    return _fit_ode_model(
        "michaelis_menten",
        t,
        substrate,
        ["Vmax", "Km"],
        [s0 / t_end * 2.0, s0 * 0.5],
        ([1e-6, 1e-6], [1e6, 1e6]),
        lambda _ti, y, p: [-(p[0] * max(0.0, y[0])) / (p[1] + max(0.0, y[0]))],
    )


def fit_mm_substrate_inhibition(t: Sequence[float], substrate: Sequence[float]) -> Dict[str, Any]:
    s0 = max(1e-3, float(substrate[0]))
    t_end = max(1e-3, float(t[-1] - t[0]))
    return _fit_ode_model(
        "substrate_inhibition",
        t,
        substrate,
        ["Vmax", "Km", "Ki"],
        [s0 / t_end * 2.0, s0 * 0.5, s0 * 2.0],
        ([1e-6, 1e-6, 1e-6], [1e6, 1e6, 1e6]),
        lambda _ti, y, p: [
            -(p[0] * max(0.0, y[0])) / (p[1] + max(0.0, y[0]) + (max(0.0, y[0]) ** 2) / p[2])
        ],
    )


def fit_mm_product_inhibition(t: Sequence[float], substrate: Sequence[float]) -> Dict[str, Any]:
    s0 = max(1e-3, float(substrate[0]))
    t_end = max(1e-3, float(t[-1] - t[0]))
    return _fit_ode_model(
        "product_inhibition",
        t,
        substrate,
        ["Vmax", "Km", "Kp"],
        [s0 / t_end * 2.0, s0 * 0.5, s0 * 1.0],
        ([1e-6, 1e-6, 1e-6], [1e6, 1e6, 1e6]),
        lambda _ti, y, p: [
            -(p[0] * max(0.0, y[0]))
            / (p[1] * (1.0 + max(0.0, s0 - y[0]) / p[2]) + max(0.0, y[0]))
        ],
    )


def fit_mm_deactivation(t: Sequence[float], substrate: Sequence[float]) -> Dict[str, Any]:
    s0 = max(1e-3, float(substrate[0]))
    t_end = max(1e-3, float(t[-1] - t[0]))
    return _fit_ode_model(
        "enzyme_deactivation",
        t,
        substrate,
        ["Vmax", "Km", "kd"],
        [s0 / t_end * 2.0, s0 * 0.5, 0.05],
        ([1e-6, 1e-6, 0.0], [1e6, 1e6, 1e3]),
        lambda ti, y, p: [
            -(p[0] * np.exp(-p[2] * ti) * max(0.0, y[0])) / (p[1] + max(0.0, y[0]))
        ],
    )


def fit_reversible_mm(t: Sequence[float], substrate: Sequence[float]) -> Dict[str, Any]:
    s0 = max(1e-3, float(substrate[0]))
    t_end = max(1e-3, float(t[-1] - t[0]))
    return _fit_ode_model(
        "reversible_mm",
        t,
        substrate,
        ["Vmax_f", "Km_s", "Keq"],
        [s0 / t_end * 2.0, s0 * 0.5, 5.0],
        ([1e-6, 1e-6, 1e-3], [1e6, 1e6, 1e6]),
        lambda _ti, y, p: [
            -(p[0] * (max(0.0, y[0]) - max(0.0, s0 - y[0]) / p[2]))
            / (p[1] + max(0.0, y[0]))
        ],
    )


def fit_all_kinetic_models(t: Sequence[float], substrate: Sequence[float]) -> Dict[str, Any]:
    """Fit all 5 enzyme kinetic models and recommend the best by AIC."""
    fits = [
        fit_michaelis_menten(t, substrate),
        fit_mm_substrate_inhibition(t, substrate),
        fit_mm_product_inhibition(t, substrate),
        fit_mm_deactivation(t, substrate),
        fit_reversible_mm(t, substrate),
    ]
    fits.sort(key=lambda m: m["aic"])
    return {
        "recommended_model": fits[0]["model"],
        "models": fits,
    }
