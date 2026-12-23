"""Numerically Stable Statistical Analysis Engine (SVD OLS, ANOVA, PRESS, Diagnostics)."""

import itertools
from collections import defaultdict
from typing import Any, Dict, List, Optional, Tuple
import numpy as np
from scipy import stats


def _build_terms_and_matrix(
    coded_rows: List[List[float]],
    factor_codes: List[str],
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = False,
) -> Tuple[List[str], np.ndarray]:
    X_arr = np.array(coded_rows, dtype=float)
    n, k = X_arr.shape
    names = ["Intercept"]
    cols = [np.ones(n)]

    if main_effects:
        for j in range(k):
            names.append(factor_codes[j])
            cols.append(X_arr[:, j])
    if two_factor_interactions and k >= 2:
        for i, j in itertools.combinations(range(k), 2):
            names.append(f"{factor_codes[i]}*{factor_codes[j]}")
            cols.append(X_arr[:, i] * X_arr[:, j])
    if quadratic_effects:
        for j in range(k):
            names.append(f"{factor_codes[j]}^2")
            cols.append(X_arr[:, j] ** 2)

    return names, np.column_stack(cols)


def _fit_ols_metrics(X: np.ndarray, y: np.ndarray, terms: List[str]) -> Dict[str, Any]:
    """Fit OLS via SVD and compute R2, Adj R2, Pred R2, Adeq Precision, residual_df, and p-values."""
    n, p = X.shape
    residual_df = max(0, n - p)
    beta, _, _, _ = np.linalg.lstsq(X, y, rcond=None)
    y_hat = X @ beta
    resid = y - y_hat
    ss_res = float(np.sum(resid ** 2))
    ss_tot = float(np.sum((y - np.mean(y)) ** 2))
    r2 = 1.0 - (ss_res / ss_tot) if ss_tot > 1e-12 else 1.0
    adj_r2 = 1.0 - (1.0 - r2) * (n - 1) / residual_df if residual_df > 0 else r2

    xtx_inv = np.linalg.pinv(X.T @ X)
    h = np.sum((X @ xtx_inv) * X, axis=1)
    denom = np.where(np.abs(1.0 - h) > 1e-9, 1.0 - h, 1e-9)
    press = float(np.sum((resid / denom) ** 2))
    pred_r2 = 1.0 - (press / ss_tot) if ss_tot > 1e-12 else 1.0

    mse = ss_res / residual_df if residual_df > 0 else 0.0
    se_beta = np.sqrt(np.maximum(0.0, np.diag(xtx_inv) * mse))
    p_values: Dict[str, float] = {}
    for idx, t in enumerate(terms):
        if residual_df > 0 and se_beta[idx] > 1e-12:
            t_stat = abs(beta[idx]) / se_beta[idx]
            p_values[t] = float(2.0 * stats.t.sf(t_stat, df=residual_df))
        else:
            p_values[t] = 0.0 if abs(beta[idx]) > 1e-12 else 1.0

    if residual_df > 0 and mse > 0:
        avg_pred_var = float(np.mean(h) * mse)
        adeq_prec = float((np.max(y_hat) - np.min(y_hat)) / max(1e-12, np.sqrt(avg_pred_var)))
    else:
        adeq_prec = 0.0

    return {
        "terms": list(terms),
        "coefficients": {terms[i]: round(float(beta[i]), 6) for i in range(p)},
        "p_values": p_values,
        "r2": round(r2, 4),
        "adj_r2": round(adj_r2, 4),
        "pred_r2": round(pred_r2, 4),
        "adequate_precision": round(adeq_prec, 2),
        "residual_df": residual_df,
    }


def _is_hierarchical_parent(term: str, retained_terms: List[str]) -> bool:
    """Return True if term is a main effect required by a retained interaction or squared term."""
    if "*" in term or "^" in term or term == "Intercept":
        return False
    for other in retained_terms:
        if other == term:
            continue
        if other == f"{term}^2":
            return True
        if "*" in other and term in other.split("*"):
            return True
    return False


def backward_elimination(
    coded_rows: List[List[float]],
    y_values: List[float],
    factor_codes: List[str],
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = True,
    alpha: float = 0.10,
    max_r2_drop: float = 0.02,
    use_full_model: bool = False,
) -> Dict[str, Any]:
    """Hierarchical backward elimination with Adjusted R2 and Predicted R2 drop guards."""
    terms, X = _build_terms_and_matrix(
        coded_rows, factor_codes, main_effects, two_factor_interactions, quadratic_effects
    )
    y = np.array(y_values, dtype=float)
    full_model = _fit_ols_metrics(X, y, terms)

    retained_idx = list(range(len(terms)))
    removed: List[str] = []
    current_fit = full_model

    while True:
        retained_terms = [terms[i] for i in retained_idx]
        candidates = [
            i for i in retained_idx
            if terms[i] != "Intercept"
            and current_fit["p_values"].get(terms[i], 0.0) > alpha
            and not _is_hierarchical_parent(terms[i], retained_terms)
        ]
        if not candidates:
            break
        worst_idx = max(candidates, key=lambda i: current_fit["p_values"].get(terms[i], 0.0))
        next_idx = [i for i in retained_idx if i != worst_idx]
        next_terms = [terms[i] for i in next_idx]
        next_fit = _fit_ols_metrics(X[:, next_idx], y, next_terms)

        if (
            current_fit["adj_r2"] - next_fit["adj_r2"] > max_r2_drop
            or current_fit["pred_r2"] - next_fit["pred_r2"] > max_r2_drop
        ):
            break

        removed.append(terms[worst_idx])
        retained_idx = next_idx
        current_fit = next_fit

    active_key = "full_model" if use_full_model else "reduced_model"
    return {
        "full_model": full_model,
        "reduced_model": current_fit,
        "active_model": full_model if use_full_model else current_fit,
        "active_model_type": active_key,
        "terms_removed": removed,
        "before_after": {
            "before": {
                k: full_model[k]
                for k in ("r2", "adj_r2", "pred_r2", "adequate_precision", "residual_df")
            },
            "after": {
                k: current_fit[k]
                for k in ("r2", "adj_r2", "pred_r2", "adequate_precision", "residual_df")
            },
        },
    }


def predict_with_intervals(
    x0_coded: List[float],
    factor_codes: List[str],
    coded_rows: List[List[float]],
    y_values: List[float],
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = False,
    alpha: float = 0.05,
) -> Dict[str, Optional[float]]:
    """Compute point prediction, SE of prediction, 95% CI (mean), and 95% PI (future run)."""
    terms, X = _build_terms_and_matrix(
        coded_rows, factor_codes, main_effects, two_factor_interactions, quadratic_effects
    )
    _, X0 = _build_terms_and_matrix(
        [x0_coded], factor_codes, main_effects, two_factor_interactions, quadratic_effects
    )
    x0 = X0[0]
    y = np.array(y_values, dtype=float)
    n, p = X.shape
    residual_df = n - p
    beta, _, _, _ = np.linalg.lstsq(X, y, rcond=None)
    y_hat = float(x0 @ beta)

    if residual_df <= 0:
        return {
            "predicted": round(y_hat, 4),
            "se_pred": None,
            "ci_low": None,
            "ci_high": None,
            "pi_low": None,
            "pi_high": None,
        }

    resid = y - (X @ beta)
    mse = float(np.sum(resid ** 2)) / residual_df
    xtx_inv = np.linalg.pinv(X.T @ X)
    leverage = float(x0 @ xtx_inv @ x0)
    se_mean = float(np.sqrt(max(0.0, mse * leverage)))
    se_pred = float(np.sqrt(max(0.0, mse * (1.0 + leverage))))
    t_crit = float(stats.t.ppf(1.0 - alpha / 2.0, df=residual_df))

    return {
        "predicted": round(y_hat, 4),
        "se_pred": round(se_pred, 4),
        "ci_low": round(y_hat - t_crit * se_mean, 4),
        "ci_high": round(y_hat + t_crit * se_mean, 4),
        "pi_low": round(y_hat - t_crit * se_pred, 4),
        "pi_high": round(y_hat + t_crit * se_pred, 4),
    }


