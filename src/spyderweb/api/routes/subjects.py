"""Watchlist subjects, enrolment and reference-photo analysis."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from spyderweb.api.deps import (
    PHOTO_TYPES,
    discard_upload,
    not_found,
    operator,
    runtime,
    save_upload,
)
from spyderweb.api.runtime import Runtime
from spyderweb.enrolment.template import NoFaceError
from spyderweb.storage.db import Subject

router = APIRouter(tags=["subjects"])


def subject_payload(rt: Runtime, subject: Subject) -> dict:
    alerts = [a for a in rt.db.list_alerts() if a.subject_id == subject.id]
    recent = any(a.status != "rejected" for a in alerts)
    return {
        "id": subject.id,
        "name": subject.name,
        "alias": subject.alias,
        "notes": subject.notes,
        "tags": subject.tags,
        "added_by": subject.created_by,
        "added_at": subject.created_at,
        "quality": round(subject.quality, 3),
        "photos": len(subject.photos),
        "alert_count": len(alerts),
        "last_seen": alerts[0].updated_at if alerts else None,
        "status": "seen" if recent else "watching",
        "armed": subject.id in rt.watchlist.armed_ids,
    }


@router.get("/subjects")
def list_subjects(rt: Runtime = Depends(runtime)) -> list[dict]:
    return [subject_payload(rt, s) for s in rt.db.list_subjects()]


@router.get("/subjects/{subject_id}")
def get_subject(subject_id: str, rt: Runtime = Depends(runtime)) -> dict:
    subject = rt.db.get_subject(subject_id)
    if subject is None:
        raise not_found("Subject")
    history = [rt.alert_payload(a) for a in rt.db.list_alerts() if a.subject_id == subject_id]
    return {**subject_payload(rt, subject), "history": history}


@router.get("/subjects/{subject_id}/photo")
def subject_photo(subject_id: str, rt: Runtime = Depends(runtime)) -> FileResponse:
    subject = rt.db.get_subject(subject_id)
    if subject is None or not subject.photos:
        raise not_found("Photo")
    # Subject IDs are reused after a delete, so the browser must revalidate (ETag) every time
    # or it shows the previous person's cached photo.
    return FileResponse(subject.photos[0], headers={"Cache-Control": "no-cache"})


@router.post("/subjects", status_code=201)
def enrol(
    photo: UploadFile = File(...),
    name: str = Form(...),
    alias: str = Form(""),
    notes: str = Form(""),
    tags: str = Form(""),
    rt: Runtime = Depends(runtime),
    op: str = Depends(operator),
) -> dict:
    path = save_upload(photo, PHOTO_TYPES)
    try:
        tag_list = [t.strip() for t in tags.split(",") if t.strip()]
        subject = rt.enrol(path, name.strip(), op, alias.strip(), notes.strip(), tag_list)
    except (NoFaceError, ValueError) as error:
        raise HTTPException(422, str(error)) from error
    finally:
        discard_upload(path)
    return subject_payload(rt, subject)


@router.delete("/subjects/{subject_id}", status_code=204)
def delete_subject(
    subject_id: str, rt: Runtime = Depends(runtime), op: str = Depends(operator)
) -> None:
    if rt.db.get_subject(subject_id) is None:
        raise not_found("Subject")
    rt.delete_subject(subject_id, op)


@router.post("/faces/analyze")
def analyze(photo: UploadFile = File(...), rt: Runtime = Depends(runtime)) -> dict:
    """Detect faces and score photo quality before enrolment (Add Subject, step 2)."""
    path = save_upload(photo, PHOTO_TYPES)
    try:
        return rt.analyze_photo(path)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    finally:
        discard_upload(path)
