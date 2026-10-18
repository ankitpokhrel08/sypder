"""System status endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Request
from pydantic import BaseModel

from spyderweb import __version__

router = APIRouter(tags=["system"])


class HealthResponse(BaseModel):
    status: str
    version: str
    device: str
    model: str
    threshold: float | None
    target_fpir: float


@router.get("/health", response_model=HealthResponse)
def health(request: Request) -> HealthResponse:
    settings = request.app.state.settings
    return HealthResponse(
        status="ok",
        version=__version__,
        device=settings.device,
        model=settings.recognition.model,
        threshold=settings.matching.threshold,
        target_fpir=settings.matching.target_fpir,
    )
