"""Saved recordings and retrospective scans."""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

from spyderweb.api.deps import VIDEO_TYPES, not_found, operator, runtime, save_upload
from spyderweb.api.runtime import Runtime
from spyderweb.storage.db import Recording

router = APIRouter(tags=["recordings"])


def recording_payload(r: Recording) -> dict:
    return {
        "id": r.id,
        "name": r.name,
        "camera": r.camera,
        "duration_s": round(r.duration_s, 1),
        "added_at": r.added_at,
        "available": Path(r.path).exists(),
    }


@router.get("/recordings")
def list_recordings(rt: Runtime = Depends(runtime)) -> list[dict]:
    return [recording_payload(r) for r in rt.db.list_recordings()]


@router.post("/recordings", status_code=201)
def upload_recording(
    video: UploadFile = File(...),
    name: str = Form(""),
    camera: str = Form(""),
    rt: Runtime = Depends(runtime),
    op: str = Depends(operator),
) -> dict:
    folder = rt.data_dir / "recordings"
    path = save_upload(video, VIDEO_TYPES, folder)
    try:
        recording = rt.add_recording(path, name or path.stem, camera)
    except ValueError as error:
        path.unlink(missing_ok=True)
        raise HTTPException(422, str(error)) from error
    rt.db.log(op, "Add recording", "—", f"{recording.id} · {recording.name}")
    return recording_payload(recording)


@router.delete("/recordings/{recording_id}", status_code=204)
def delete_recording(
    recording_id: str, rt: Runtime = Depends(runtime), op: str = Depends(operator)
) -> None:
    """Forget a recording (stops its replays; deletes the file only if it was uploaded)."""
    if rt.db.get_recording(recording_id) is None:
        raise not_found("Recording")
    rt.delete_recording(recording_id, op)


class ScanRequest(BaseModel):
    template_id: str = Field(description="Subject ID (SUB-…) or quick-scan ID (QS-…)")
    recording_ids: list[str] = Field(min_length=1)


@router.post("/scans", status_code=202)
def start_scan(
    body: ScanRequest, rt: Runtime = Depends(runtime), op: str = Depends(operator)
) -> dict:
    try:
        job = rt.start_scan(body.template_id, body.recording_ids, op)
    except KeyError as error:
        raise HTTPException(404, f"Unknown subject, quick scan or recording: {error}") from error
    return rt.scan_payload(job)


@router.get("/scans/{scan_id}")
def get_scan(scan_id: str, rt: Runtime = Depends(runtime)) -> dict:
    job = rt.scans.get(scan_id)
    if job is None:
        raise not_found("Scan")
    return rt.scan_payload(job)


@router.get("/scans/{scan_id}/candidates/{rank}/face.jpg")
def candidate_face(scan_id: str, rank: int, rt: Runtime = Depends(runtime)) -> Response:
    job = rt.scans.get(scan_id)
    if job is None or job.result is None:
        raise not_found("Scan result")
    try:
        return Response(rt.candidate_crop(scan_id, rank), media_type="image/jpeg")
    except (KeyError, StopIteration) as error:
        raise not_found("Candidate") from error
