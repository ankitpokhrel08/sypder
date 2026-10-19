"""FastAPI application factory."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from spyderweb import __version__
from spyderweb.api.routes import alerts, events, live, recordings, subjects, system
from spyderweb.api.runtime import Runtime
from spyderweb.config import Settings, load_settings


def create_app(settings: Settings | None = None, warm_up: bool = True) -> FastAPI:
    settings = settings or load_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        runtime = app.state.runtime
        runtime.bus.bind(asyncio.get_running_loop())
        if warm_up:
            runtime.warm_up()
        yield
        runtime.shutdown()

    app = FastAPI(title="SPYDER API", version=__version__, lifespan=lifespan)
    app.state.settings = settings
    app.state.runtime = Runtime(settings)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.api.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    for module in (system, subjects, recordings, live, alerts, events):
        app.include_router(module.router, prefix="/api")
    return app
