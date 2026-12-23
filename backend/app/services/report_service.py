"""ReportLab PDF report generation and object storage persistence."""

import io
from typing import Any, Dict, List
from uuid import uuid4

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.core.config import get_settings
from app.core.utils import now_iso
from app.services.storage_service import store_uploaded_file


def generate_pdf_report(
    project_name: str,
    version: str,
    study_versions: List[str],
    summary_lines: List[str],
) -> Dict[str, Any]:
    report_id = f"RPT-{uuid4().hex[:10].upper()}"
    generated_at = now_iso()

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    c.setFont("Helvetica-Bold", 14)
    c.drawString(50, 750, f"QbD & DOE Technical Report: {project_name}")
    c.setFont("Helvetica", 10)
    c.drawString(50, 730, f"Report ID: {report_id}   |   Version: {version}   |   Date: {generated_at}")
    c.drawString(50, 712, f"Linked Study/Model Versions: {', '.join(study_versions) or 'N/A'}")

    y = 680
    for line in summary_lines[:30]:
        c.drawString(50, y, line[:95])
        y -= 16
        if y < 60:
            c.showPage()
            y = 750

    c.save()
    pdf_bytes = buf.getvalue()
    storage_path = store_uploaded_file(f"{report_id}.pdf", pdf_bytes, subdir="reports")
    download_url = f"/api/reports/{report_id}/download?path={storage_path}"

    return {
        "report_id": report_id,
        "version": version,
        "generated_at": generated_at,
        "linked_study_versions": study_versions,
        "storage_path": storage_path,
        "download_url": download_url,
    }


def _safe_table(data: List[List[Any]], col_widths=None) -> Table:
    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F1F5F9")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    return tbl


