"""Generators for MODR Design Space, Control Strategy, and Confirmation Run Plan."""

from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy.stats import qmc

from scientific_engine.optimization.optimizer import coded_to_actual
from scientific_engine.prediction.predictor import _eval_model_row


def compute_modr_design_space(
    factors: List[Dict[str, Any]],
    responses: List[Dict[str, Any]],
    models_by_resp: Dict[str, Dict[str, float]],
    optimum_coded: Dict[str, float],
    rmse_by_resp: Dict[str, float],
    out_dir: Optional[Path] = None,
    n_samples: int = 20000,
    n_mc: int = 5000,
    seed: int = 42,
) -> Dict[str, Any]:
    """Sample factor space via LHS (20,000 pts), find MODR ranges, overlay plot, and MC PoS."""
    k = len(factors)
    factor_codes = [f["code"] for f in factors]
    sampler = qmc.LatinHypercube(d=k, seed=seed)
    lhs_coded = 2.0 * sampler.random(n=n_samples) - 1.0

    feasible_mask = np.ones(n_samples, dtype=bool)
    for resp in responses:
        code = resp["code"]
        if code not in models_by_resp:
            continue
        lo = resp.get("lower_spec")
        hi = resp.get("upper_spec")
        preds = np.array([
            _eval_model_row(row.tolist(), factor_codes, models_by_resp[code])
            for row in lhs_coded
        ])
        if lo is not None:
            feasible_mask &= preds >= float(lo)
        if hi is not None:
            feasible_mask &= preds <= float(hi)

    feasible_pts = lhs_coded[feasible_mask]
    par_ranges = []
    for idx, f in enumerate(factors):
        if len(feasible_pts) > 0:
            c_min = float(np.min(feasible_pts[:, idx]))
            c_max = float(np.max(feasible_pts[:, idx]))
            par_ranges.append({
                "code": f["code"],
                "name": f.get("name", f["code"]),
                "min_actual": round(coded_to_actual(c_min, f), 3),
                "max_actual": round(coded_to_actual(c_max, f), 3),
            })
        else:
            par_ranges.append({
                "code": f["code"],
                "name": f.get("name", f["code"]),
                "min_actual": None,
                "max_actual": None,
            })

    overlay_path = None
    if out_dir is not None and k >= 2:
        out_dir.mkdir(parents=True, exist_ok=True)
        fig, ax = plt.subplots(figsize=(5.5, 4.2), dpi=150)
        if len(feasible_pts) > 0:
            ax.scatter(feasible_pts[:, 0], feasible_pts[:, 1], s=2, alpha=0.35, color="#16a34a", label="Feasible (MODR)")
        ax.scatter(
            [optimum_coded.get(factor_codes[0], 0.0)],
            [optimum_coded.get(factor_codes[1], 0.0)],
            marker="*", s=140, color="#dc2626", edgecolor="black", zorder=5, label="Optimum"
        )
        ax.set_xlim(-1.05, 1.05)
        ax.set_ylim(-1.05, 1.05)
        ax.set_xlabel(f"{factor_codes[0]} (coded)")
        ax.set_ylabel(f"{factor_codes[1]} (coded)")
        ax.set_title("Design Space (MODR) Overlay")
        ax.legend(loc="upper right", fontsize=8)
        fig.tight_layout()
        p = out_dir / "modr_overlay.png"
        fig.savefig(p, dpi=150)
        plt.close(fig)
        overlay_path = str(p)

    # Monte Carlo probability of meeting all specs at optimum using residual standard error
    rng = np.random.default_rng(seed)
    opt_vec = [float(optimum_coded.get(fc, 0.0)) for fc in factor_codes]
    mc_pass = np.ones(n_mc, dtype=bool)
    for resp in responses:
        code = resp["code"]
        if code not in models_by_resp:
            continue
        mu = _eval_model_row(opt_vec, factor_codes, models_by_resp[code])
        sigma = float(rmse_by_resp.get(code, 0.0) or 0.0)
        draws = rng.normal(loc=mu, scale=max(1e-9, sigma), size=n_mc) if sigma > 0 else np.full(n_mc, mu)
        lo = resp.get("lower_spec")
        hi = resp.get("upper_spec")
        if lo is not None:
            mc_pass &= draws >= float(lo)
        if hi is not None:
            mc_pass &= draws <= float(hi)

    return {
        "n_samples": n_samples,
        "feasible_count": int(len(feasible_pts)),
        "feasible_fraction": round(len(feasible_pts) / max(1, n_samples), 4),
        "par_ranges": par_ranges,
        "overlay_plot_path": overlay_path,
        "optimum_pos_monte_carlo": round(float(np.mean(mc_pass)), 4),
    }


