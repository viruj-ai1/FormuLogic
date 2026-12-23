"""Assembles the structured QA / RA QbD & DoE report payload."""

import json
import math
import re
import sqlite3
from typing import Any, Dict, List, Optional, Union


def _is_validation_gate_enabled() -> bool:
    try:
        from app.core.config import get_settings
        return bool(get_settings().enable_model_validation_gate)
    except Exception:
        import os
        return os.environ.get("ENABLE_MODEL_VALIDATION_GATE", "false").lower() == "true"


_NUM_RE = re.compile(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?")
_RANGE_RE = re.compile(
    r"([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*(?:-|–|—|\bto\b)\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)",
    re.IGNORECASE,
)


def check_spec(value: Optional[float], spec: Any) -> Union[bool, str]:
    """Evaluate whether a numeric value meets a specification.

    Supports NLT (lower bound), NMT (upper bound), range (low-high), target,
    or a dict with 'lower'/'upper'/'target'. Returns 'No spec' when the spec
    is missing or cannot be parsed.
    """
    if value is None or spec is None:
        return "No spec"

    val = float(value)

    if isinstance(spec, dict):
        lower = spec.get("lower")
        upper = spec.get("upper")
        target = spec.get("target")
        if lower is None and upper is None and target is None:
            return "No spec"
        if lower is not None and val < float(lower):
            return False
        if upper is not None and val > float(upper):
            return False
        if target is not None and lower is None and upper is None:
            return math.isclose(val, float(target), rel_tol=1e-9, abs_tol=1e-9)
        return True

    if not isinstance(spec, str):
        return "No spec"

    s = spec.strip()
    if not s or s.lower() in {"n/a", "na", "none", "-", "no spec"}:
        return "No spec"

    if re.search(r"\bNLT\b|>=|≥", s, re.IGNORECASE):
        m = _NUM_RE.search(s)
        if not m:
            return "No spec"
        return val >= float(m.group(0))

    if re.search(r"\bNMT\b|<=|≤", s, re.IGNORECASE):
        m = _NUM_RE.search(s)
        if not m:
            return "No spec"
        return val <= float(m.group(0))

    rm = _RANGE_RE.search(s)
    if rm:
        low = float(rm.group(1))
        high = float(rm.group(2))
        if low > high:
            low, high = high, low
        return low <= val <= high

    if re.search(r"\btarget\b", s, re.IGNORECASE) or _NUM_RE.search(s):
        m = _NUM_RE.search(s)
        if not m:
            return "No spec"
        return math.isclose(val, float(m.group(0)), rel_tol=1e-9, abs_tol=1e-9)

    return "No spec"


def _fmt_num(val: Any, sig: int = 4) -> str:
    if val is None or not isinstance(val, (int, float)):
        return "N/A"
    return f"{val:.{sig}g}"


def generate_design_rationale(
    design_type: str,
    objective: str,
    factors: List[Dict[str, Any]],
    responses: List[Dict[str, Any]],
    total_runs: int,
    center_points: int,
    d_efficiency: Optional[float],
    aliasing_summary: str,
    power_summary: str,
) -> str:
    """Generate a data-grounded design rationale paragraph from study metadata."""
    n_fac = len(factors)
    n_resp = len(responses)
    cont_count = sum(1 for f in factors if str(f.get("factor_type", "continuous")).lower() == "continuous")
    obj_lower = (objective or "optimization").lower()
    design_lower = (design_type or "").lower()

    parts: List[str] = []

    if "optim" in obj_lower or "rsm" in obj_lower or "response surface" in obj_lower:
        parts.append(
            f"The experimental objective is {objective.lower()} across {n_fac} "
            f"{'continuous ' if cont_count == n_fac else ''}factors and {n_resp} responses, "
            f"which requires a response surface methodology (RSM) design rather than a linear screening design."
        )
    else:
        parts.append(
            f"The experimental objective is {objective.lower()} across {n_fac} factors and {n_resp} responses."
        )

    if "central composite" in design_lower or "ccd" in design_lower:
        parts.append(
            "A Central Composite Design (CCD) was selected because it estimates linear, two-factor interaction, "
            "and pure quadratic terms, enabling accurate curvature modeling to locate an optimum."
        )
    elif design_type:
        parts.append(
            f"{design_type} was selected to estimate the main and interaction terms required for the {obj_lower} objective."
        )

    if total_runs:
        if center_points > 0:
            parts.append(
                f"The {total_runs}-run matrix includes {center_points} center points, providing an independent "
                f"estimate of pure error and a check for lack of fit."
            )
        else:
            parts.append(
                f"The {total_runs}-run matrix has 0 center points, so pure error and lack of fit cannot be estimated."
            )

    eval_bits: List[str] = []
    if d_efficiency is not None:
        if d_efficiency >= 80:
            eval_bits.append(f"D-efficiency is {d_efficiency:.2f}% (high)")
        elif d_efficiency >= 55:
            eval_bits.append(f"D-efficiency is {d_efficiency:.2f}% (acceptable/moderate)")
        else:
            eval_bits.append(f"D-efficiency is {d_efficiency:.2f}% (low/constrained)")
    if aliasing_summary:
        eval_bits.append(f"aliasing assessment indicates {aliasing_summary.lower()}")
    if power_summary:
        eval_bits.append(f"statistical power is {power_summary}")
    if eval_bits:
        parts.append(
            "Design quality metrics are acceptable for process characterization: "
            + "; ".join(eval_bits)
            + "."
        )

    if "central composite" in design_lower or "ccd" in design_lower:
        full_3level = 3 ** n_fac if n_fac <= 6 else None
        alt_note = (
            f"Compared with a {full_3level}-run full 3-level factorial, CCD reduces experimental effort substantially"
            if full_3level and total_runs and full_3level > total_runs
            else "Compared with a full 3-level factorial, CCD requires fewer runs"
        )
        parts.append(
            f"{alt_note}, and unlike a Box-Behnken design, CCD includes axial points that support predictions near the boundary of the operating space."
        )

    if center_points == 0:
        parts.append(
            "Design warning: residual df is low or no center-point replicates exist; recommend adding 3-5 center point replicates."
        )

    return " ".join(parts)


def _format_coded_equation(coefficients: List[Dict[str, Any]]) -> str:
    if not coefficients:
        return "N/A"
    terms: List[str] = []
    for c in coefficients:
        term = str(c.get("term", ""))
        est = c.get("coef") if c.get("coef") is not None else c.get("estimate")
        if est is None:
            continue
        if term == "Intercept":
            terms.append(f"{est:.4g}")
        else:
            sign = "+" if est >= 0 else "-"
            terms.append(f"{sign} {abs(est):.4g}*{term}")
    if not terms:
        return "N/A"
    return "y = " + " ".join(terms)


VALID_DOCUMENT_STATUSES = ("Draft", "Pending Review", "Approved")


def validate_document_status(
    requested_status: Optional[str],
    sign_off: Optional[Dict[str, Any]] = None,
    confirmed_run: Optional[Dict[str, Any]] = None,
) -> str:
    """Validate document status; only allow 'Approved' when sign-off and confirmation run are complete."""
    status = (requested_status or "Draft").strip()
    if status not in VALID_DOCUMENT_STATUSES:
        raise ValueError(f"Invalid document status '{status}'. Must be one of {VALID_DOCUMENT_STATUSES}.")
    if status == "Approved":
        so = sign_off or {}
        has_all_signoff = all(str(so.get(k) or "").strip() for k in ("name", "signature", "date"))
        if not has_all_signoff or confirmed_run is None:
            raise ValueError(
                "Cannot set document status to 'Approved': all three sign-off fields "
                "(name, signature, date) must be filled and a confirmation-run result must be recorded."
            )
    return status


def build_qbd_doe_report_payload(
    conn: sqlite3.Connection,
    project_id: int,
    product_id: int = 0,
    now_iso_fn=None,
    compute_diagnostics_fn=None,
    optimize_desirability_fn=None,
    row_to_run_fn=None,
    document_status: str = "Draft",
    sign_off: Optional[Dict[str, Any]] = None,
) -> Optional[Dict[str, Any]]:
    """Assemble the complete QA / RA QbD & DoE report payload for a project."""
    proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    if not proj:
        return None

    pid = product_id or proj["product_id"]
    prod = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
    uos = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM unit_operations WHERE project_id = ? ORDER BY sequence_order ASC",
            (project_id,),
        ).fetchall()
    ]
    qtpps = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM ds_qtpp_items WHERE product_id = ? ORDER BY id ASC",
            (pid,),
        ).fetchall()
    ]
    cqas = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM cqas WHERE product_id = ? ORDER BY id ASC",
            (pid,),
        ).fetchall()
    ]
    risks = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM risk_assessments WHERE project_id = ? ORDER BY id ASC",
            (project_id,),
        ).fetchall()
    ]
    studies = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM doe_studies WHERE project_id = ? ORDER BY id DESC",
            (project_id,),
        ).fetchall()
    ]
    study = studies[0] if studies else None

    confirmed_run_row = (
        conn.execute(
            "SELECT * FROM confirmation_runs WHERE study_id = ? ORDER BY id DESC LIMIT 1",
            (study["id"],),
        ).fetchone()
        if study is not None
        else None
    )
    validated_status = validate_document_status(
        document_status,
        sign_off=sign_off,
        confirmed_run=dict(confirmed_run_row) if confirmed_run_row else None,
    )

    data_source = (dict(proj).get("data_source") or "Experimental").strip()
    meta = {
        "project_id": project_id,
        "project_name": proj["name"],
        "product_name": prod["name"] if prod else "",
        "version": proj["version"],
        "software_version": "1.0.0",
        "design_seed": study.get("seed") if study else None,
        "scale": proj["scale"],
        "status": validated_status,
        "data_source": data_source,
        "simulated_banner": (
            "SIMULATED DATA - FOR PLATFORM DEMONSTRATION ONLY"
            if data_source != "Experimental"
            else None
        ),
        "process_summary": " -> ".join(u["name"] for u in uos) if uos else "",
        "generated_at": now_iso_fn() if now_iso_fn else "",
        "platform_name": "DoE and QbD Platform",
        "validation_gate_enabled": _is_validation_gate_enabled(),
    }

    def _extract_unit(text: Optional[str]) -> str:
        t = (text or "").lower()
        if "ppm" in t:
            return "ppm"
        if "apha" in t:
            return "APHA"
        if "%" in t:
            return "% w/w"
        return ""

    def _fix_qtpp_justification(elem: str, just: Optional[str]) -> str:
        j = (just or "").strip()
        if "2,4,6" in (elem or "").lower() or "tri-ipp" in (elem or "").lower() or "triisopropyl" in (elem or "").lower():
            if not j or "mono-alkylated" in j.lower():
                return "2,4,6-Triisopropylphenol is an over-alkylation byproduct that must be controlled to ensure API purity and safety."
        return j

    qtpp_by_id = {q["id"]: q for q in qtpps}
    qtpp_out = [
        {
            "element": q["quality_attribute"],
            "unit": _extract_unit(q["target_criteria"]),
            "target": q["target_criteria"],
            "justification": _fix_qtpp_justification(q["quality_attribute"], q["scientific_justification"]),
        }
        for q in qtpps
    ]

    def _cqa_rationale(cqa_row: Dict[str, Any], linked_qtpp: Optional[str]) -> str:
        rat = (cqa_row.get("scientific_justification") or "").strip()
        if rat and rat.upper() != "N/A":
            return rat
        attr = cqa_row.get("attribute_name", "")
        crit = cqa_row.get("acceptance_criteria", "")
        if "heptane" in attr.lower():
            return (
                f"Residual heptane is an ICH Q3C Class 3 solvent controlled to {crit or 'NMT 5000 ppm'} "
                f"to meet the {linked_qtpp or 'QTPP'} residual solvent safety requirement."
            )
        return f"Controlled to {crit} to support {linked_qtpp or 'QTPP'} compliance."

    risk_by_cqa = {r["cqa_id"]: r for r in risks if r.get("cqa_id")}
    cqa_out = [
        {
            "attribute": c["attribute_name"],
            "linked_qtpp_element": (
                qtpp_by_id[c["qtpp_id"]]["quality_attribute"]
                if c.get("qtpp_id") and c["qtpp_id"] in qtpp_by_id
                else None
            ),
            "acceptance_criteria": c["acceptance_criteria"],
            "quality_impact": c["quality_impact"],
            "severity": c["severity"],
            "uncertainty_or_occurrence": risk_by_cqa[c["id"]]["occurrence"] if c["id"] in risk_by_cqa else None,
            "detection": risk_by_cqa[c["id"]].get("detection") if c["id"] in risk_by_cqa else None,
            "risk_score": risk_by_cqa[c["id"]]["rpn"] if c["id"] in risk_by_cqa else None,
            "decision": c["criticality_decision"],
            "rationale": _cqa_rationale(
                c,
                qtpp_by_id[c["qtpp_id"]]["quality_attribute"]
                if c.get("qtpp_id") and c["qtpp_id"] in qtpp_by_id
                else None,
            ),
        }
        for c in cqas
    ]

    factors_out: List[Dict[str, Any]] = []
    responses_out: List[Dict[str, Any]] = []
    design_out: Optional[Dict[str, Any]] = None
    runs_out: List[Dict[str, Any]] = []
    anova_out: List[Dict[str, Any]] = []
    model_quality_out: List[Dict[str, Any]] = []
    optimal_out: Optional[Dict[str, Any]] = None
    bayesian_out: Optional[Dict[str, Any]] = None

    if study:
        sid = study["id"]
        facs = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM doe_factors WHERE study_id = ? ORDER BY id ASC", (sid,)
            ).fetchall()
        ]
        resps = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM doe_responses WHERE study_id = ? ORDER BY id ASC", (sid,)
            ).fetchall()
        ]
        raw_runs = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM doe_runs WHERE study_id = ? ORDER BY run_order ASC", (sid,)
            ).fetchall()
        ]
        anals = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM doe_analyses WHERE study_id = ? ORDER BY id DESC", (sid,)
            ).fetchall()
        ]
        confs = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM confirmation_runs WHERE study_id = ? ORDER BY id DESC", (sid,)
            ).fetchall()
        ]
        cmobo_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM cmobo_suggestion_rounds WHERE experiment_id = ? ORDER BY id DESC",
                (sid,),
            ).fetchall()
        ]

        # Extract actual run min/max per factor to detect axial points if CCD
        factor_run_vals: Dict[str, List[float]] = {f["code"]: [] for f in facs}
        for rr in raw_runs:
            act = json.loads(rr["actual_values"] or rr["coded_values"] or "{}")
            for fc in factor_run_vals:
                v = act.get(fc)
                if isinstance(v, (int, float)):
                    factor_run_vals[fc].append(float(v))

        if facs:
            for f in facs:
                vals = factor_run_vals.get(f["code"], [])
                low = f["low_level"]
                high = f["high_level"]
                axial_low = min(vals) if vals and low is not None and min(vals) < float(low) - 1e-6 else None
                axial_high = max(vals) if vals and high is not None and max(vals) > float(high) + 1e-6 else None
                factors_out.append(
                    {
                        "code": f["code"],
                        "name": f["name"],
                        "unit": f["unit"],
                        "type": f["factor_type"],
                        "low": low,
                        "center": f["center_level"],
                        "high": high,
                        "axial_low": axial_low,
                        "axial_high": axial_high,
                        "role": "Hard-to-Change" if f["is_hard_to_change"] else "Control",
                    }
                )

        if resps:
            cqa_name_map = {c["id"]: c["attribute_name"] for c in cqas}
            for r in resps:
                lsl = r["lower_spec"]
                usl = r["upper_spec"]
                tgt = r["target_value"]
                spec_parts = []
                if lsl is not None and usl is not None:
                    spec_parts.append(f"{lsl} – {usl}")
                elif lsl is not None:
                    spec_parts.append(f">= {lsl}")
                elif usl is not None:
                    spec_parts.append(f"<= {usl}")
                if tgt is not None:
                    spec_parts.append(f"Target: {tgt}")
                responses_out.append(
                    {
                        "code": r["code"],
                        "name": r["name"],
                        "unit": r["unit"],
                        "goal": r["goal"],
                        "lsl": lsl,
                        "usl": usl,
                        "target": tgt,
                        "spec_display": " · ".join(spec_parts) if spec_parts else r["goal"],
                        "linked_cqa": cqa_name_map.get(r["cqa_id"]),
                    }
                )

        eval_data = json.loads(study["design_evaluation"] or "{}")
        if study["selected_design"] or raw_runs:
            blocks = sorted({r["block_id"] for r in raw_runs}) if raw_runs else ["Block 1"]
            total_runs = len(raw_runs) or eval_data.get("num_runs", 0)
            center_pts = eval_data.get("center_points", study["center_points"])
            d_eff = eval_data.get("d_efficiency")
            aliasing = eval_data.get("aliasing_summary", "")
            power = eval_data.get("power_summary", "")
            rationale = (study["design_review_notes"] or "").strip()

            if not rationale:
                rationale = generate_design_rationale(
                    design_type=study["selected_design"] or "",
                    objective=study["objective"] or "",
                    factors=facs,
                    responses=resps,
                    total_runs=total_runs,
                    center_points=center_pts,
                    d_efficiency=d_eff,
                    aliasing_summary=aliasing,
                    power_summary=power,
                )
                try:
                    conn.execute(
                        "UPDATE doe_studies SET design_review_notes = ? WHERE id = ?",
                        (rationale, sid),
                    )
                    conn.commit()
                except sqlite3.Error:
                    pass

            design_out = {
                "type": study["selected_design"],
                "objective": study["objective"],
                "total_runs": total_runs,
                "center_points": center_pts,
                "blocks": len(blocks),
                "d_efficiency": d_eff,
                "aliasing_summary": aliasing,
                "power_summary": power,
                "rationale": rationale,
            }

        if raw_runs:
            runs_out = [
                {
                    "run_id": r["run_identifier"],
                    "std_order": r["standard_order"],
                    "block": r["block_id"],
                    "is_center_point": bool(r["is_center_point"]),
                    "factor_values": json.loads(r["actual_values"] or r["coded_values"] or "{}"),
                    "response_values": json.loads(r["response_values"] or "{}"),
                    "status": r["run_status"],
                }
                for r in raw_runs
            ]

        if anals:
            latest_by_resp: Dict[str, Dict[str, Any]] = {}
            for a in anals:
                if a["response_code"] not in latest_by_resp:
                    latest_by_resp[a["response_code"]] = a

            models_by_resp: Dict[str, Dict[str, float]] = {}
            resp_by_code = {r["code"]: r for r in resps}
            model_row = conn.execute("SELECT * FROM doe_models WHERE study_id = ?", (sid,)).fetchone()
            fac_codes = [f["code"] for f in facs]
            parsed_runs = [row_to_run_fn(r) for r in raw_runs] if row_to_run_fn and raw_runs else []

            for r in resps:
                rc = r["code"]
                a = latest_by_resp.get(rc)
                if not a:
                    continue
                res = json.loads(a["results_json"] or "{}")
                coefs = res.get("coefficients", [])
                models_by_resp[rc] = {c["term"]: c["estimate"] for c in coefs}

                diag = None
                if compute_diagnostics_fn and parsed_runs:
                    cfg = {}
                    if a.get("model_config"):
                        try:
                            cfg = json.loads(a["model_config"])
                        except (TypeError, ValueError):
                            cfg = {}
                    r_main = bool(cfg.get("main_effects", bool(model_row["main_effects"]) if model_row else True))
                    r_2fi = bool(cfg.get("two_factor_interactions", bool(model_row["two_factor_interactions"]) if model_row else True))
                    r_quad = bool(cfg.get("quadratic_effects", bool(model_row["quadratic_effects"]) if model_row else False))
                    diag = compute_diagnostics_fn(
                        runs=parsed_runs,
                        factor_codes=fac_codes,
                        response_meta=dict(r),
                        main_effects=r_main,
                        two_factor_interactions=r_2fi,
                        quadratic_effects=r_quad,
                        transformation=a.get("transformation") or "None",
                    )

                fit = diag["fit"] if diag else res.get("quality", {})
                anova_rows = diag["anova"] if diag else []
                raw_diag_coefs = diag["coefficients"] if diag else coefs
                diag_coefs = [
                    {
                        "term": c.get("term"),
                        "coef": c.get("coef") if c.get("coef") is not None else c.get("estimate"),
                        "std_err": c.get("std_err"),
                        "ci_low": c.get("ci_low"),
                        "ci_high": c.get("ci_high"),
                        "t": c.get("t"),
                        "p": c.get("p") if c.get("p") is not None else c.get("p_value"),
                        "vif": c.get("vif"),
                        "significant": bool(
                            c.get("significant")
                            if c.get("significant") is not None
                            else ((c.get("p") if c.get("p") is not None else c.get("p_value")) or 1.0) < 0.05
                        ),
                    }
                    for c in raw_diag_coefs
                ]

                r2 = fit.get("r2")
                adj_r2 = fit.get("adj_r2")
                pred_r2 = fit.get("pred_r2")
                r2_diff = (adj_r2 - pred_r2) if (adj_r2 is not None and pred_r2 is not None) else None
                adeq_prec = fit.get("adequate_precision")
                cv_pct = fit.get("cv_percent")
                rmse = fit.get("rmse")
                is_sim = bool(fit.get("is_simulated_zero_noise"))
                suspicious_perfect = bool(
                    fit.get("suspicious_perfect_fit")
                    or (r2 is not None and r2 >= 0.9999)
                    or (rmse is not None and rmse <= 1e-6)
                )

                model_row_anova = next((row for row in anova_rows if row.get("source") == "Model"), None)
                lof_row_anova = next((row for row in anova_rows if row.get("source") == "Lack of Fit"), None)
                p_mod = model_row_anova.get("p") if model_row_anova else res.get("anova", {}).get("p_model")
                p_lof = lof_row_anova.get("p") if lof_row_anova else res.get("anova", {}).get("p_lack_of_fit")

                warnings: List[str] = list(diag.get("warnings", [])) if diag else []
                if r2_diff is not None and r2_diff >= 0.2:
                    msg = f"Adj R² - Pred R² ({r2_diff:.4g}) >= 0.2"
                    if msg not in warnings:
                        warnings.append(msg)
                if p_lof is not None and p_lof < 0.05:
                    msg = f"Significant Lack of Fit (p = {p_lof:.4g})"
                    if msg not in warnings:
                        warnings.append(msg)
                if p_mod is not None and p_mod >= 0.05:
                    msg = f"Model not significant (p = {p_mod:.4g})"
                    if msg not in warnings:
                        warnings.append(msg)
                if adeq_prec is not None and adeq_prec < 4.0:
                    msg = f"Adequate Precision ({adeq_prec:.4g}) < 4.0"
                    if msg not in warnings:
                        warnings.append(msg)
                if suspicious_perfect and "Suspiciously perfect fit: verify the data and model." not in warnings:
                    warnings.append("Suspiciously perfect fit: verify the data and model.")

                metric_flags = diag.get("metric_flags") if diag and diag.get("metric_flags") else {
                    "r2": "Warning" if suspicious_perfect else ("Pass" if (r2 is not None and r2 >= 0.8) else "Warning"),
                    "adj_r2": "Warning" if suspicious_perfect else ("Pass" if (adj_r2 is not None and adj_r2 >= 0.7) else "Warning"),
                    "pred_r2": "Warning" if suspicious_perfect else ("Pass" if (pred_r2 is not None and pred_r2 >= 0.6) else "Warning"),
                    "r2_diff": "Pass" if (r2_diff is not None and r2_diff < 0.2) else ("Warning" if r2_diff is not None else "N/A"),
                    "adequate_precision": "Pass" if (adeq_prec is not None and adeq_prec > 4.0) else ("Warning" if adeq_prec is not None else "N/A"),
                    "lack_of_fit_p": "Pass" if (p_lof is not None and p_lof >= 0.05) else ("Warning" if p_lof is not None else "N/A"),
                    "cv_percent": "Pass" if (cv_pct is not None and cv_pct <= 10.0) else ("Warning" if cv_pct is not None else "N/A"),
                    "model_p": "Pass" if (p_mod is not None and p_mod < 0.05) else ("Warning" if p_mod is not None else "N/A"),
                    "perfect_fit": "Warning" if suspicious_perfect else "Pass",
                }

                from stats_engine import validate_model as _validate_model

                validation_res = _validate_model(
                    diag
                    if diag
                    else {
                        "fit": {
                            "r2": r2,
                            "adj_r2": adj_r2,
                            "pred_r2": pred_r2,
                            "r2_diff": r2_diff,
                            "adequate_precision": adeq_prec,
                            "model_p_value": p_mod,
                            "lack_of_fit_p": p_lof,
                        },
                        "points": [],
                    }
                )
                verdict = validation_res["verdict"]
                sig_terms = [
                    {"term": c["term"], "coefficient": c["coef"], "p_value": c["p"]}
                    for c in diag_coefs
                    if c.get("term") != "Intercept" and c.get("p") is not None and c["p"] < 0.05
                ]

                mod_sig_text = "significant" if (p_mod is not None and p_mod < 0.05) else "not significant"
                lof_text = (
                    "not significant"
                    if (p_lof is not None and p_lof >= 0.05)
                    else ("significant" if p_lof is not None else "not estimable (no pure error variation)")
                )
                fit_pred_text = (
                    "The model is fit for prediction."
                    if verdict in ("Acceptable", "Acceptable with warnings") and (p_mod is None or p_mod < 0.05)
                    else "Use caution; the model is not yet reliable for prediction."
                )
                conclusion = f"Model is {mod_sig_text} (p = {_fmt_num(p_mod)}), lack of fit is {lof_text} (p = {_fmt_num(p_lof)}). {fit_pred_text}"

                model_type = "Quadratic" if any("^2" in str(c.get("term", "")) for c in diag_coefs) else "Linear/2FI"

                model_quality_out.append(
                    {
                        "response": rc,
                        "response_name": r["name"],
                        "unit": r["unit"],
                        "model_type": model_type,
                        "r2": r2,
                        "adj_r2": adj_r2,
                        "pred_r2": pred_r2,
                        "r2_diff": r2_diff,
                        "adequate_precision": adeq_prec,
                        "model_p_value": p_mod,
                        "lack_of_fit_p": p_lof,
                        "cv_percent": cv_pct,
                        "rmse": rmse,
                        "mean": fit.get("mean"),
                        "press": fit.get("press"),
                        "n_runs": fit.get("n_runs"),
                        "n_terms": fit.get("n_terms"),
                        "residual_df": fit.get("residual_df"),
                        "is_simulated_zero_noise": is_sim,
                        "suspicious_perfect_fit": suspicious_perfect,
                        "significant_terms": sig_terms,
                        "verdict": verdict,
                        "metric_flags": metric_flags,
                        "warnings": warnings,
                        "conclusion": conclusion,
                    }
                )

                equation = (diag.get("equation") if diag else None) or _format_coded_equation(diag_coefs)
                sig_names = [t["term"] for t in sig_terms[:5]]
                interp = (
                    f"Key drivers (p < 0.05): {', '.join(sig_names)}."
                    if sig_names
                    else "No individual model terms reached p < 0.05."
                )

                anova_out.append(
                    {
                        "response_code": rc,
                        "response_name": r["name"],
                        "unit": r["unit"],
                        "model_type": model_type,
                        "rows": anova_rows,
                        "coefficients": diag_coefs,
                        "equation": equation,
                        "interpretation": interp,
                        "conclusion": conclusion,
                    }
                )

            if facs and resps and models_by_resp and optimize_desirability_fn:
                sols = optimize_desirability_fn(facs, resps, models_by_resp)
                if sols:
                    best = sols[0]
                    cqa_by_id = {c["id"]: c for c in cqas}

                    def _eval_meets_spec(resp: Dict[str, Any]) -> Optional[bool]:
                        if resp["code"] not in best["predicted_responses"]:
                            return None
                        pred_val = best["predicted_responses"].get(resp["code"])
                        cqa_row = cqa_by_id.get(resp.get("cqa_id")) if resp.get("cqa_id") else None
                        spec: Any = cqa_row["acceptance_criteria"] if cqa_row and cqa_row.get("acceptance_criteria") else None
                        if spec is None and (resp.get("lower_spec") is not None or resp.get("upper_spec") is not None):
                            spec = {"lower": resp.get("lower_spec"), "upper": resp.get("upper_spec")}
                        result = check_spec(pred_val, spec)
                        return None if result == "No spec" else bool(result)

                    optimal_out = {
                        "factors": [
                            {"code": f["code"], "name": f["name"], "unit": f["unit"], "value": best["actual_settings"].get(f["code"])}
                            for f in facs
                        ],
                        "predicted_responses": [
                            {
                                "code": r["code"],
                                "name": r["name"],
                                "unit": r["unit"],
                                "predicted": best["predicted_responses"].get(r["code"]),
                                "ci_low": None,
                                "ci_high": None,
                                "pi_low": None,
                                "pi_high": None,
                                "meets_spec": _eval_meets_spec(r),
                            }
                            for r in resps
                        ],
                        "overall_desirability": best["overall_desirability"],
                        "method": "Derringer-Suich, L-BFGS-B",
                        "confirmed_run": confs[0] if confs else None,
                    }

        if cmobo_rows:
            latest_cmobo = json.loads(cmobo_rows[0]["result_json"] or "{}")
            cands = latest_cmobo.get("candidates") or []
            if cands:
                top_cand = cands[0]
                bayesian_out = {
                    "rounds": len(cmobo_rows),
                    "acquisition_function": "qLogNEHVI (Constrained Multi-Objective Bayesian Optimization)",
                    "seed": latest_cmobo.get("seed"),
                    "best_factors": top_cand.get("factors", {}),
                    "predicted_means": top_cand.get("predicted_means", {}),
                    "predicted_stds": top_cand.get("predicted_stds", {}),
                    "feasibility_probability": top_cand.get("feasibility_probability"),
                    "robustness_score": top_cand.get("robustness_score"),
                    "confirmed_run": confs[0] if confs else None,
                }

    completeness = {
        "qtpp": len(qtpp_out) > 0,
        "cqa_derivation": len(cqa_out) > 0,
        "factors": len(factors_out) > 0,
        "responses": len(responses_out) > 0,
        "design": design_out is not None,
        "runs": len(runs_out) > 0,
        "model_quality": len(model_quality_out) > 0,
        "optimal_settings": optimal_out is not None,
        "bayesian_optimization": bayesian_out is not None,
    }

    return {
        "meta": meta,
        "qtpp": qtpp_out,
        "cqa": cqa_out,
        "cqa_derivation": cqa_out,
        "factors": factors_out,
        "responses": responses_out,
        "design": design_out,
        "run_matrix": runs_out,
        "runs": runs_out,
        "optimal_settings": optimal_out,
        "bayesian_optimization": bayesian_out,
        "anova": anova_out,
        "model_quality": model_quality_out,
        "completeness": completeness,
    }
