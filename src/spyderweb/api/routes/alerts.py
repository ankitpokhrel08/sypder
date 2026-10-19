"""Candidate-match alerts, their evidence, operator decisions, and the activity log."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from spyderweb.api.deps import not_found, operator, runtime
from spyderweb.api.runtime import Runtime
from spyderweb.storage.db import RESOLVED_STATUSES

router = APIRouter(tags=["alerts"])


@router.get("/alerts")
def list_alerts(rt: Runtime = Depends(runtime)) -> list[dict]:
    return [rt.alert_payload(a) for a in rt.db.list_alerts()]


@router.get("/alerts/{alert_id}")
def get_alert(alert_id: str, rt: Runtime = Depends(runtime)) -> dict:
    alert = rt.db.get_alert(alert_id)
    if alert is None:
        raise not_found("Alert")
    return rt.alert_payload(alert)


@router.get("/alerts/{alert_id}/{image}.jpg")
def evidence(
    alert_id: str, image: Literal["face", "frame"], rt: Runtime = Depends(runtime)
) -> FileResponse:
    alert = rt.db.get_alert(alert_id)
    path = Path(alert.evidence_dir) / f"{image}.jpg" if alert else None
    if path is None or not path.exists():
        raise not_found("Evidence")
    return FileResponse(path, media_type="image/jpeg")


class Decision(BaseModel):
    status: Literal["confirmed", "rejected", "escalated"]
    note: str = ""


@router.post("/alerts/{alert_id}/decision")
def decide(
    alert_id: str, body: Decision, rt: Runtime = Depends(runtime), op: str = Depends(operator)
) -> dict:
    alert = rt.db.get_alert(alert_id)
    if alert is None:
        raise not_found("Alert")
    if alert.status in RESOLVED_STATUSES:
        raise HTTPException(409, f"{alert_id} was already {alert.status}")
    return rt.alert_payload(rt.decide_alert(alert_id, body.status, body.note, op))


@router.get("/audit")
def audit(rt: Runtime = Depends(runtime)) -> list[dict]:
    """Read-only activity log, newest first."""
    return [vars(e) for e in rt.db.audit_log()]