def build_control_strategy(
    factors: List[Dict[str, Any]],
    responses: List[Dict[str, Any]],
    anova_by_resp: Dict[str, Dict[str, Any]],
    par_ranges: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Classify factors as CPP vs Non-Critical and list fixed parameters not studied."""
    par_map = {p["code"]: p for p in par_ranges}
    rows = []
    for f in factors:
        fc = f["code"]
        is_cpp = False
        linked_cqas = []
        for resp in responses:
            rc = resp["code"]
            diag = anova_by_resp.get(rc, {})
            rmse = float(diag.get("rmse") or 1.0)
            for coef in diag.get("coefficients", []):
                if coef.get("term") == fc:
                    est = abs(float(coef.get("coef") or coef.get("estimate") or 0.0))
                    pval = float(coef.get("p_value") or 1.0)
                    if pval < 0.05 and (est / max(1e-9, rmse)) >= 1.0:
                        is_cpp = True
                        linked_cqas.append(resp.get("name", rc))

        par = par_map.get(fc, {})
        ctrl_range = (
            f"{par['min_actual']} to {par['max_actual']} {f.get('unit', '')}".strip()
            if par.get("min_actual") is not None
            else f"{f.get('low_level')} to {f.get('high_level')} {f.get('unit', '')}".strip()
        )
        rows.append({
            "factor_code": fc,
            "factor_name": f.get("name", fc),
            "classification": "CPP" if is_cpp else "Non-Critical",
            "recommended_control_range": ctrl_range,
            "monitoring_method": "In-line / IPC sensor & batch record" if is_cpp else "Standard operating procedure",
            "linked_cqa": ", ".join(linked_cqas) if linked_cqas else "None",
        })

    return {
        "parameters": rows,
        "fixed_parameters_not_studied": [
            {"parameter": "Catalyst loading", "value": ""},
            {"parameter": "Reaction time", "value": ""},
            {"parameter": "Solvent volumes", "value": ""},
        ],
    }


def build_confirmation_run_plan(
    factors: List[Dict[str, Any]],
    optimum_coded: Dict[str, float],
    par_ranges: List[Dict[str, Any]],
    prediction_intervals: Dict[str, Tuple[Optional[float], Optional[float]]],
) -> Dict[str, Any]:
    """Propose 3 optimum runs + 2 design-space edge runs with blank measurement/pass-fail fields."""
    opt_actual = {
        f["code"]: round(coded_to_actual(float(optimum_coded.get(f["code"], 0.0)), f), 3)
        for f in factors
    }
    par_map = {p["code"]: p for p in par_ranges}
    edge_low = {
        f["code"]: par_map[f["code"]]["min_actual"] if par_map.get(f["code"], {}).get("min_actual") is not None else f.get("low_level")
        for f in factors
    }
    edge_high = {
        f["code"]: par_map[f["code"]]["max_actual"] if par_map.get(f["code"], {}).get("max_actual") is not None else f.get("high_level")
        for f in factors
    }

    runs = []
    for i in range(1, 4):
        runs.append({
            "run_number": i,
            "run_type": "Optimum",
            "settings": dict(opt_actual),
            "measured_values": {},
            "pass_fail": None,
        })
    runs.append({
        "run_number": 4,
        "run_type": "Design-Space Edge (Low)",
        "settings": edge_low,
        "measured_values": {},
        "pass_fail": None,
    })
    runs.append({
        "run_number": 5,
        "run_type": "Design-Space Edge (High)",
        "settings": edge_high,
        "measured_values": {},
        "pass_fail": None,
    })

    return {
        "acceptance_criterion": "Each measured result must fall inside its 95% prediction interval.",
        "prediction_intervals": prediction_intervals,
        "runs": runs,
    }
