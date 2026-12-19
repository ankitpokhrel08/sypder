"""Live sources (camera wall), MJPEG video, and quick scan."""

from __future__ import annotations

import asyncio
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, Response, StreamingResponse
from pydantic import BaseModel

from spyderweb.api.deps import (
    PHOTO_TYPES,
    discard_upload,
    not_found,
    operator,
    runtime,
    save_upload,
)
from spyderweb.api.runtime import QuickScan, Runtime
from spyderweb.enrolment.template import NoFaceError
from spyderweb.sources.live import without_login

router = APIRouter(tags=["live"])
STREAM_INTERVAL_S = 0.04  # up to 25 fps to the browser (only new frames are sent)
BOUNDARY = "frame"


class SourceRequest(BaseModel):
    kind: Literal["replay", "live", "network"]
    target: str  # recording id (replay), camera index or "mac" (live), URL (network)
    name: str = ""


@router.get("/cameras")
def cameras() -> list[dict]:
    """Local cameras by name, with the built-in one marked (virtual cameras flagged)."""
    from spyderweb.sources.devices import built_in_camera_index, list_cameras

    devices = list_cameras()
    built_in = built_in_camera_index(devices)
    return [
        {"index": d.index, "name": d.name, "virtual": d.is_virtual, "built_in": d.index == built_in}
        for d in devices
    ]


@router.get("/sources")
def list_sources(rt: Runtime = Depends(runtime)) -> list[dict]:
    return [rt.source_payload(s) for s in rt.sources.values()]


@router.post("/sources", status_code=201)
def add_source(
    body: SourceRequest, rt: Runtime = Depends(runtime), op: str = Depends(operator)
) -> dict:
    spec = body.target
    if body.kind == "replay":
        recording = rt.db.get_recording(body.target)
        if recording is None:
            raise not_found("Recording")
        spec = recording.path
        name = body.name or recording.name
    else:
        name = body.name or ("Laptop camera" if body.kind == "live" else without_login(body.target))
    state = rt.add_source(body.kind, spec, name)
    rt.db.log(op, "Add source", "—", f"{state.id} · {state.name}")
    return rt.source_payload(state)


@router.delete("/sources/{source_id}", status_code=204)
def remove_source(
    source_id: str, rt: Runtime = Depends(runtime), op: str = Depends(operator)
) -> None:
    if source_id not in rt.sources:
        raise not_found("Source")
    rt.remove_source(source_id)
    rt.db.log(op, "Remove source", "—", source_id)


@router.post("/sources/{source_id}/stop")
def stop_source(
    source_id: str, rt: Runtime = Depends(runtime), op: str = Depends(operator)
) -> dict:
    """Stop the feed but keep the tile: replays offer "play again", cameras "reconnect"."""
    if source_id not in rt.sources:
        raise not_found("Source")
    state = rt.stop_source(source_id)
    rt.db.log(op, "Stop source", "—", f"{state.id} · {state.name}")
    return rt.source_payload(state)


class OrientationRequest(BaseModel):
    mirror: bool = False
    rotate180: bool = False


@router.post("/sources/{source_id}/orientation")
def orient(source_id: str, body: OrientationRequest, rt: Runtime = Depends(runtime)) -> dict:
    """Flip a feed left-right and/or rotate it 180° (for mirrored or upside-down cameras)."""
    if source_id not in rt.sources:
        raise not_found("Source")
    return rt.source_payload(rt.orient_source(source_id, body.mirror, body.rotate180))


@router.post("/sources/{source_id}/reconnect")
def reconnect(source_id: str, rt: Runtime = Depends(runtime)) -> dict:
    if source_id not in rt.sources:
        raise not_found("Source")
    return rt.source_payload(rt.reconnect_source(source_id))


@router.get("/sources/{source_id}/snapshot.jpg")
def snapshot(source_id: str, rt: Runtime = Depends(runtime)) -> Response:
    state = rt.sources.get(source_id)
    if state is None or not state.latest_jpeg:
        raise not_found("Frame")
    return Response(state.latest_jpeg, media_type="image/jpeg")


@router.get("/sources/{source_id}/stream")
async def stream(
    source_id: str, request: Request, rt: Runtime = Depends(runtime)
) -> StreamingResponse:
    """MJPEG stream of the annotated live view (works directly in an <img> tag).

    Ends when the viewer leaves or the source stops, so idle streams never pile up and
    use up the browser's few connections to the server.
    """
    if source_id not in rt.sources:
        raise not_found("Source")

    def latest_frame() -> bytes | None:
        """The newest JPEG while the source plays; None once it stops or is removed."""
        state = rt.sources.get(source_id)
        return state.latest_jpeg if state and state.status in ("connecting", "online") else None

    async def frames():
        last = b""
        while not rt.closing.is_set() and not await request.is_disconnected():
            jpeg = latest_frame()
            if jpeg is None:
                return
            if jpeg and jpeg is not last:
                last = jpeg
                yield (
                    (
                        f"--{BOUNDARY}\r\nContent-Type: image/jpeg\r\n"
                        f"Content-Length: {len(jpeg)}\r\n\r\n"
                    ).encode()
                    + jpeg
                    + b"\r\n"
                )
            await asyncio.sleep(STREAM_INTERVAL_S)

    return StreamingResponse(frames(), media_type=f"multipart/x-mixed-replace; boundary={BOUNDARY}")


# Quick scan --------------------------------------------------------------------------


def quick_payload(q: QuickScan) -> dict:
    return {
        "id": q.id,
        "quality": round(q.quality, 3),
        "armed_at": q.armed_at,
        "operator": q.operator,
    }


@router.get("/quickscans")
def list_quick_scans(rt: Runtime = Depends(runtime)) -> list[dict]:
    return [quick_payload(q) for q in rt.quick_scans.values()]


@router.post("/quickscans", status_code=201)
def quick_scan(
    photo: UploadFile = File(...), rt: Runtime = Depends(runtime), op: str = Depends(operator)
) -> dict:
    path = save_upload(photo, PHOTO_TYPES)
    try:
        return quick_payload(rt.quick_scan(path, op))
    except (NoFaceError, ValueError) as error:
        raise HTTPException(422, str(error)) from error
    finally:
        discard_upload(path)


@router.get("/quickscans/{qs_id}/photo")
def quick_scan_photo(qs_id: str, rt: Runtime = Depends(runtime)) -> FileResponse:
    quick = rt.quick_scans.get(qs_id)
    if quick is None:
        raise not_found("Quick scan")
    return FileResponse(quick.photo)


@router.delete("/quickscans/{qs_id}", status_code=204)
def discard(qs_id: str, rt: Runtime = Depends(runtime), op: str = Depends(operator)) -> None:
    if qs_id not in rt.quick_scans:
        raise not_found("Quick scan")
    rt.discard_quick_scan(qs_id, op)


@router.post("/quickscans/{qs_id}/save", status_code=201)
def save_as_subject(
    qs_id: str,
    name: str = Form(...),
    alias: str = Form(""),
    notes: str = Form(""),
    tags: str = Form(""),
    rt: Runtime = Depends(runtime),
    op: str = Depends(operator),
) -> dict:
    from spyderweb.api.routes.subjects import subject_payload

    if qs_id not in rt.quick_scans:
        raise not_found("Quick scan")
    tag_list = [t.strip() for t in tags.split(",") if t.strip()]
    subject = rt.save_quick_scan(qs_id, name.strip(), op, alias.strip(), notes.strip(), tag_list)
    return subject_payload(rt, subject)
