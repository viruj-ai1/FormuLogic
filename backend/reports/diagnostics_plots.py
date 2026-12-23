"""Backend matplotlib (150 dpi) generators for Model Diagnostics and Response Surface plots."""

from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy import stats

from scientific_engine.analysis.stats import _build_terms_and_matrix
from scientific_engine.prediction.predictor import _eval_model_row


def generate_model_diagnostics_bundle(
    coded_rows: List[List[float]],
    y_values: List[float],
    factor_codes: List[str],
    response_code: str,
    out_dir: Path,
    main_effects: bool = True,
    two_factor_interactions: bool = True,
    quadratic_effects: bool = False,
) -> Dict[str, Any]:
    """Generate 2x2 Model Diagnostics PNG (150 dpi), Cook's D/leverage table, and Box-Cox suggestion."""
    out_dir.mkdir(parents=True, exist_ok=True)
    _, X = _build_terms_and_matrix(
        coded_rows, factor_codes, main_effects, two_factor_interactions, quadratic_effects
    )
    y = np.array(y_values, dtype=float)
    n, p = X.shape
    beta, _, _, _ = np.linalg.lstsq(X, y, rcond=None)
    y_hat = X @ beta
    resid = y - y_hat

    df_res = max(1, n - p)
    mse = float(np.sum(resid ** 2)) / df_res
    s = float(np.sqrt(max(1e-12, mse)))
    xtx_inv = np.linalg.pinv(X.T @ X)
    h = np.clip(np.sum((X @ xtx_inv) * X, axis=1), 0.0, 0.9999)

    stud_resid = resid / (s * np.sqrt(1.0 - h))
    cooks_d = (stud_resid ** 2 / max(1, p)) * (h / (1.0 - h))
    lev_thresh = 2.0 * p / max(1, n)

    table = []
    flagged = []
    for idx in range(n):
        flag_cooks = bool(cooks_d[idx] > 1.0)
        flag_lev = bool(h[idx] > lev_thresh)
        if flag_cooks or flag_lev:
            flagged.append(idx + 1)
        table.append(
            {
                "run": idx + 1,
                "leverage": round(float(h[idx]), 4),
                "cooks_d": round(float(cooks_d[idx]), 4),
                "flagged": flag_cooks or flag_lev,
            }
        )

    # Check non-constant residual spread
    spread_corr = 0.0
    if n >= 4 and np.std(y_hat) > 1e-9 and np.std(np.abs(resid)) > 1e-9:
        spread_corr = float(abs(np.corrcoef(y_hat, np.abs(resid))[0, 1]))
    box_cox_suggestion = None
    if spread_corr > 0.45:
        if np.all(y > 0):
            lam = float(stats.boxcox_normmax(y))
            box_cox_suggestion = f"Non-constant residual spread detected (|r|={spread_corr:.2f}); consider Box-Cox transformation (lambda ≈ {lam:.2f})."
        else:
            box_cox_suggestion = f"Non-constant residual spread detected (|r|={spread_corr:.2f}); consider variance-stabilizing transformation."

    fig, axes = plt.subplots(2, 2, figsize=(8.5, 6.5), dpi=150)
    # 1. Normal probability plot of studentized residuals
    (osm, osr), (slope, intercept, _) = stats.probplot(stud_resid, dist="norm")
    axes[0, 0].scatter(osm, osr, s=20, color="#2563eb")
    axes[0, 0].plot(osm, slope * osm + intercept, color="#dc2626", linewidth=1.2)
    axes[0, 0].set_title("Normal Probability Plot (Studentized)")
    axes[0, 0].set_xlabel("Theoretical Quantiles")
    axes[0, 0].set_ylabel("Studentized Residuals")

    # 2. Residuals vs Predicted
    axes[0, 1].scatter(y_hat, resid, s=20, color="#2563eb")
    axes[0, 1].axhline(0.0, color="#6b7280", linestyle="--", linewidth=1.0)
    axes[0, 1].set_title("Residuals vs Predicted")
    axes[0, 1].set_xlabel("Predicted")
    axes[0, 1].set_ylabel("Residuals")

    # 3. Residuals vs Run Order
    run_order = np.arange(1, n + 1)
    axes[1, 0].plot(run_order, resid, marker="o", markersize=4, color="#2563eb", linewidth=1.0)
    axes[1, 0].axhline(0.0, color="#6b7280", linestyle="--", linewidth=1.0)
    axes[1, 0].set_title("Residuals vs Run Order")
    axes[1, 0].set_xlabel("Run Order")
    axes[1, 0].set_ylabel("Residuals")

    # 4. Predicted vs Actual
    axes[1, 1].scatter(y, y_hat, s=20, color="#2563eb")
    lo_v, hi_v = float(min(np.min(y), np.min(y_hat))), float(max(np.max(y), np.max(y_hat)))
    axes[1, 1].plot([lo_v, hi_v], [lo_v, hi_v], color="#dc2626", linewidth=1.2)
    axes[1, 1].set_title("Predicted vs Actual")
    axes[1, 1].set_xlabel("Actual")
    axes[1, 1].set_ylabel("Predicted")

    fig.suptitle(f"Model Diagnostics: {response_code}", fontsize=11, fontweight="bold")
    fig.tight_layout()
    img_path = out_dir / f"diagnostics_{response_code}.png"
    fig.savefig(img_path, dpi=150)
    plt.close(fig)

    return {
        "image_path": str(img_path),
        "cooks_leverage_table": table,
        "flagged_runs": flagged,
        "leverage_threshold": round(lev_thresh, 4),
        "box_cox_suggestion": box_cox_suggestion,
    }