def _filter_rank_deficient_columns(
    term_names: List[str],
    X: np.ndarray,
) -> Tuple[List[str], np.ndarray, int, List[str]]:
    """Drop aliased/non-estimable higher-order columns while preserving lower-order terms."""
    p = X.shape[1]
    rank = int(np.linalg.matrix_rank(X))
    if rank >= p:
        return term_names, X, rank, []

    kept_indices: List[int] = []
    dropped_terms: List[str] = []
    current_rank = 0
    for idx, t_name in enumerate(term_names):
        candidate_cols = kept_indices + [idx]
        cand_rank = int(np.linalg.matrix_rank(X[:, candidate_cols]))
        if cand_rank > current_rank:
            kept_indices.append(idx)
            current_rank = cand_rank
        else:
            dropped_terms.append(t_name)
    return [term_names[i] for i in kept_indices], X[:, kept_indices], current_rank, dropped_terms


def run_statistical_analysis(
    runs: List[Dict[str, Any]],
    factor_codes: List[str],
    response_code: str,
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = False,
    transformation: str = "None",
) -> Dict[str, Any]:
    """Run Steps 20-24 for a single response."""
    # Step 20: Data preprocessing
    valid_runs = []
    missing_runs = []
    for r in runs:
        if r.get("run_status") in ("Failed / Aborted", "Excluded"):
            continue
        val = r.get("response_values", {}).get(response_code)
        if val is None or val == "":
            missing_runs.append(r["run_identifier"])
        else:
            try:
                fval = float(val)
                valid_runs.append((r, fval))
            except (TypeError, ValueError):
                missing_runs.append(r["run_identifier"])

    if len(valid_runs) < 3:
        raise ValueError(f"Insufficient valid observations ({len(valid_runs)}) for {response_code}")

    coded_rows = [[float(r["coded_values"].get(c, 0.0)) for c in factor_codes] for r, _ in valid_runs]
    y_raw = np.array([v for _, v in valid_runs], dtype=float)
    run_ids = [r["run_identifier"] for r, _ in valid_runs]
    run_orders = [int(r["run_order"]) for r, _ in valid_runs]

    # Transformation
    if transformation == "Log10":
        if np.any(y_raw <= 0):
            raise ValueError("Log10 transformation requires all response values > 0")
        y = np.log10(y_raw)
    elif transformation == "Sqrt":
        if np.any(y_raw < 0):
            raise ValueError("Sqrt transformation requires all response values >= 0")
        y = np.sqrt(y_raw)
    else:
        y = y_raw.copy()

    term_names, X = _build_terms_and_matrix(
        coded_rows, factor_codes, main_effects, two_factor_interactions, quadratic_effects
    )
    term_names, X, rank, _dropped = _filter_rank_deficient_columns(term_names, X)
    n, p = X.shape

    # Step 21: SVD-based Least Squares
    beta, _, _, _ = np.linalg.lstsq(X, y, rcond=None)
    y_hat = X @ beta
    residuals = y - y_hat

    # Step 22: ANOVA
    y_mean = float(np.mean(y))
    ss_total = float(np.sum((y - y_mean) ** 2))
    ss_resid = float(np.sum(residuals ** 2))
    ss_model = max(0.0, ss_total - ss_resid)

    df_model = max(1, rank - 1)
    df_resid = max(1, n - rank)
    df_total = n - 1

    ms_model = ss_model / df_model
    ms_resid = ss_resid / df_resid
    f_model = ms_model / ms_resid if ms_resid > 1e-12 else 0.0
    p_model = float(stats.f.sf(f_model, df_model, df_resid)) if ms_resid > 1e-12 else 0.0

    # Pure Error & Lack of Fit from replicated design points
    groups = defaultdict(list)
    for idx, row in enumerate(coded_rows):
        groups[tuple(round(x, 4) for x in row)].append(y[idx])

    ss_pure_error = 0.0
    df_pure_error = 0
    for vals in groups.values():
        if len(vals) > 1:
            g_mean = np.mean(vals)
            ss_pure_error += float(np.sum((np.array(vals) - g_mean) ** 2))
            df_pure_error += len(vals) - 1

    ss_lof = max(0.0, ss_resid - ss_pure_error) if df_pure_error > 0 else None
    df_lof = max(0, df_resid - df_pure_error) if df_pure_error > 0 else None
    f_lof = None
    p_lof = None
    if df_pure_error > 0 and df_lof and df_lof > 0 and ss_pure_error > 1e-12:
        ms_lof = ss_lof / df_lof
        ms_pe = ss_pure_error / df_pure_error
        f_lof = float(ms_lof / ms_pe)
        p_lof = float(stats.f.sf(f_lof, df_lof, df_pure_error))

    # Coefficient table + Type III Partial SS + VIF
    xtx_pinv = np.linalg.pinv(X.T @ X)
    se_beta = np.sqrt(np.maximum(0.0, np.diag(xtx_pinv) * ms_resid))
    coef_table = []
    for i, name in enumerate(term_names):
        t_val = float(beta[i] / se_beta[i]) if se_beta[i] > 1e-12 else 0.0
        p_val = float(2.0 * stats.t.sf(abs(t_val), df_resid)) if se_beta[i] > 1e-12 else 1.0
        ss_type3 = None
        f_type3 = None
        vif = None
        if i > 0 and X.shape[1] > 2:
            X_red = np.delete(X, i, axis=1)
            beta_red, _, _, _ = np.linalg.lstsq(X_red, y, rcond=None)
            ss_res_red = float(np.sum((y - X_red @ beta_red) ** 2))
            ss_type3 = round(max(0.0, ss_res_red - ss_resid), 4)
            f_type3 = round(ss_type3 / ms_resid, 3) if ms_resid > 1e-12 else 0.0

            # VIF: regress X[:, i] on other non-intercept columns
            X_other = np.delete(X[:, 1:], i - 1, axis=1)
            X_other_int = np.column_stack([np.ones(n), X_other])
            b_v, _, _, _ = np.linalg.lstsq(X_other_int, X[:, i], rcond=None)
            ss_tot_v = float(np.sum((X[:, i] - np.mean(X[:, i])) ** 2))
            ss_res_v = float(np.sum((X[:, i] - X_other_int @ b_v) ** 2))
            r2_v = 1.0 - (ss_res_v / ss_tot_v) if ss_tot_v > 1e-12 else 0.0
            vif = round(1.0 / max(1e-6, 1.0 - r2_v), 2)

        coef_table.append(
            {
                "term": name,
                "estimate": round(float(beta[i]), 4),
                "std_error": round(float(se_beta[i]), 4),
                "t_value": round(t_val, 3),
                "p_value": round(p_val, 4),
                "ss_type3": ss_type3,
                "f_type3": f_type3,
                "vif": vif,
            }
        )

    # Step 23: Model Quality (R2, Adj R2, Pred R2 via PRESS, RMSE)
    r2 = (ss_model / ss_total) if ss_total > 1e-12 else 0.0
    adj_r2 = 1.0 - (1.0 - r2) * (df_total / df_resid) if df_resid > 0 else 0.0
    rmse = float(np.sqrt(ms_resid))

    hat_diag = np.diag(X @ xtx_pinv @ X.T)
    press_res = residuals / np.maximum(1e-6, 1.0 - hat_diag)
    press = float(np.sum(press_res ** 2))
    pred_r2 = 1.0 - (press / ss_total) if ss_total > 1e-12 else 0.0

    # Step 24: Diagnostic Plots & Influence
    std_resid = residuals / np.maximum(1e-9, rmse * np.sqrt(np.maximum(1e-6, 1.0 - hat_diag)))
    cooks_d = (std_resid ** 2 / rank) * (hat_diag / np.maximum(1e-6, 1.0 - hat_diag))

    # Normal probability plot (sorted standardized residuals vs theoretical quantiles)
    sorted_idx = np.argsort(std_resid)
    probs = (np.arange(1, n + 1) - 0.5) / n
    norm_q = stats.norm.ppf(probs)
    normal_plot = [
        {"theoretical_q": round(float(norm_q[i]), 3), "std_residual": round(float(std_resid[sorted_idx[i]]), 3)}
        for i in range(n)
    ]

    diagnostics = [
        {
            "run_id": run_ids[i],
            "run_order": run_orders[i],
            "actual": round(float(y[i]), 4),
            "predicted": round(float(y_hat[i]), 4),
            "residual": round(float(residuals[i]), 4),
            "std_residual": round(float(std_resid[i]), 3),
            "leverage": round(float(hat_diag[i]), 3),
            "cooks_d": round(float(cooks_d[i]), 3),
        }
        for i in range(n)
    ]

    interpretations = []
    if p_model < 0.05:
        interpretations.append(f"Overall model is statistically significant (p = {p_model:.4f}).")
    else:
        interpretations.append(f"Overall model is not significant at α=0.05 (p = {p_model:.4f}).")
    if p_lof is not None and p_lof < 0.05:
        interpretations.append(f"Significant Lack of Fit detected (p = {p_lof:.4f}); consider higher-order terms or transformation.")
    high_cooks = [d["run_id"] for d in diagnostics if d["cooks_d"] > 1.0]
    if high_cooks:
        interpretations.append(f"Influential observations (Cook's D > 1): {', '.join(high_cooks)}.")

    # Shapiro-Wilk normality & Durbin-Watson autocorrelation
    shapiro_p = None
    if 3 <= n <= 5000:
        _, sp = stats.shapiro(residuals)
        shapiro_p = round(float(sp), 4)
        if shapiro_p < 0.05:
            interpretations.append(f"Shapiro-Wilk normality test p = {shapiro_p} (< 0.05); check Q-Q plot or transformation.")

    dw_stat = None
    if n >= 4 and ss_resid > 1e-12:
        order_idx = np.argsort(run_orders)
        res_ordered = residuals[order_idx]
        dw_stat = round(float(np.sum(np.diff(res_ordered) ** 2) / ss_resid), 3)

    # Box-Cox optimal lambda recommendation (if y_raw > 0)
    boxcox_lambda = None
    if np.all(y_raw > 0) and n >= 5:
        try:
            _, lmbda = stats.boxcox(y_raw)
            boxcox_lambda = round(float(lmbda), 2)
        except Exception:
            boxcox_lambda = None

    return {
        "response_code": response_code,
        "transformation": transformation,
        "preprocessing": {
            "total_runs": len(runs),
            "valid_runs": n,
            "missing_runs": missing_runs,
            "matrix_rank": rank,
            "num_terms": p,
            "estimable": rank >= p,
            "pure_error_df": df_pure_error,
        },
        "anova": {
            "ss_model": round(ss_model, 4),
            "df_model": df_model,
            "ms_model": round(ms_model, 4),
            "f_model": round(f_model, 3),
            "p_model": round(p_model, 4),
            "ss_residual": round(ss_resid, 4),
            "df_residual": df_resid,
            "ms_residual": round(ms_resid, 4),
            "ss_total": round(ss_total, 4),
            "df_total": df_total,
            "ss_pure_error": round(ss_pure_error, 4) if df_pure_error > 0 else None,
            "df_pure_error": df_pure_error if df_pure_error > 0 else None,
            "ss_lack_of_fit": round(ss_lof, 4) if ss_lof is not None else None,
            "df_lack_of_fit": df_lof,
            "f_lack_of_fit": round(f_lof, 3) if f_lof is not None else None,
            "p_lack_of_fit": round(p_lof, 4) if p_lof is not None else None,
        },
        "quality": {
            "r2": round(r2, 4),
            "adj_r2": round(adj_r2, 4),
            "pred_r2": round(pred_r2, 4),
            "adequate_precision": (
                round(float((np.max(y_hat) - np.min(y_hat)) / np.sqrt((p * ms_resid) / n)), 3)
                if (n > 0 and p > 0 and ms_resid > 0 and (p * ms_resid) / n > 0)
                else None
            ),
            "rmse": round(rmse, 4),
            "shapiro_p": shapiro_p,
            "durbin_watson": dw_stat,
            "boxcox_lambda": boxcox_lambda,
        },
        "coefficients": coef_table,
        "normal_plot": normal_plot,
        "diagnostics": diagnostics,
        "interpretations": interpretations,
    }


