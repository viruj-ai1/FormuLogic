"""Numerically Stable Statistical Analysis Engine (SVD OLS, ANOVA, PRESS, Diagnostics)."""

import itertools
from collections import defaultdict
from typing import Any, Dict, List, Tuple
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
    n, p = X.shape
    rank = int(np.linalg.matrix_rank(X))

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
