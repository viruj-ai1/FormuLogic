"""Desirability Optimization, Design Space & Monte Carlo Robustness."""

from typing import Any, Dict, List, Optional, Tuple
import re
import numpy as np
from scipy.optimize import minimize
from scipy.stats import qmc

from scientific_engine.prediction.predictor import _eval_model_row

_NUM_RE = re.compile(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?")
_RANGE_RE = re.compile(
    r"([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*(?:-|–|—|\bto\b)\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)",
    re.IGNORECASE,
)


def coded_to_actual(coded: float, factor: Dict[str, Any]) -> float:
    """Convert a coded factor value (-1..+1) to actual units."""
    lo = factor["low_level"] if factor.get("low_level") is not None else -1.0
    hi = factor["high_level"] if factor.get("high_level") is not None else 1.0
    ctr = factor["center_level"] if factor.get("center_level") is not None else (lo + hi) / 2.0
    half = (hi - lo) / 2.0
    return ctr + coded * half


def actual_to_coded(actual: float, factor: Dict[str, Any]) -> float:
    """Convert an actual factor value to coded units (-1..+1)."""
    lo = factor["low_level"] if factor.get("low_level") is not None else -1.0
    hi = factor["high_level"] if factor.get("high_level") is not None else 1.0
    ctr = factor["center_level"] if factor.get("center_level") is not None else (lo + hi) / 2.0
    half = (hi - lo) / 2.0
    if half == 0:
        return 0.0
    return (actual - ctr) / half


def _parse_spec_bounds(resp: Dict[str, Any]) -> Tuple[str, Optional[float], Optional[float], Optional[float]]:
    """Derive (mode, low, high, target) from CQA acceptance_criteria or numeric spec limits."""
    spec_text = resp.get("acceptance_criteria") or resp.get("spec")
    lo = resp.get("lower_spec")
    hi = resp.get("upper_spec")
    tgt = resp.get("target_value")

    if isinstance(spec_text, str) and spec_text.strip():
        s = spec_text.strip()
        if re.search(r"\bNLT\b|>=|≥", s, re.IGNORECASE):
            m = _NUM_RE.search(s)
            if m:
                return "NLT", float(m.group(0)), hi, tgt
        elif re.search(r"\bNMT\b|<=|≤", s, re.IGNORECASE):
            m = _NUM_RE.search(s)
            if m:
                return "NMT", lo, float(m.group(0)), tgt
        else:
            rm = _RANGE_RE.search(s)
            if rm:
                r_lo, r_hi = float(rm.group(1)), float(rm.group(2))
                if r_lo > r_hi:
                    r_lo, r_hi = r_hi, r_lo
                return "Range", r_lo, r_hi, (r_lo + r_hi) / 2.0
            if re.search(r"\btarget\b", s, re.IGNORECASE):
                m = _NUM_RE.search(s)
                if m:
                    t_val = float(m.group(0))
                    return "Target", lo, hi, t_val

    explicit_goal = (resp.get("goal") or "").strip().capitalize()
    if explicit_goal in ("Maximize", "Minimize", "Target"):
        f_lo = float(lo) if lo is not None else None
        f_hi = float(hi) if hi is not None else None
        f_tgt = float(tgt) if tgt is not None else None
        if explicit_goal == "Target" and f_tgt is None and f_lo is not None and f_hi is not None:
            f_tgt = (f_lo + f_hi) / 2.0
        return explicit_goal, f_lo, f_hi, f_tgt

    if lo is not None and hi is not None:
        return "Range", float(lo), float(hi), float(tgt) if tgt is not None else (float(lo) + float(hi)) / 2.0
    if lo is not None:
        return "NLT", float(lo), None, tgt
    if hi is not None:
        return "NMT", None, float(hi), tgt

    return "None", None, None, None


def _desirability(
    y: float,
    goal: str,
    low: Optional[float],
    high: Optional[float],
    target: Optional[float],
) -> float:
    """Derringer-Suich individual desirability from spec bounds."""
    mode = (goal or "").strip()
    if mode in ("NLT", "Maximize") and low is not None:
        lo = float(low)
        hi = float(high) if high is not None and high > lo else lo + max(1.0, abs(lo) * 0.1)
        if y <= lo:
            return 0.0
        if y >= hi:
            return 1.0
        return (y - lo) / (hi - lo)

    if mode in ("NMT", "Minimize") and high is not None:
        hi = float(high)
        lo = float(low) if low is not None and low < hi else (0.0 if hi > 0 else hi - max(1.0, abs(hi) * 0.1))
        if y <= lo:
            return 1.0
        if y >= hi:
            return 0.0
        return (hi - y) / (hi - lo)

    if low is not None and high is not None:
        lo, hi = float(low), float(high)
        if hi <= lo:
            return 1.0 if abs(y - lo) <= 1e-9 else 0.0
        tgt = float(target) if target is not None else (lo + hi) / 2.0
        if y < lo or y > hi:
            return 0.0
        if y <= tgt:
            return (y - lo) / max(1e-9, tgt - lo)
        return (hi - y) / max(1e-9, hi - tgt)

    if target is not None:
        tgt = float(target)
        span = max(1.0, abs(tgt) * 0.1)
        lo, hi = tgt - span, tgt + span
        if y < lo or y > hi:
            return 0.0
        if y <= tgt:
            return (y - lo) / max(1e-9, tgt - lo)
        return (hi - y) / max(1e-9, hi - tgt)

    return 1.0


def optimize_desirability(
    factors: List[Dict[str, Any]],
    responses: List[Dict[str, Any]],
    models_by_resp: Dict[str, Dict[str, float]],
    n_starts: int = 50,
    seed: int = 42,
    constraints: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """Multi-start L-BFGS-B numerical optimization of Derringer-Suich desirability."""
    from scientific_engine.constraints import is_point_feasible

    k = len(factors)
    factor_codes = [f["code"] for f in factors]
    bounds = [(-1.0, 1.0)] * k
    n_lhs = max(50, n_starts)

    spec_cache = {resp["code"]: _parse_spec_bounds(resp) for resp in responses}

    def eval_point(c_list: List[float]):
        preds: Dict[str, float] = {}
        d_vals: Dict[str, float] = {}
        weights: List[float] = []
        d_list: List[float] = []
        violated: List[str] = []

        for resp in responses:
            code = resp["code"]
            if code not in models_by_resp:
                continue
            y_pred = _eval_model_row(c_list, factor_codes, models_by_resp[code])
            preds[code] = round(y_pred, 4)

            mode, lo, hi, tgt = spec_cache[code]
            d_i = _desirability(y_pred, mode, lo, hi, tgt)
            d_vals[code] = round(d_i, 4)

            if (lo is not None and y_pred < lo) or (hi is not None and y_pred > hi):
                violated.append(code)

            w_i = float(resp.get("importance") or resp.get("weight") or 1.0)
            d_list.append(max(1e-6, d_i) ** w_i)
            weights.append(w_i)

        if not weights:
            return 0.0, 0.0, preds, d_vals, violated
        smooth_d = float(np.prod(d_list) ** (1.0 / sum(weights)))
        overall_d = 0.0 if any(v == 0.0 for v in d_vals.values()) else smooth_d
        return overall_d, smooth_d, preds, d_vals, violated

    def neg_objective(x: np.ndarray) -> float:
        x_list = x.tolist()
        if constraints and not is_point_feasible(x_list, factors, constraints):
            return 1e6
        overall_d, smooth_d, _, _, _ = eval_point(x_list)
        return -(overall_d if overall_d > 0.0 else smooth_d * 0.5)

    sampler = qmc.LatinHypercube(d=k, seed=seed)
    lhs_unit = sampler.random(n=n_lhs)
    lhs_coded = 2.0 * lhs_unit - 1.0
    center = np.zeros((1, k))
    starts = np.vstack([center, lhs_coded])

    # Precompute fallback model ranges for responses without explicit spec limits
    # so desirability is never flat (constant 1.0) across the design space.
    spec_cache = {resp["code"]: _parse_spec_bounds(resp) for resp in responses}
    for resp in responses:
        code = resp["code"]
        if code not in models_by_resp:
            continue
        mode, lo, hi, tgt = spec_cache[code]
        if mode == "None" and lo is None and hi is None and tgt is None:
            sample_vals = [
                _eval_model_row(pt.tolist(), factor_codes, models_by_resp[code])
                for pt in starts
            ]
            y_min, y_max = float(min(sample_vals)), float(max(sample_vals))
            if y_max - y_min > 1e-9:
                pad = 0.5 * (y_max - y_min)
                lo_pad, hi_pad = y_min - pad, y_max + pad
                goal_raw = str(resp.get("goal") or "").strip().lower()
                if "min" in goal_raw or "lower" in goal_raw:
                    spec_cache[code] = ("Minimize", lo_pad, hi_pad, None)
                elif "target" in goal_raw:
                    mid = 0.5 * (y_min + y_max)
                    spec_cache[code] = ("Range", lo_pad, hi_pad, mid)
                else:
                    spec_cache[code] = ("Maximize", lo_pad, hi_pad, None)

    scored: List[Dict[str, Any]] = []
    seen_keys = set()

    # Detect categorical / discrete factors with explicit levels
    cat_indices: List[int] = []
    cat_level_lists: List[List[Tuple[Any, float]]] = []
    for idx, f in enumerate(factors):
        ftype = str(f.get("factor_type") or "Continuous").strip().lower()
        levels = f.get("levels_json") or f.get("levels") or []
        if ftype in {"categorical", "discrete"} and isinstance(levels, list) and len(levels) > 0:
            m = len(levels)
            mapped = [
                (lvl, 0.0 if m == 1 else round(-1.0 + 2.0 * i / (m - 1), 6))
                for i, lvl in enumerate(levels)
            ]
            cat_indices.append(idx)
            cat_level_lists.append(mapped)

    if cat_indices:
        import itertools

        max_cat_combos = 50
        all_combos = list(itertools.product(*cat_level_lists))
        cat_warning: Optional[str] = None
        if len(all_combos) > max_cat_combos:
            cat_warning = (
                f"Categorical combinations capped at {max_cat_combos} "
                f"(out of {len(all_combos)} total)."
            )
            all_combos = all_combos[:max_cat_combos]

        cont_indices = [i for i in range(k) if i not in cat_indices]
        cont_bounds = [(-1.0, 1.0)] * len(cont_indices)
        cat_ranking: List[Dict[str, Any]] = []

        for combo in all_combos:
            fixed_map = {cat_indices[j]: combo[j][1] for j in range(len(cat_indices))}
            label_map = {factor_codes[cat_indices[j]]: combo[j][0] for j in range(len(cat_indices))}

            def build_full(x_cont: np.ndarray) -> List[float]:
                vec = [0.0] * k
                for c_idx, c_val in fixed_map.items():
                    vec[c_idx] = c_val
                for pos, idx_c in enumerate(cont_indices):
                    vec[idx_c] = float(x_cont[pos])
                return vec

            best_for_combo: Optional[Dict[str, Any]] = None
            if cont_indices:
                def neg_obj_cont(x_cont: np.ndarray) -> float:
                    c_vec = build_full(x_cont)
                    if constraints and not is_point_feasible(c_vec, factors, constraints):
                        return 1e6
                    overall_d, smooth_d, _, _, _ = eval_point(c_vec)
                    return -(overall_d if overall_d > 0.0 else smooth_d * 0.5)

                for x0 in starts[: max(10, min(len(starts), 25))]:
                    x0_cont = np.array([x0[idx_c] for idx_c in cont_indices])
                    res = minimize(neg_obj_cont, x0_cont, method="L-BFGS-B", bounds=cont_bounds)
                    c_list = np.clip(build_full(res.x), -1.0, 1.0).tolist()
                    if constraints and not is_point_feasible(c_list, factors, constraints):
                        continue
                    overall_d, _, preds, d_vals, violated = eval_point(c_list)
                    if not preds:
                        continue
                    actual: Dict[str, Any] = {
                        f["code"]: (
                            label_map[f["code"]]
                            if f["code"] in label_map
                            else round(coded_to_actual(c_list[idx], f), 3)
                        )
                        for idx, f in enumerate(factors)
                    }
                    all_specs_met = len(violated) == 0
                    cand = {
                        "overall_desirability": round(overall_d, 4),
                        "coded_settings": {factor_codes[i]: round(c_list[i], 3) for i in range(k)},
                        "actual_settings": actual,
                        "categorical_combination": label_map,
                        "predicted_responses": preds,
                        "individual_desirabilities": d_vals,
                        "all_specs_met": all_specs_met,
                        "violated_responses": violated,
                        "infeasible_within_design_space": not all_specs_met,
                        "seed": seed,
                    }
                    if best_for_combo is None or (
                        cand["all_specs_met"],
                        cand["overall_desirability"],
                    ) > (
                        best_for_combo["all_specs_met"],
                        best_for_combo["overall_desirability"],
                    ):
                        best_for_combo = cand
            else:
                c_list = build_full(np.array([]))
                if not constraints or is_point_feasible(c_list, factors, constraints):
                    overall_d, _, preds, d_vals, violated = eval_point(c_list)
                    if preds:
                        actual = dict(label_map)
                        all_specs_met = len(violated) == 0
                        best_for_combo = {
                            "overall_desirability": round(overall_d, 4),
                            "coded_settings": {factor_codes[i]: round(c_list[i], 3) for i in range(k)},
                            "actual_settings": actual,
                            "categorical_combination": label_map,
                            "predicted_responses": preds,
                            "individual_desirabilities": d_vals,
                            "all_specs_met": all_specs_met,
                            "violated_responses": violated,
                            "infeasible_within_design_space": not all_specs_met,
                            "seed": seed,
                        }

            if best_for_combo is not None:
                cat_ranking.append(best_for_combo)
                scored.append(best_for_combo)

        cat_ranking.sort(key=lambda x: (x["all_specs_met"], x["overall_desirability"]), reverse=True)
        scored.sort(key=lambda x: (x["all_specs_met"], x["overall_desirability"]), reverse=True)
        top_3 = scored[:3]
        if top_3:
            top_3[0]["categorical_ranking"] = cat_ranking
            if cat_warning:
                top_3[0]["categorical_warning"] = cat_warning
            if not any(s["all_specs_met"] for s in top_3):
                top_3[0]["infeasible_within_design_space"] = True
        return top_3

    for x0 in starts:
        res = minimize(neg_objective, x0, method="L-BFGS-B", bounds=bounds)
        c_list = np.clip(res.x, -1.0, 1.0).tolist()
        if constraints and not is_point_feasible(c_list, factors, constraints):
            continue
        key = tuple(round(v, 2) for v in c_list)
        if key in seen_keys:
            continue
        seen_keys.add(key)
        overall_d, _, preds, d_vals, violated = eval_point(c_list)
        if not preds:
            continue

        actual = {
            f["code"]: round(coded_to_actual(c_list[idx], f), 3)
            for idx, f in enumerate(factors)
        }
        all_specs_met = len(violated) == 0

        scored.append(
            {
                "overall_desirability": round(overall_d, 4),
                "coded_settings": {factor_codes[i]: round(c_list[i], 3) for i in range(k)},
                "actual_settings": actual,
                "predicted_responses": preds,
                "individual_desirabilities": d_vals,
                "all_specs_met": all_specs_met,
                "violated_responses": violated,
                "infeasible_within_design_space": not all_specs_met,
                "seed": seed,
            }
        )

    scored.sort(key=lambda x: (x["all_specs_met"], x["overall_desirability"]), reverse=True)
    top_3 = scored[:3]
    if top_3 and not any(s["all_specs_met"] for s in top_3):
        top_3[0]["infeasible_within_design_space"] = True
    return top_3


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
