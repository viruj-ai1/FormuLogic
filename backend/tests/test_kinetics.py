"""Unit tests for enzyme kinetics ODE fitting with known synthetic parameters."""

import numpy as np
from scipy.integrate import solve_ivp

from scientific_engine.kinetics import fit_all_kinetic_models, fit_michaelis_menten


def test_michaelis_menten_recovers_true_parameters():
    true_vmax = 12.0
    true_km = 20.0
    t = np.linspace(0.0, 10.0, 21)
    s0 = 80.0
    sol = solve_ivp(
        lambda _ti, y: [-(true_vmax * y[0]) / (true_km + y[0])],
        (0.0, 10.0),
        [s0],
        t_eval=t,
        rtol=1e-9,
        atol=1e-11,
    )
    fit = fit_michaelis_menten(t, sol.y[0])
    assert abs(fit["parameters"]["Vmax"] - true_vmax) < 0.2
    assert abs(fit["parameters"]["Km"] - true_km) < 0.5
    assert fit["rmse"] < 0.05
    assert "Vmax" in fit["ci_95"] and "Km" in fit["ci_95"]


def test_fit_all_kinetic_models_ranks_by_aic():
    t = np.linspace(0.0, 8.0, 17)
    sol = solve_ivp(
        lambda _ti, y: [-(10.0 * y[0]) / (15.0 + y[0])],
        (0.0, 8.0),
        [60.0],
        t_eval=t,
        rtol=1e-9,
        atol=1e-11,
    )
    res = fit_all_kinetic_models(t, sol.y[0])
    assert len(res["models"]) == 5
    aics = [m["aic"] for m in res["models"]]
    assert aics == sorted(aics)
    assert res["recommended_model"] == res["models"][0]["model"]