def generate_response_surface_contours(
    factor_codes: List[str],
    model_coefs: Dict[str, float],
    optimum_coded: Dict[str, float],
    factor_pairs: List[Tuple[str, str]],
    spec_limits: Tuple[Optional[float], Optional[float]],
    response_code: str,
    out_dir: Path,
) -> List[str]:
    """Generate 150 dpi contour plots for top factor pairs with spec limits and optimum marked."""
    out_dir.mkdir(parents=True, exist_ok=True)
    paths: List[str] = []
    grid = np.linspace(-1.0, 1.0, 40)
    G1, G2 = np.meshgrid(grid, grid)
    lo_spec, hi_spec = spec_limits

    for f1, f2 in factor_pairs[:3]:
        i1 = factor_codes.index(f1)
        i2 = factor_codes.index(f2)
        base = [float(optimum_coded.get(fc, 0.0)) for fc in factor_codes]
        Z = np.zeros_like(G1)
        for r_idx in range(G1.shape[0]):
            for c_idx in range(G1.shape[1]):
                vec = list(base)
                vec[i1] = float(G1[r_idx, c_idx])
                vec[i2] = float(G2[r_idx, c_idx])
                Z[r_idx, c_idx] = _eval_model_row(vec, factor_codes, model_coefs)

        fig, ax = plt.subplots(figsize=(5.0, 4.0), dpi=150)
        cf = ax.contourf(G1, G2, Z, levels=15, cmap="viridis")
        fig.colorbar(cf, ax=ax)

        spec_levels = [v for v in (lo_spec, hi_spec) if v is not None]
        if spec_levels:
            cs = ax.contour(G1, G2, Z, levels=sorted(spec_levels), colors="red", linewidths=1.5, linestyles="--")
            ax.clabel(cs, inline=True, fontsize=8, fmt="Spec: %.2f")

        opt_x = float(optimum_coded.get(f1, 0.0))
        opt_y = float(optimum_coded.get(f2, 0.0))
        ax.scatter([opt_x], [opt_y], marker="*", s=120, color="white", edgecolor="black", zorder=5, label="Optimum")
        ax.set_xlabel(f"{f1} (coded)")
        ax.set_ylabel(f"{f2} (coded)")
        ax.set_title(f"{response_code}: {f1} vs {f2}")
        ax.legend(loc="upper right", fontsize=8)
        fig.tight_layout()

        out_path = out_dir / f"contour_{response_code}_{f1}_{f2}.png"
        fig.savefig(out_path, dpi=150)
        plt.close(fig)
        paths.append(str(out_path))

    return paths