def build_study_final_report_pdf(report_data: Dict[str, Any]) -> bytes:
    """Build a comprehensive multi-section QbD/DOE PDF report from real experiment data."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=0.55 * inch,
        rightMargin=0.55 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
    )
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle(
        "QbDH1", parent=styles["Heading1"], fontSize=15, textColor=colors.HexColor("#0F172A"), spaceAfter=6
    )
    h2 = ParagraphStyle(
        "QbDH2", parent=styles["Heading2"], fontSize=11, textColor=colors.HexColor("#1E3A8A"), spaceBefore=10, spaceAfter=4
    )
    body = ParagraphStyle("QbDBody", parent=styles["Normal"], fontSize=8.5, leading=11.5, textColor=colors.HexColor("#334155"))
    note = ParagraphStyle("QbDNote", parent=styles["Normal"], fontSize=8, leading=11, textColor=colors.HexColor("#475569"))

    study = report_data.get("study", {})
    product = report_data.get("product", {})
    project = report_data.get("project", {})
    qtpps = report_data.get("qtpp", [])
    cqas = report_data.get("cqas", [])
    factors = report_data.get("factors", [])
    responses = report_data.get("responses", [])
    runs = report_data.get("runs", [])
    analyses = report_data.get("analyses", [])
    confirmations = report_data.get("confirmations", [])
    iterations = report_data.get("iterations", [])
    approval = report_data.get("approval", {})
    generated_at = report_data.get("generated_at") or now_iso()
    model_version = report_data.get("model_version") or "N/A"

    story: List[Any] = []
    story.append(Paragraph(f"QbD &amp; DOE Final Development Report: {study.get('name', 'DOE Study')}", h1))
    story.append(
        Paragraph(
            f"Report Generated: {generated_at} &nbsp;|&nbsp; Model Version(s): {model_version} &nbsp;|&nbsp; Study ID: {study.get('id', '—')}",
            note,
        )
    )
    story.append(Spacer(1, 6))
    story.append(
        Paragraph(
            "<b>Scientific Distinction Notice:</b> This report distinguishes <i>Model-Predicted Optimal Settings</i> "
            "(mathematically derived from regression/Bayesian models), <i>Experimentally Tested Settings</i> (DOE &amp; feedback runs), "
            "and <i>Experimentally Confirmed Process Settings</i> (independent confirmation runs). Mathematical optimization alone does "
            "not establish a validated design space or operating range without experimental confirmation.",
            body,
        )
    )

    # 1 & 2. Experiment & API/Project Metadata
    story.append(Paragraph("1. Experiment &amp; API / Project Identification", h2))
    meta_rows = [
        ["Field", "Value", "Field", "Value"],
        ["API / Product", str(product.get("api_name") or product.get("name") or "—"), "Project", str(project.get("name") or "—")],
        ["Project Scale", str(project.get("scale") or "—"), "Study Objective", str(study.get("objective") or "—")],
        ["DOE Design", str(study.get("selected_design") or "—"), "Dataset Locked", "Yes" if study.get("dataset_locked") else "No"],
    ]
    story.append(_safe_table(meta_rows, [1.2 * inch, 2.3 * inch, 1.2 * inch, 2.5 * inch]))

    # 3. QTPP & CQA Information
    story.append(Paragraph("2. QTPP &amp; CQA Configuration", h2))
    if qtpps:
        q_rows = [["QTPP Element", "Target", "Justification"]]
        for q in qtpps[:12]:
            q_rows.append([str(q.get("element", "")), str(q.get("target", "")), str(q.get("justification", ""))[:70]])
        story.append(_safe_table(q_rows, [2.0 * inch, 2.2 * inch, 3.0 * inch]))
        story.append(Spacer(1, 4))
    if cqas:
        c_rows = [["CQA", "Category", "Target / Limits", "Criticality"]]
        for c in cqas[:15]:
            c_rows.append([str(c.get("name", "")), str(c.get("category", "")), str(c.get("limits", c.get("target", ""))), str(c.get("criticality", ""))])
        story.append(_safe_table(c_rows, [2.0 * inch, 1.4 * inch, 2.4 * inch, 1.4 * inch]))

    # 4. DOE Design Information
    story.append(Paragraph("3. DOE Design &amp; Factors", h2))
    if factors:
        f_rows = [["Code", "Factor Name", "Type", "Low", "Center", "High", "Unit"]]
        for f in factors:
            f_rows.append([
                str(f.get("code", "")),
                str(f.get("name", "")),
                str(f.get("factor_type", "")),
                str(f.get("low_level", "—")),
                str(f.get("center_level", "—")),
                str(f.get("high_level", "—")),
                str(f.get("unit", "")),
            ])
        story.append(_safe_table(f_rows, [0.5 * inch, 2.1 * inch, 1.0 * inch, 0.8 * inch, 0.8 * inch, 0.8 * inch, 1.2 * inch]))

    # 5. Experimental Runs & Actual Measurements
    story.append(Paragraph("4. Experimental Runs &amp; Actual Measurements", h2))
    if runs:
        f_codes = [f.get("code") for f in factors]
        r_codes = [r.get("code") for r in responses]
        run_header = ["Run", "Batch", "Status"] + f_codes + r_codes
        run_rows = [run_header]
        for r in runs[:40]:
            act = r.get("actual_values") or {}
            res_v = r.get("response_values") or {}
            row = [str(r.get("run_order", r.get("id", ""))), str(r.get("batch_id") or "—"), str(r.get("run_status") or "—")]
            row += [str(act.get(fc, "—")) for fc in f_codes]
            row += [str(res_v.get(rc, "—")) for rc in r_codes]
            run_rows.append(row)
        story.append(_safe_table(run_rows))

    # 6 & 7. Fitted Model Summaries & Validation
    story.append(Paragraph("5. Fitted Model Summaries &amp; Statistical Validation", h2))
    latest_by_code: Dict[str, Any] = {}
    for a in analyses:
        if a.get("results", {}).get("coefficients"):
            latest_by_code[a.get("response_code")] = a
    if latest_by_code:
        m_rows = [["Response", "Ver", "R²", "Adj R²", "Pred R²", "RMSE", "Validation Status", "Chemist Decision"]]
        for code, a in latest_by_code.items():
            q = a.get("results", {}).get("quality", {})
            v = a.get("results", {}).get("validation", {})
            m_rows.append([
                str(code),
                f"v{a.get('version', 1)}",
                str(q.get("r2", "—")),
                str(q.get("adj_r2", "—")),
                str(q.get("pred_r2", "—")),
                str(q.get("rmse", "—")),
                str(v.get("overall_status", "—")),
                str(a.get("adequacy_decision", "—"))[:28],
            ])
        story.append(_safe_table(m_rows))
    if not get_settings().enable_model_validation_gate:
        story.append(Spacer(1, 4))
        story.append(
            Paragraph(
                "Note: Model validation checks are disabled; experimental values are auto-filled (demo data).",
                note,
            )
        )

    # 8, 9, 10, 11, 12. Final Recommended Settings & Predicted Responses
    story.append(Paragraph("6. Final Recommended Process Settings &amp; Predicted CQAs (Model-Predicted)", h2))
    final_settings = approval.get("actual_settings") or {}
    final_preds = approval.get("predicted_responses") or {}
    if final_settings:
        s_rows = [["Factor", "Recommended Setting (Model-Predicted)", "Unit"]]
        for f in factors:
            fc = f.get("code")
            val = final_settings.get(fc)
            s_rows.append([str(f.get("name", fc)), f"{val:.2f}" if isinstance(val, (int, float)) else str(val or "—"), str(f.get("unit", ""))])
        story.append(_safe_table(s_rows, [2.6 * inch, 2.8 * inch, 1.8 * inch]))
        story.append(Spacer(1, 4))
    if final_preds:
        p_rows = [["Response", "Predicted Value", "Spec Limits", "Compliance"]]
        for r in responses:
            rc = r.get("code")
            val = final_preds.get(rc)
            num = float(val) if val is not None else None
            low = r.get("lower_spec")
            high = r.get("upper_spec")
            spec_str = f"{low if low is not None else '—'} to {high if high is not None else '—'}"
            comp = "—"
            if num is not None:
                if low is not None and num < float(low):
                    comp = "Below Specification"
                elif high is not None and num > float(high):
                    comp = "Above Specification"
                else:
                    comp = "In Specification"
            p_rows.append([str(r.get("name", rc)), f"{num:.2f}" if num is not None else "—", spec_str, comp])
        story.append(_safe_table(p_rows, [2.2 * inch, 1.5 * inch, 1.8 * inch, 1.7 * inch]))
    story.append(
        Paragraph(
            f"Algorithm: {approval.get('algorithm', '—')} &nbsp;|&nbsp; Iteration: {approval.get('iteration_number', '—')} "
            f"&nbsp;|&nbsp; Overall Desirability: {approval.get('desirability', '—')}",
            note,
        )
    )

    # 13. Complete Optimization Iteration History
    story.append(Paragraph("7. Optimization Iteration History", h2))
    if iterations:
        it_rows = [["Iter", "Algorithm", "Status", "Data Updated", "Model Ver", "Chemist Feedback / Notes"]]
        for it in iterations:
            it_rows.append([
                str(it.get("iteration", "")),
                str(it.get("engine", "")),
                str(it.get("status", "")),
                "Yes" if it.get("modelUpdated") else "No",
                str(it.get("modelVersion", "—")),
                str((it.get("feedbackReason") or it.get("modelNote") or ""))[:65],
            ])
        story.append(_safe_table(it_rows, [0.45 * inch, 1.1 * inch, 0.85 * inch, 0.85 * inch, 1.0 * inch, 2.95 * inch]))
    else:
        story.append(Paragraph("No optimization iterations recorded.", note))

    # 14 & 15. Actual vs Predicted & Experimental Confirmation Results
    story.append(Paragraph("8. Experimental Confirmation &amp; Actual vs. Predicted Results", h2))
    if confirmations:
        cf_rows = [["Batch ID", "Date", "Actual Responses", "Predicted Responses", "Status"]]
        for cf in confirmations:
            cf_rows.append([
                str(cf.get("batch_id") or cf.get("id")),
                str(cf.get("created_at") or "—")[:10],
                str(cf.get("actual_responses") or "—")[:45],
                str(cf.get("predicted_responses") or "—")[:45],
                str(cf.get("outcome") or "Recorded"),
            ])
        story.append(_safe_table(cf_rows))
    else:
        story.append(
            Paragraph(
                "No independent experimental confirmation runs recorded yet. Final settings remain model-predicted and require laboratory confirmation.",
                note,
            )
        )

    # 16. Chemist Approval & Comments
    story.append(Paragraph("9. Final Chemist Approval &amp; Sign-Off", h2))
    app_rows = [
        ["Approval Status", str(approval.get("status") or "Pending Final Chemist Approval")],
        ["Approved By", str(approval.get("approved_by") or "—")],
        ["Approval Timestamp", str(approval.get("approved_at") or "—")],
        ["Experimental Confirmation Status", "Confirmed" if confirmations else "Pending Laboratory Confirmation"],
        ["Chemist Comments", str(approval.get("comments") or "—")],
    ]
    story.append(_safe_table(app_rows, [2.2 * inch, 5.0 * inch]))

    doc.build(story)
    return buf.getvalue()