def compare_models(
    runs: List[Dict[str, Any]],
    factor_codes: List[str],
    response_code: str,
    candidates: List[Dict[str, bool]],
    transformation: str = "None",
) -> List[Dict[str, Any]]:
    """Compare explicit candidate models (no default stepwise) by R2, Adj R2, Pred R2, RMSE, AIC, BIC."""
    results = []
    for idx, cfg in enumerate(candidates):
        res = run_statistical_analysis(
            runs=runs,
            factor_codes=factor_codes,
            response_code=response_code,
            main_effects=cfg.get("main_effects", True),
            two_factor_interactions=cfg.get("two_factor_interactions", False),
            quadratic_effects=cfg.get("quadratic_effects", False),
            transformation=transformation,
        )
        n = res["preprocessing"]["valid_runs"]
        p = res["preprocessing"]["num_terms"]
        ss_res = max(1e-12, res["anova"]["ss_residual"])
        aic = round(float(n * np.log(ss_res / n) + 2 * p), 4)
        bic = round(float(n * np.log(ss_res / n) + p * np.log(n)), 4)
        results.append(
            {
                "candidate_index": idx,
                "config": cfg,
                "r2": res["quality"]["r2"],
                "adj_r2": res["quality"]["adj_r2"],
                "pred_r2": res["quality"]["pred_r2"],
                "rmse": res["quality"]["rmse"],
                "aic": aic,
                "bic": bic,
            }
        )
    return results


