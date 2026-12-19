"""Live frame sources: the Mac camera, a network stream, or a recording replayed in real time.

Every source yields `Frame`s at about `sample_fps`. Live captures always hand
out the newest frame and drop older ones, so processing never lags behind.
"""

from __future__ import annotations

import os
import threading
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Protocol

import cv2

from spyderweb.sources.video import sample_frames
from spyderweb.types import Frame


def without_login(url: str) -> str:
    """The stream URL with any username:password removed (safe for logs and the UI)."""
    scheme, sep, rest = url.partition("://")
    if not sep or "@" not in rest.split("/", 1)[0]:
        return url
    return f"{scheme}://{rest.split('@', 1)[1]}"


class LiveSource(Protocol):
    source_id: str

    def frames(self) -> Iterator[Frame]: ...

    def close(self) -> None: ...


class ReplaySource:
    """A recorded video played as if it were live (shown as REPLAY in the UI)."""

    def __init__(
        self, path: Path, sample_fps: float, realtime: bool = True, source_id: str | None = None
    ):
        self.path = path
        self.sample_fps = sample_fps
        self.realtime = realtime
        self.source_id = source_id or path.name
        self._stopped = False

    def frames(self) -> Iterator[Frame]:
        started = time.monotonic()
        for frame in sample_frames(self.path, self.sample_fps, self.source_id):
            if self._stopped:
                return
            if self.realtime:
                delay = frame.timestamp_s - (time.monotonic() - started)
                if delay > 0:
                    time.sleep(delay)
            yield frame

    def close(self) -> None:
        self._stopped = True


class CaptureSource:
    """A camera (device index, e.g. 0 for the Mac camera) or a stream URL (RTSP/HTTP).

    A background thread keeps only the latest frame; `frames()` samples it at
    `sample_fps`, so slow processing drops frames instead of building a backlog.
    """

    def __init__(self, target: int | str, sample_fps: float, source_id: str | None = None):
        self.target = target
        self.sample_fps = sample_fps
        self.source_id = source_id or (
            f"CAM-{target}" if isinstance(target, int) else without_login(target)
        )
        if isinstance(target, str) and target.startswith("rtsp://"):
            # RTSP over TCP: UDP drops packets on Wi-Fi and smears the picture.
            os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")
            self._capture = cv2.VideoCapture(target, cv2.CAP_FFMPEG)
        else:
            self._capture = cv2.VideoCapture(target)
        if not self._capture.isOpened():
            if isinstance(target, str):
                raise ValueError(
                    f"Could not open stream {without_login(target)!r}. Check the address, "
                    "the camera's username and password, and that it is on the same network."
                )
            raise ValueError(
                f"Could not open camera {target!r}. On macOS, allow camera access "
                "for your terminal in System Settings → Privacy & Security → Camera."
            )
        self._latest = None
        self._lock = threading.Lock()
        self._running = True
        self._reader = threading.Thread(target=self._read_loop, daemon=True)
        self._reader.start()

    def _read_loop(self) -> None:
        while self._running:
            ok, image = self._capture.read()
            if not ok:
                time.sleep(0.05)
                continue
            with self._lock:
                self._latest = image

    def frames(self) -> Iterator[Frame]:
        interval = 1.0 / self.sample_fps
        started = time.monotonic()
        index = 0
        while self._running:
            tick = time.monotonic()
            with self._lock:
                image = self._latest
            if image is not None:
                yield Frame(self.source_id, index, tick - started, image)
                index += 1
            time.sleep(max(0.0, interval - (time.monotonic() - tick)))

    def close(self) -> None:
        self._running = False
        self._reader.join(timeout=1)
        self._capture.release()


def open_source(
    spec: str, sample_fps: float, realtime: bool = True, source_id: str | None = None
) -> LiveSource:
    """'mac' → built-in camera; a digit → camera index; a URL → stream; else a video file.

    `source_id` names the camera in alerts (e.g. CAM-01); defaults depend on the source.
    """
    if spec == "mac":  # the laptop's own camera, even if a virtual camera (OBS) is index 0
        from spyderweb.sources.devices import built_in_camera_index

        return CaptureSource(built_in_camera_index(), sample_fps, source_id=source_id or "MAC-CAM")
    if spec.isdigit():
        return CaptureSource(int(spec), sample_fps, source_id)
    if "://" in spec:
        return CaptureSource(spec, sample_fps, source_id)
    path = Path(spec)
    if not path.exists():
        raise ValueError(f"No such video file: {spec}")
    return ReplaySource(path, sample_fps, realtime, source_id)
