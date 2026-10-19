"""WebSocket of live events: alerts, feed lines, source status, scan progress."""

from __future__ import annotations

import contextlib

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter(tags=["events"])


@router.websocket("/ws")
async def events(socket: WebSocket) -> None:
    await socket.accept()
    bus = socket.app.state.runtime.bus
    queue = bus.subscribe()
    try:
        await socket.send_json({"type": "hello"})
        while True:
            await socket.send_json(await queue.get())
    except WebSocketDisconnect:
        pass
    finally:
        bus.unsubscribe(queue)
        with contextlib.suppress(RuntimeError):
            await socket.close()