def compute_factor_response_analysis(
    factors: List[Dict[str, Any]],
    responses: List[Dict[str, Any]],
    runs: List[Dict[str, Any]],
    main_effects_flag: bool = True,
    two_factor_interactions: bool = False,
    quadratic_effects: bool = False,
) -> Dict[str, Any]:
    """Compute factor-vs-response 2D chart data: raw_points, main_effects, effect_sizes, regression_fit, trend_lines."""
    factor_codes = [f["code"] for f in factors]
    completed_runs = [
        r for r in runs
        if r.get("run_status") not in ("Failed / Aborted", "Excluded")
    ]
    if not completed_runs:
        raise ValueError("Study has no completed runs")

    factors_out = [
        {
            "name": f["name"],
            "code": f["code"],
            "unit": f.get("unit", ""),
            "low": f.get("low_level"),
            "high": f.get("high_level"),
            "factor_type": f.get("factor_type", "Continuous"),
        }
        for f in factors
    ]
    responses_out = [
        {
            "name": r["name"],
            "code": r["code"],
            "unit": r.get("unit", ""),
            "target": r.get("target_value"),
            "lsl": r.get("lower_spec"),
            "usl": r.get("upper_spec"),
        }
        for r in responses
    ]

    raw_points: Dict[str, Dict[str, List[Dict[str, Any]]]] = {f["code"]: {} for f in factors}
    main_effects: Dict[str, Dict[str, List[Dict[str, Any]]]] = {f["code"]: {} for f in factors}
    effect_sizes: Dict[str, Dict[str, Dict[str, float]]] = {f["code"]: {} for f in factors}
    regression_fit: Dict[str, Dict[str, float]] = {}
    trend_lines: Dict[str, Dict[str, List[Dict[str, float]]]] = {f["code"]: {} for f in factors}

    for resp in responses:
        r_code = resp["code"]
        valid_for_resp = [
            r for r in completed_runs
            if r.get("response_values", {}).get(r_code) not in (None, "")
        ]
        if len(valid_for_resp) < 3:
            raise ValueError(f"Insufficient valid runs ({len(valid_for_resp)}) for response {r_code}")

        analysis = run_statistical_analysis(
            runs=valid_for_resp,
            factor_codes=factor_codes,
            response_code=r_code,
            main_effects=main_effects_flag,
            two_factor_interactions=two_factor_interactions,
            quadratic_effects=quadratic_effects,
        )
        if not analysis["preprocessing"]["estimable"]:
            raise ValueError(f"Fewer runs than model terms for response {r_code}")

        regression_fit[r_code] = {
            "r2": analysis["quality"]["r2"],
            "adj_r2": analysis["quality"]["adj_r2"],
            "pred_r2": analysis["quality"]["pred_r2"],
            "model_p_value": analysis["anova"]["p_model"],
        }

        ss_total = max(1e-12, analysis["anova"]["ss_total"])
        coef_map = {c["term"]: c for c in analysis["coefficients"]}

        for f in factors:
            f_code = f["code"]
            is_cat = f.get("factor_type", "Continuous") in ("Categorical", "Discrete")
            pts = []
            level_groups: Dict[Any, List[float]] = defaultdict(list)

            for r in valid_for_resp:
                y_val = float(r["response_values"][r_code])
                if is_cat:
                    x_val = r.get("actual_values", {}).get(f_code, r.get("coded_values", {}).get(f_code))
                else:
                    x_val = r.get("actual_values", {}).get(f_code)
                    if x_val is None:
                        coded_x = float(r.get("coded_values", {}).get(f_code, 0.0))
                        lo = f.get("low_level")
                        hi = f.get("high_level")
                        if lo is not None and hi is not None:
                            ctr = f.get("center_level") if f.get("center_level") is not None else (lo + hi) / 2.0
                            x_val = ctr + coded_x * ((hi - lo) / 2.0)
                        else:
                            x_val = coded_x
                pts.append({"x": x_val, "y": y_val, "run_id": r["run_identifier"]})
                level_groups[x_val].append(y_val)

            raw_points[f_code][r_code] = pts
            main_effects[f_code][r_code] = [
                {"x": lvl, "y": round(float(np.mean(vals)), 4)}
                for lvl, vals in sorted(level_groups.items(), key=lambda kv: str(kv[0]))
            ]

            c_info = coef_map.get(f_code, {})
            ss_t3 = c_info.get("ss_type3") or 0.0
            effect_sizes[f_code][r_code] = {
                "effect": round(float(c_info.get("estimate", 0.0)) * 2.0, 4),
                "p_value": float(c_info.get("p_value", 1.0)),
                "percent_contribution": round(100.0 * ss_t3 / ss_total, 2),
            }

            # Trend line (one-factor-at-a-time slice holding others at 0)
            if is_cat:
                trend_lines[f_code][r_code] = main_effects[f_code][r_code]
            else:
                lo = f.get("low_level") if f.get("low_level") is not None else -1.0
                hi = f.get("high_level") if f.get("high_level") is not None else 1.0
                ctr = f.get("center_level") if f.get("center_level") is not None else (lo + hi) / 2.0
                half = (hi - lo) / 2.0 if hi != lo else 1.0
                b0 = float(coef_map.get("Intercept", {}).get("estimate", 0.0))
                b1 = float(c_info.get("estimate", 0.0))
                b2 = float(coef_map.get(f"{f_code}^2", {}).get("estimate", 0.0))
                grid = np.linspace(-1.0, 1.0, 11)
                trend_lines[f_code][r_code] = [
                    {
                        "x": round(float(ctr + xc * half), 4),
                        "y": round(float(b0 + b1 * xc + b2 * (xc ** 2)), 4),
                    }
                    for xc in grid
                ]

    return {
        "factors": factors_out,
        "responses": responses_out,
        "raw_points": raw_points,
        "main_effects": main_effects,
        "effect_sizes": effect_sizes,
        "regression_fit": regression_fit,
        "trend_lines": trend_lines,
    }


