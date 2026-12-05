"""Model-driven DOE Design Recommendation Engine (JMP / Design-Expert / MODDE inspired)."""

from typing import Any, Dict, List


def estimate_model_coefficients(
    num_factors: int,
    main_effects: bool = True,
    two_factor_interactions: bool = False,
    quadratic_effects: bool = False,
    higher_order_terms: bool = False,
    blocking_effects: bool = False,
    custom_terms_count: int = 0,
) -> Dict[str, int]:
    """Compute number of model parameters p and minimum recommended runs."""
    k = max(1, num_factors)
    p = 1  # intercept
    if main_effects:
        p += k
    if two_factor_interactions and k >= 2:
        p += (k * (k - 1)) // 2
    if quadratic_effects:
        p += k
    if higher_order_terms and k >= 3:
        p += (k * (k - 1) * (k - 2)) // 6
    if blocking_effects:
        p += 1
    p += max(0, custom_terms_count)

    min_runs_for_fit = p
    recommended_min_runs = p + 4  # room for lack-of-fit + pure error
    return {
        "estimated_coefficients": p,
        "min_runs_for_fit": min_runs_for_fit,
        "recommended_min_runs": recommended_min_runs,
    }


def recommend_designs(
    objective: str,
    num_factors: int,
    factor_types: List[str],
    run_budget: int,
    has_quadratic: bool,
    has_interactions: bool,
    has_constraints: bool,
    has_hard_to_change: bool,
    replicates: int,
    center_points: int,
    estimated_coefficients: int,
) -> List[Dict[str, Any]]:
    """Evaluate all 10 criteria and return a ranked list of feasible DOE designs."""
    k = max(1, num_factors)
    unique_types = set(factor_types) if factor_types else {"Continuous"}
    is_all_continuous = unique_types == {"Continuous"}
    is_mixture = "Mixture" in unique_types or objective == "Mixture"
    has_categorical = "Categorical" in unique_types or "Discrete" in unique_types

    candidates: List[Dict[str, Any]] = []

    def add_candidate(
        design_name: str,
        score: int,
        runs: int,
        supports_curvature: bool,
        supports_constraints: bool,
        handles_htc: bool,
        rationale: str,
        tradeoffs: str,
    ):
        df_resid = max(0, runs - estimated_coefficients)
        pure_err_df = max(0, (center_points - 1) + (replicates * 2))
        df_lof = max(0, df_resid - pure_err_df)
        feasible = runs >= estimated_coefficients and (run_budget <= 0 or runs <= run_budget + 4)
        candidates.append(
            {
                "design_name": design_name,
                "suitability_score": max(10, min(99, score)),
                "feasible": feasible,
                "recommended_runs": runs,
                "estimated_coefficients": estimated_coefficients,
                "df_residual": df_resid,
                "df_lack_of_fit": df_lof,
                "pure_error_df": pure_err_df,
                "supports_curvature": supports_curvature,
                "supports_constraints": supports_constraints,
                "handles_hard_to_change": handles_htc,
                "rationale": rationale,
                "tradeoffs": tradeoffs,
            }
        )

    # 1. Split-Plot Optimal Design (if hard-to-change factors exist)
    if has_hard_to_change:
        runs = max(estimated_coefficients + 6, k * 4 + center_points)
        add_candidate(
            "Split-Plot D/I-Optimal Design",
            96,
            runs,
            has_quadratic,
            True,
            True,
            "Explicitly accommodates hard-to-change factors using whole-plot and subplot error structures.",
            "Requires restricted randomization and REML analysis.",
        )

    # 2. Mixture Designs
    if is_mixture:
        runs = max(estimated_coefficients + 4, k * 3 + 2)
        add_candidate(
            "Extreme Vertices / I-Optimal Mixture Design",
            95 if has_constraints else 88,
            runs,
            True,
            True,
            False,
            "Handles proportional mixture constraints (sum = 100%) and linear/quadratic blending.",
            "Requires specialized mixture model interpretation.",
        )

    # 3. Custom D-Optimal / I-Optimal Design (always versatile)
    opt_runs = max(estimated_coefficients + 5, min(run_budget or estimated_coefficients + 6, estimated_coefficients + 8))
    opt_name = "I-Optimal Custom Design" if objective == "Optimization" else "D-Optimal Custom Design"
    opt_score = 94 if (has_constraints or has_categorical or objective == "Custom") else 86
    add_candidate(
        opt_name,
        opt_score,
        opt_runs,
        has_quadratic,
        True,
        has_hard_to_change,
        "Model-driven optimal design tailored to exact model terms, mixed factor types, constraints, and run budget.",
        "Non-orthogonal if heavily constrained; evaluate VIFs and prediction variance.",
    )

    # 4. Central Composite Design (CCD)
    if is_all_continuous and not is_mixture and not has_constraints and k <= 6:
        ccd_runs = (2 ** min(k, 5)) + (2 * k) + max(3, center_points)
        score = 92 if (objective == "Optimization" and has_quadratic) else 76
        if run_budget and ccd_runs > run_budget:
            score -= 18
        add_candidate(
            "Central Composite Design (CCD)",
            score,
            ccd_runs,
            True,
            False,
            False,
            "Gold-standard response surface design for quadratic curvature and sequential augmentation from factorial.",
            "Requires 5 levels per factor (axial points may exceed safe operating bounds unless face-centered).",
        )

    # 5. Box-Behnken Design (BBD)
    if is_all_continuous and not is_mixture and not has_constraints and 3 <= k <= 6:
        bbd_runs = (2 * k * (k - 1)) + max(3, center_points)
        score = 90 if (objective == "Optimization" and has_quadratic) else 74
        if run_budget and bbd_runs > run_budget:
            score -= 15
        add_candidate(
            "Box-Behnken Design (BBD)",
            score,
            bbd_runs,
            True,
            False,
            False,
            "3-level spherical RSM design avoiding extreme corner combinations.",
            "Does not cover corner extremes; not suitable if corners are of primary interest.",
        )

    # 6. Definitive Screening Design (DSD)
    if is_all_continuous and not is_mixture and k >= 4:
        dsd_runs = 2 * k + 1 + max(2, center_points)
        score = 91 if objective in ("Screening", "Characterization") else 78
        add_candidate(
            "Definitive Screening Design (DSD)",
            score,
            dsd_runs,
            True,
            False,
            False,
            "3-level screening design that estimates main effects orthogonal to 2FIs and detects curvature.",
            "Assumes effect sparsity; not for full quadratic optimization of many factors.",
        )

    # 7. Fractional / Full Factorial
    if not is_mixture and not has_constraints:
        ff_runs = (2 ** min(k, 4)) + max(2, center_points)
        score = 87 if (objective in ("Screening", "Characterization") and not has_quadratic) else 68
        add_candidate(
            "2-Level Factorial / Fractional Factorial (Res IV/V)",
            score,
            ff_runs,
            False,
            False,
            False,
            "Efficiently screens main effects and two-factor interactions with center points for curvature check.",
            "Cannot estimate individual quadratic terms without augmentation.",
        )

    candidates.sort(key=lambda c: (c["feasible"], c["suitability_score"]), reverse=True)
    return candidates
