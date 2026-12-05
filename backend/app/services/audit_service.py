"""Audit logging service for create/update/approve actions."""

import json
from typing import Any, List
from sqlalchemy import select

from app.core.utils import now_iso
from app.database.base import get_session
from app.models.user import AuditLog


def record_audit_log(
    actor: str,
    action: str,
    entity_type: str,
    entity_id: Any,
    old_value: Any = None,
    new_value: Any = None,
) -> int:
    session = get_session()
    try:
        entry = AuditLog(
            actor=actor,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id),
            old_value=json.dumps(old_value if old_value is not None else {}),
            new_value=json.dumps(new_value if new_value is not None else {}),
            created_at=now_iso(),
        )
        session.add(entry)
        session.commit()
        session.refresh(entry)
        return entry.id
    finally:
        session.close()


def list_audit_logs() -> List[dict]:
    session = get_session()
    try:
        rows = list(session.scalars(select(AuditLog).order_by(AuditLog.id.desc())))
        return [
            {
                "id": r.id,
                "actor": r.actor,
                "action": r.action,
                "entity_type": r.entity_type,
                "entity_id": r.entity_id,
                "old_value": json.loads(r.old_value or "{}"),
                "new_value": json.loads(r.new_value or "{}"),
                "created_at": r.created_at,
            }
            for r in rows
        ]
    finally:
        session.close()
