"""System status endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Request
from pydantic import BaseModel

from spyderweb import __version__
from spyderweb.retrieval.threshold import threshold_for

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
        threshold=threshold_for(settings).value,
        target_fpir=settings.matching.target_fpir,
    )
