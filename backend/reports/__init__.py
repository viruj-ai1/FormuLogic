"""Report assembly package for the DoE and QbD Platform."""

from .qbd_report import build_qbd_doe_report_payload, generate_design_rationale

__all__ = ["build_qbd_doe_report_payload", "generate_design_rationale"]
