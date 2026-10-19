"""Thread-safe event bus: worker threads publish, WebSocket clients receive.

Live watch and scan jobs run in background threads; FastAPI WebSockets live on
the asyncio loop. `publish()` may be called from any thread.
"""

from __future__ import annotations

import asyncio
import contextlib
from typing import Any


class EventBus:
    def __init__(self) -> None:
        self._loop: asyncio.AbstractEventLoop | None = None
        self._subscribers: set[asyncio.Queue] = set()

    def bind(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def subscribe(self) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue(maxsize=500)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue) -> None:
        self._subscribers.discard(queue)

    def publish(self, event_type: str, /, **payload: Any) -> None:
        """Send `{"type": event_type, **payload}` to every subscriber (any thread)."""
        if self._loop is None or self._loop.is_closed():
            return
        event = {"type": event_type, **payload}
        self._loop.call_soon_threadsafe(self._fan_out, event)

    def _fan_out(self, event: dict) -> None:
        for queue in list(self._subscribers):
            with contextlib.suppress(asyncio.QueueFull):  # a slow client drops events
                queue.put_nowait(event)