def compute_model_diagnostics(
    runs: List[Dict[str, Any]],
    factor_codes: List[str],
    response_meta: Dict[str, Any],
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = False,
    transformation: str = "None",
) -> Dict[str, Any]:
    """Compute full ANOVA (model, term-level, residual, LOF, pure error, total) and per-run diagnostics."""
    response_code = response_meta["code"]
    resp_info = {
        "id": response_meta.get("id"),
        "name": response_meta.get("name") or response_code,
        "unit": response_meta.get("unit") or "",
        "lsl": response_meta.get("lower_spec"),
        "usl": response_meta.get("upper_spec"),
        "target": response_meta.get("target_value"),
    }

    valid_runs = []
    for r in runs:
        if r.get("run_status") in ("Failed / Aborted", "Excluded"):
            continue
        val = r.get("response_values", {}).get(response_code)
        if val is None or val == "":
            continue
        try:
            fval = float(val)
            valid_runs.append((r, fval))
        except (TypeError, ValueError):
            continue

    warnings: List[str] = []
    if len(valid_runs) < 3:
        warnings.append(f"Insufficient valid observations ({len(valid_runs)}) for {response_code}.")
        return {
            "response": resp_info,
            "fit": {
                "r2": None, "adj_r2": None, "pred_r2": None,
                "rmse": None, "press": None, "adequate_precision": None, "cv_percent": None,
            },
            "anova": [],
            "coefficients": [],
            "points": [],
            "normal_probability": [],
            "warnings": warnings,
        }

    coded_rows = [[float(r.get("coded_values", {}).get(c, 0.0)) for c in factor_codes] for r, _ in valid_runs]
    y_raw = np.array([v for _, v in valid_runs], dtype=float)

    if transformation == "Log10":
        if np.any(y_raw <= 0):
            warnings.append("Log10 transformation requires all response values > 0; using untransformed values.")
            y = y_raw.copy()
        else:
            y = np.log10(y_raw)
    elif transformation == "Sqrt":
        if np.any(y_raw < 0):
            warnings.append("Sqrt transformation requires all response values >= 0; using untransformed values.")
            y = y_raw.copy()
        else:
            y = np.sqrt(y_raw)
    else:
        y = y_raw.copy()

    term_names, X = _build_terms_and_matrix(
        coded_rows, factor_codes, main_effects, two_factor_interactions, quadratic_effects
    )
    term_names, X, rank, _dropped = _filter_rank_deficient_columns(term_names, X)
    n, p = X.shape
    if rank < p:
        kept_indices: list[int] = []
        dropped_terms: list[str] = []
        current_rank = 0
        for idx, t_name in enumerate(term_names):
            candidate_cols = kept_indices + [idx]
            cand_rank = int(np.linalg.matrix_rank(X[:, candidate_cols]))
            if cand_rank > current_rank:
                kept_indices.append(idx)
                current_rank = cand_rank
            else:
                dropped_terms.append(t_name)
        term_names = [term_names[i] for i in kept_indices]
        X = X[:, kept_indices]
        p = X.shape[1]
        rank = current_rank
        warnings.append(
            f"Removed aliased/non-estimable terms ({', '.join(dropped_terms)}): "
            "the design does not support estimating them."
        )

    beta, _, _, _ = np.linalg.lstsq(X, y, rcond=None)
    y_hat = X @ beta
    residuals = y - y_hat

    y_mean = float(np.mean(y))
    ss_total = float(np.sum((y - y_mean) ** 2))
    ss_resid = float(np.sum(residuals ** 2))
    ss_model = max(0.0, ss_total - ss_resid)

    df_total = n - 1
    df_model = max(1, rank - 1)
    df_resid = n - rank

    saturated = df_resid <= 0
    if saturated:
        warnings.append("Saturated model (DF residual = 0); F-tests, p-values, RMSE, and studentized residuals are unavailable.")

    ms_model = ss_model / df_model if df_model > 0 else None
    ms_resid = (ss_resid / df_resid) if df_resid > 0 else None
    rmse = float(np.sqrt(ms_resid)) if ms_resid is not None else None

    r2 = float(ss_model / ss_total) if ss_total > 1e-12 else 0.0
    adj_r2 = float(1.0 - (1.0 - r2) * (df_total / df_resid)) if (df_resid > 0 and ss_total > 1e-12) else None

    if ms_model is not None and ms_resid is not None and ms_resid > 1e-12:
        f_model = float(ms_model / ms_resid)
        p_model = float(stats.f.sf(f_model, df_model, df_resid))
    else:
        f_model = None
        p_model = None

    # Pure error & Lack of Fit
    groups: Dict[tuple, List[float]] = defaultdict(list)
    for idx_r, row in enumerate(coded_rows):
        groups[tuple(round(v, 6) for v in row)].append(float(y[idx_r]))

    ss_pure_error = 0.0
    df_pure_error = 0
    for vals in groups.values():
        if len(vals) > 1:
            g_mean = float(np.mean(vals))
            ss_pure_error += float(np.sum((np.array(vals) - g_mean) ** 2))
            df_pure_error += len(vals) - 1

    if df_pure_error == 0:
        warnings.append("Zero pure error degrees of freedom (no replicate runs); Lack of Fit cannot be tested.")
        ss_lof = None
        df_lof = None
        ms_lof = None
        f_lof = None
        p_lof = None
        ms_pe = None
    else:
        ss_lof = max(0.0, ss_resid - ss_pure_error)
        df_lof = max(0, df_resid - df_pure_error)
        ms_pe = ss_pure_error / df_pure_error
        if df_lof > 0:
            ms_lof = ss_lof / df_lof
            if ms_pe > 1e-12:
                f_lof = float(ms_lof / ms_pe)
                p_lof = float(stats.f.sf(f_lof, df_lof, df_pure_error))
            else:
                f_lof = None
                p_lof = None
                warnings.append("N/A: no pure error variation (replicate/center-point responses are identical).")
        else:
            ms_lof = None
            f_lof = None
            p_lof = None

    # Leverage, PRESS, Pred R², Adequate Precision, CV%
    xtx_pinv = np.linalg.pinv(X.T @ X)
    hat_diag = np.clip(np.sum((X @ xtx_pinv) * X, axis=1), 0.0, 0.999999)

    if not saturated:
        press_res = residuals / np.maximum(1e-6, 1.0 - hat_diag)
        press = float(np.sum(press_res ** 2))
        pred_r2 = float(1.0 - (press / ss_total)) if ss_total > 1e-12 else 0.0
        var_yhat = np.maximum(0.0, hat_diag * (ms_resid if ms_resid is not None else 0.0))
        avg_var_yhat = float(np.mean(var_yhat))
        adequate_precision = (
            float((np.max(y_hat) - np.min(y_hat)) / np.sqrt(avg_var_yhat))
            if avg_var_yhat > 1e-12
            else None
        )
        cv_percent = float((rmse / abs(y_mean)) * 100.0) if (rmse is not None and abs(y_mean) > 1e-12) else None
    else:
        press = None
        pred_r2 = None
        adequate_precision = None
        cv_percent = None

    # Coefficients, 95% CI, VIF, & Term-level Type III ANOVA
    se_beta = np.sqrt(np.maximum(0.0, np.diag(xtx_pinv) * ms_resid)) if ms_resid is not None else None
    t_crit = float(stats.t.ppf(0.975, df_resid)) if df_resid > 0 else None

    # Compute VIF for non-intercept predictors
    vif_by_idx: Dict[int, Optional[float]] = {0: None}
    if p > 2 and n > 2:
        X_pred = X[:, 1:]
        for j in range(X_pred.shape[1]):
            xj = X_pred[:, j]
            ss_xj = float(np.sum((xj - np.mean(xj)) ** 2))
            if ss_xj <= 1e-12:
                vif_by_idx[j + 1] = None
                continue
            X_others = np.column_stack([np.ones(n), np.delete(X_pred, j, axis=1)])
            b_j, _, _, _ = np.linalg.lstsq(X_others, xj, rcond=None)
            ss_res_j = float(np.sum((xj - X_others @ b_j) ** 2))
            r2_j = 1.0 - (ss_res_j / ss_xj)
            vif_by_idx[j + 1] = round(1.0 / (1.0 - r2_j), 4) if r2_j < 1.0 - 1e-9 else None
    elif p == 2:
        vif_by_idx[1] = 1.0

    coefficients_out: List[Dict[str, Any]] = []
    anova_rows: List[Dict[str, Any]] = [
        {
            "source": "Model",
            "ss": round(ss_model, 6),
            "df": df_model,
            "ms": round(ms_model, 6) if ms_model is not None else None,
            "f": round(f_model, 4) if f_model is not None else None,
            "p": p_model,
            "percent_contribution": round(100.0 * ss_model / ss_total, 2) if ss_total > 1e-12 else None,
        }
    ]

    for i, name in enumerate(term_names):
        coef_val = round(float(beta[i]), 6)
        if se_beta is not None and se_beta[i] > 1e-12 and df_resid > 0:
            t_val = float(beta[i] / se_beta[i])
            p_val = float(2.0 * stats.t.sf(abs(t_val), df_resid))
            se_val = round(float(se_beta[i]), 6)
            ci_low = round(float(beta[i] - t_crit * se_beta[i]), 6) if t_crit is not None else None
            ci_high = round(float(beta[i] + t_crit * se_beta[i]), 6) if t_crit is not None else None
        else:
            t_val = None
            p_val = None
            se_val = None
            ci_low = None
            ci_high = None

        coefficients_out.append({
            "term": name,
            "coef": coef_val,
            "std_err": se_val,
            "ci_low": ci_low,
            "ci_high": ci_high,
            "t": round(t_val, 4) if t_val is not None else None,
            "p": p_val,
            "vif": vif_by_idx.get(i),
            "significant": bool(p_val is not None and p_val < 0.05),
        })

        if i > 0:
            X_red = np.delete(X, i, axis=1)
            beta_red, _, _, _ = np.linalg.lstsq(X_red, y, rcond=None)
            ss_resid_red = float(np.sum((y - X_red @ beta_red) ** 2))
            ss_term = max(0.0, ss_resid_red - ss_resid)
            ms_term = ss_term
            if ms_resid is not None and ms_resid > 1e-12 and df_resid > 0:
                f_term = float(ms_term / ms_resid)
                p_term = float(stats.f.sf(f_term, 1, df_resid))
            else:
                f_term = None
                p_term = None
            anova_rows.append({
                "source": name,
                "ss": round(ss_term, 6),
                "df": 1,
                "ms": round(ms_term, 6),
                "f": round(f_term, 4) if f_term is not None else None,
                "p": p_term,
                "percent_contribution": round(100.0 * ss_term / ss_total, 2) if ss_total > 1e-12 else None,
            })

    anova_rows.append({
        "source": "Residual",
        "ss": round(ss_resid, 6),
        "df": df_resid,
        "ms": round(ms_resid, 6) if ms_resid is not None else None,
        "f": None,
        "p": None,
        "percent_contribution": round(100.0 * ss_resid / ss_total, 2) if ss_total > 1e-12 else None,
    })

    if df_pure_error > 0:
        anova_rows.append({
            "source": "Lack of Fit",
            "ss": round(ss_lof, 6) if ss_lof is not None else None,
            "df": df_lof,
            "ms": round(ms_lof, 6) if ms_lof is not None else None,
            "f": round(f_lof, 4) if f_lof is not None else None,
            "p": p_lof,
            "percent_contribution": round(100.0 * ss_lof / ss_total, 2) if (ss_lof is not None and ss_total > 1e-12) else None,
        })
        anova_rows.append({
            "source": "Pure Error",
            "ss": round(ss_pure_error, 6),
            "df": df_pure_error,
            "ms": round(ms_pe, 6) if ms_pe is not None else None,
            "f": None,
            "p": None,
            "percent_contribution": round(100.0 * ss_pure_error / ss_total, 2) if ss_total > 1e-12 else None,
        })

    anova_rows.append({
        "source": "Total",
        "ss": round(ss_total, 6),
        "df": df_total,
        "ms": None,
        "f": None,
        "p": None,
        "percent_contribution": 100.0 if ss_total > 1e-12 else None,
    })

    # Per-point diagnostics
    points_out: List[Dict[str, Any]] = []
    for idx_r, (r, _) in enumerate(valid_runs):
        e_i = float(residuals[idx_r])
        h_i = float(hat_diag[idx_r])
        one_minus_h = max(1e-9, 1.0 - h_i)
        if df_resid > 1:
            mse_loo = max(1e-12, (ss_resid - (e_i ** 2) / one_minus_h) / (df_resid - 1))
            stud_resid = round(float(e_i / np.sqrt(mse_loo * one_minus_h)), 4)
        else:
            stud_resid = None

        if ms_resid is not None and ms_resid > 1e-12 and df_resid > 0:
            cooks_d = round(float(((e_i ** 2) / (p * ms_resid)) * (h_i / (one_minus_h ** 2))), 4)
        else:
            cooks_d = None

        points_out.append({
            "run_id": r["run_identifier"],
            "run_order": int(r["run_order"]),
            "is_center_point": bool(r.get("is_center_point")),
            "actual": round(float(y[idx_r]), 4),
            "predicted": round(float(y_hat[idx_r]), 4),
            "residual": round(e_i, 4),
            "studentized_residual": stud_resid,
            "leverage": round(h_i, 4),
            "cooks_distance": cooks_d,
        })

    # Normal probability plot
    sort_idx = np.argsort(residuals)
    normal_prob = []
    for k_idx, orig_idx in enumerate(sort_idx):
        prob = (k_idx + 0.5) / n
        normal_prob.append({
            "theoretical_quantile": round(float(stats.norm.ppf(prob)), 4),
            "ordered_residual": round(float(residuals[orig_idx]), 4),
            "run_id": valid_runs[orig_idx][0]["run_identifier"],
        })

    r2_diff = round(float(adj_r2 - pred_r2), 6) if (adj_r2 is not None and pred_r2 is not None) else None
    is_simulated_zero_noise = bool((df_pure_error > 0 and ss_pure_error <= 1e-12) or r2 >= 0.9999)
    suspicious_perfect_fit = bool(r2 >= 0.9999 or (rmse is not None and rmse <= 1e-6))
    if suspicious_perfect_fit:
        warnings.append("Suspiciously perfect fit: verify the data and model.")

    eq_terms = []
    for c_item in coefficients_out:
        t_name = c_item["term"]
        c_v = c_item["coef"]
        if t_name == "Intercept":
            eq_terms.append(f"{c_v:.4g}")
        else:
            sign = "+" if c_v >= 0 else "-"
            eq_terms.append(f"{sign} {abs(c_v):.4g}*{t_name}")
    equation_str = ("y = " + " ".join(eq_terms)) if eq_terms else "N/A"

    metric_flags = {
        "r2": "Warning" if suspicious_perfect_fit else ("Pass" if r2 >= 0.8 else "Warning"),
        "adj_r2": "Warning" if suspicious_perfect_fit else ("Pass" if (adj_r2 is not None and adj_r2 >= 0.7) else "Warning"),
        "pred_r2": "Warning" if suspicious_perfect_fit else ("Pass" if (pred_r2 is not None and pred_r2 >= 0.6) else "Warning"),
        "r2_diff": "Pass" if (r2_diff is not None and r2_diff < 0.2) else ("Warning" if r2_diff is not None else "N/A"),
        "adequate_precision": "Pass" if (adequate_precision is not None and adequate_precision > 4.0) else ("Warning" if adequate_precision is not None else "N/A"),
        "lack_of_fit_p": "Pass" if (p_lof is not None and p_lof >= 0.05) else ("Warning" if p_lof is not None else "N/A"),
        "cv_percent": "Pass" if (cv_percent is not None and cv_percent <= 10.0) else ("Warning" if cv_percent is not None else "N/A"),
        "model_p": "Pass" if (p_model is not None and p_model < 0.05) else ("Warning" if p_model is not None else "N/A"),
        "perfect_fit": "Warning" if suspicious_perfect_fit else "Pass",
    }

    return {
        "response": resp_info,
        "fit": {
            "r2": round(r2, 6),
            "adj_r2": round(adj_r2, 6) if adj_r2 is not None else None,
            "pred_r2": round(pred_r2, 6) if pred_r2 is not None else None,
            "r2_diff": r2_diff,
            "rmse": round(rmse, 6) if rmse is not None else None,
            "mean": round(y_mean, 6),
            "press": round(press, 6) if press is not None else None,
            "adequate_precision": round(adequate_precision, 3) if adequate_precision is not None else None,
            "cv_percent": round(cv_percent, 3) if cv_percent is not None else None,
            "n_runs": n,
            "n_terms": p,
            "residual_df": df_resid,
            "model_p_value": p_model,
            "lack_of_fit_p": p_lof,
            "is_simulated_zero_noise": is_simulated_zero_noise,
            "suspicious_perfect_fit": suspicious_perfect_fit,
        },
        "metric_flags": metric_flags,
        "equation": equation_str,
        "anova": anova_rows,
        "coefficients": coefficients_out,
        "points": points_out,
        "normal_probability": normal_prob,
        "warnings": warnings,
    }


