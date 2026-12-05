"""ReportLab PDF report generation and object storage persistence."""

import io
from typing import Any, Dict, List
from uuid import uuid4

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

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
