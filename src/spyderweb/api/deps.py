"""Shared request helpers for route modules."""

from __future__ import annotations

import shutil
import tempfile
from pathlib import Path

from fastapi import Header, HTTPException, Request, UploadFile

from spyderweb.api.runtime import Runtime

PHOTO_TYPES = {".jpg", ".jpeg", ".png", ".webp"}
VIDEO_TYPES = {".mp4", ".mov", ".avi", ".mkv"}


def runtime(request: Request) -> Runtime:
    return request.app.state.runtime


def operator(x_operator: str = Header(default="op.unknown")) -> str:
    """Every action is audit-logged under the operator who signed in to the UI."""
    return x_operator.strip() or "op.unknown"


def save_upload(upload: UploadFile, allowed: set[str], folder: Path | None = None) -> Path:
    suffix = Path(upload.filename or "").suffix.lower()
    if suffix not in allowed:
        raise HTTPException(415, f"Unsupported file type {suffix or '(none)'}")
    folder = folder or Path(tempfile.mkdtemp(prefix="spyder-upload-"))
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"{Path(upload.filename).stem[:60]}{suffix}"
    with target.open("wb") as out:
        shutil.copyfileobj(upload.file, out)
    return target


def discard_upload(path: Path) -> None:
    """Delete a temporary upload and its private temp folder."""
    if path.parent.name.startswith("spyder-upload-"):
        shutil.rmtree(path.parent, ignore_errors=True)
    else:
        path.unlink(missing_ok=True)


def not_found(what: str) -> HTTPException:
    return HTTPException(404, f"{what} not found")