MODEL_VALIDATION_THRESHOLDS: Dict[str, Any] = {
    "model_p_max": 0.05,
    "pred_r2_warn": 0.50,
    "pred_r2_fail": 0.0,
    "adj_pred_gap_max": 0.20,
    "adeq_precision_min": 4.0,
    "lof_p_min": 0.05,
    "residual_df_warn": 5,
    "residual_df_low": 8,
    "cooks_d_max": 1.0,
}


def get_remediation(
    check_id: str,
    response_id: Optional[Any] = None,
    context: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Return plain-language remediation guidance and navigation target for a validation check."""
    ctx = context or {}
    resp = response_id or ctx.get("response_id") or ""
    flagged_runs = ctx.get("flagged_runs") or []
    run_ids_str = ", ".join(str(r) for r in flagged_runs) if flagged_runs else "flagged"

    if check_id in ("pred_r2", "pred_r2_low", "pred_r2_negative", "r2_gap", "adj_pred_gap_high"):
        return {
            "why": "The model is likely over-fitted: it fits the existing runs but predicts new runs poorly.",
            "action": "Review model terms",
            "action_detail": "Remove insignificant terms to simplify the model.",
            "route": {
                "page": "/doe-studies",
                "tab": "analysis",
                "response_id": resp,
                "highlight": "coefficients",
            },
        }
    if check_id in ("r2_low", "adj_r2_low"):
        return {
            "why": "The factors studied do not explain most of the variation in this response.",
            "action": "Check predicted vs actual",
            "action_detail": "Check the measured values for errors, then consider widening factor ranges, adding a missing factor, or adding runs.",
            "route": {
                "page": "/doe-studies",
                "tab": "analysis",
                "response_id": resp,
                "highlight": "predicted_vs_actual",
            },
        }
    if check_id in ("cooks_distance", "cooks_distance_high"):
        return {
            "why": f"Run(s) {run_ids_str} have a very large influence on the model.",
            "action": "Check flagged runs",
            "action_detail": "Verify the measured value for those runs (possible entry error or outlier).",
            "route": {
                "page": "/doe-studies",
                "tab": "runs",
                "response_id": resp,
                "highlight": "run_matrix",
                "flagged_runs": flagged_runs,
            },
        }
    if check_id in ("residual_pattern", "non_constant_variance"):
        return {
            "why": "Prediction error changes across the range.",
            "action": "Open residual plots",
            "action_detail": "Try a transformation (log or Box-Cox) of this response.",
            "route": {
                "page": "/doe-studies",
                "tab": "analysis",
                "response_id": resp,
                "highlight": "residuals",
            },
        }
    if check_id in ("residual_df", "residual_df_low"):
        return {
            "why": "Too few runs remain after fitting the model terms.",
            "action": "Review model terms",
            "action_detail": "Reduce terms or add center point replicates.",
            "route": {
                "page": "/doe-studies",
                "tab": "analysis",
                "response_id": resp,
                "highlight": "coefficients",
            },
        }
    if check_id in ("model_p", "model_p_not_significant", "adequate_precision", "adequate_precision_low"):
        return {
            "why": "The model cannot reliably separate real effects from noise for this response.",
            "action": "Review model & data",
            "action_detail": "Review factor ranges and data quality, or exclude this response from optimization.",
            "route": {
                "page": "/doe-studies",
                "tab": "analysis",
                "response_id": resp,
                "highlight": "anova",
            },
        }
    if check_id in ("lack_of_fit_p", "lack_of_fit_significant"):
        return {
            "why": "The model shape does not match the data.",
            "action": "Review model fit",
            "action_detail": "Consider a higher-order model or a transformation.",
            "route": {
                "page": "/doe-studies",
                "tab": "analysis",
                "response_id": resp,
                "highlight": "anova",
            },
        }

    return {
        "why": "Model diagnostic check requires review.",
        "action": "Review model",
        "action_detail": "Inspect the ANOVA and diagnostic plots for this response.",
        "route": {
            "page": "/doe-studies",
            "tab": "analysis",
            "response_id": resp,
            "highlight": "anova",
        },
    }


def validate_model(
    response_stats: Dict[str, Any],
    thresholds: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Validate a fitted response model against shared statistical criteria.

    Accepts either a flat stats dict (fit metrics + optional cooks_distances/points)
    or a diagnostics dict containing a nested ``fit`` dict and ``points`` list.
    Returns ``verdict`` ("Acceptable", "Acceptable with warnings", or "Not acceptable")
    and ``checks`` (list of per-criterion check dicts).
    """
    cfg = {**MODEL_VALIDATION_THRESHOLDS, **(thresholds or {})}
    fit = response_stats.get("fit") if isinstance(response_stats.get("fit"), dict) else response_stats

    checks: List[Dict[str, Any]] = []

    # a. Model p-value < 0.05 (fail if not)
    p_mod = fit.get("model_p_value") if fit.get("model_p_value") is not None else fit.get("p_value")
    if p_mod is None:
        checks.append({
            "key": "model_p",
            "label": "Model p-value",
            "status": "warn",
            "value": None,
            "reason": "Model p-value not available",
        })
    elif float(p_mod) >= cfg["model_p_max"]:
        checks.append({
            "key": "model_p",
            "label": "Model p-value",
            "status": "fail",
            "value": float(p_mod),
            "reason": f"Model not significant (p = {float(p_mod):.4g}, expected < {cfg['model_p_max']})",
        })
    else:
        checks.append({
            "key": "model_p",
            "label": "Model p-value",
            "status": "pass",
            "value": float(p_mod),
            "reason": f"Model significant (p = {float(p_mod):.4g} < {cfg['model_p_max']})",
        })

    # b. Predicted R^2 >= 0.50 (warn if below; fail if negative)
    pred_r2 = fit.get("pred_r2")
    if pred_r2 is None:
        checks.append({
            "key": "pred_r2",
            "label": "Predicted R²",
            "status": "warn",
            "value": None,
            "reason": "Predicted R² not available",
        })
    elif float(pred_r2) < cfg["pred_r2_fail"]:
        checks.append({
            "key": "pred_r2",
            "label": "Predicted R²",
            "status": "fail",
            "value": float(pred_r2),
            "reason": f"Predicted R² negative ({float(pred_r2):.2f}, expected >= {cfg['pred_r2_warn']:.2f})",
        })
    elif float(pred_r2) < cfg["pred_r2_warn"]:
        checks.append({
            "key": "pred_r2",
            "label": "Predicted R²",
            "status": "warn",
            "value": float(pred_r2),
            "reason": f"Predicted R² low ({float(pred_r2):.2f}, expected >= {cfg['pred_r2_warn']:.2f})",
        })
    else:
        checks.append({
            "key": "pred_r2",
            "label": "Predicted R²",
            "status": "pass",
            "value": float(pred_r2),
            "reason": f"Predicted R² acceptable ({float(pred_r2):.2f} >= {cfg['pred_r2_warn']:.2f})",
        })

    # c. Adjusted R^2 - Predicted R^2 < 0.20 (warn if not)
    adj_r2 = fit.get("adj_r2")
    gap = (float(adj_r2) - float(pred_r2)) if (adj_r2 is not None and pred_r2 is not None) else fit.get("r2_diff")
    if gap is None:
        checks.append({
            "key": "r2_gap",
            "label": "Adj R² − Pred R²",
            "status": "pass",
            "value": None,
            "reason": "Adj R² − Pred R² gap not available",
        })
    elif float(gap) >= cfg["adj_pred_gap_max"]:
        checks.append({
            "key": "r2_gap",
            "label": "Adj R² − Pred R²",
            "status": "warn",
            "value": round(float(gap), 4),
            "reason": f"Adj R² − Pred R² gap high ({float(gap):.2f}, expected < {cfg['adj_pred_gap_max']:.2f})",
        })
    else:
        checks.append({
            "key": "r2_gap",
            "label": "Adj R² − Pred R²",
            "status": "pass",
            "value": round(float(gap), 4),
            "reason": f"Adj R² − Pred R² gap acceptable ({float(gap):.2f} < {cfg['adj_pred_gap_max']:.2f})",
        })

    # d. Adequate Precision > 4 (fail if not)
    adeq = fit.get("adequate_precision")
    if adeq is None:
        checks.append({
            "key": "adequate_precision",
            "label": "Adequate Precision",
            "status": "warn",
            "value": None,
            "reason": "Adequate Precision not available",
        })
    elif float(adeq) <= cfg["adeq_precision_min"]:
        checks.append({
            "key": "adequate_precision",
            "label": "Adequate Precision",
            "status": "fail",
            "value": float(adeq),
            "reason": f"Adequate Precision too low ({float(adeq):.2f}, expected > {cfg['adeq_precision_min']:.0f})",
        })
    else:
        checks.append({
            "key": "adequate_precision",
            "label": "Adequate Precision",
            "status": "pass",
            "value": float(adeq),
            "reason": f"Adequate Precision acceptable ({float(adeq):.2f} > {cfg['adeq_precision_min']:.0f})",
        })

    # e. Lack-of-fit p >= 0.05 when estimable; if not estimable, return "not_estimable", never a failure
    p_lof = fit.get("lack_of_fit_p")
    if p_lof is None:
        checks.append({
            "key": "lack_of_fit_p",
            "label": "Lack-of-fit p",
            "status": "not_estimable",
            "value": None,
            "reason": "not estimable",
        })
    elif float(p_lof) < cfg["lof_p_min"]:
        checks.append({
            "key": "lack_of_fit_p",
            "label": "Lack-of-fit p",
            "status": "warn",
            "value": float(p_lof),
            "reason": f"Lack-of-fit significant (p = {float(p_lof):.4g} < {cfg['lof_p_min']})",
        })
    else:
        checks.append({
            "key": "lack_of_fit_p",
            "label": "Lack-of-fit p",
            "status": "pass",
            "value": float(p_lof),
            "reason": f"Lack-of-fit not significant (p = {float(p_lof):.4g} >= {cfg['lof_p_min']})",
        })

    # f. Residual df >= 5 (warn if below; warn "low" if < 8)
    resid_df = fit.get("residual_df")
    if resid_df is None:
        checks.append({
            "key": "residual_df",
            "label": "Residual df",
            "status": "pass",
            "value": None,
            "reason": "Residual df not available",
        })
    elif int(resid_df) < cfg["residual_df_warn"]:
        checks.append({
            "key": "residual_df",
            "label": "Residual df",
            "status": "warn",
            "value": int(resid_df),
            "reason": f"Residual df very low ({int(resid_df)}, expected >= {cfg['residual_df_warn']})",
        })
    elif int(resid_df) < cfg["residual_df_low"]:
        checks.append({
            "key": "residual_df",
            "label": "Residual df",
            "status": "warn",
            "value": int(resid_df),
            "reason": f"Residual df low ({int(resid_df)}, recommended >= {cfg['residual_df_low']})",
        })
    else:
        checks.append({
            "key": "residual_df",
            "label": "Residual df",
            "status": "pass",
            "value": int(resid_df),
            "reason": f"Residual df sufficient ({int(resid_df)} >= {cfg['residual_df_low']})",
        })

    # g. Any run with Cook's distance > 1 (warn and list the run IDs)
    points = response_stats.get("points") or []
    flagged_runs: List[Any] = []
    max_cook: Optional[float] = None
    for pt in points:
        cd = pt.get("cooks_distance")
        if cd is not None:
            cd_f = float(cd)
            if max_cook is None or cd_f > max_cook:
                max_cook = cd_f
            if cd_f > cfg["cooks_d_max"]:
                run_id = pt.get("run_number") if pt.get("run_number") is not None else pt.get("run_id")
                flagged_runs.append(run_id)

    if flagged_runs:
        run_list = ", ".join(str(r) for r in flagged_runs)
        checks.append({
            "key": "cooks_distance",
            "label": "Cook's distance",
            "status": "warn",
            "value": round(max_cook, 3) if max_cook is not None else None,
            "flagged_runs": flagged_runs,
            "reason": f"Influential run(s) with Cook's D > {cfg['cooks_d_max']:.1f}: {run_list}",
        })
    else:
        checks.append({
            "key": "cooks_distance",
            "label": "Cook's distance",
            "status": "pass",
            "value": round(max_cook, 3) if max_cook is not None else None,
            "reason": "No influential runs (all Cook's D <= 1.0)",
        })

    resp_meta = response_stats.get("response") or {}
    resp_id = resp_meta.get("code") or resp_meta.get("id") or response_stats.get("response_code") or ""
    for c in checks:
        c["severity"] = "fail" if c["status"] == "fail" else ("warn" if c["status"] == "warn" else "info")
        if c["status"] in ("fail", "warn"):
            rem = get_remediation(c["key"], response_id=resp_id, context=c)
            c["why"] = rem["why"]
            c["action"] = rem["action"]
            c["action_detail"] = rem["action_detail"]
            c["route"] = rem["route"]

    has_fail = any(c["status"] == "fail" for c in checks)
    has_warn = any(c["status"] == "warn" for c in checks)
    if has_fail:
        verdict = "Not acceptable"
    elif has_warn:
        verdict = "Acceptable with warnings"
    else:
        verdict = "Acceptable"

    return {
        "verdict": verdict,
        "checks": checks,
    }

