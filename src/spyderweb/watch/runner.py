"""Live Watch loop (WORKFLOW §2.1).

frame → detect → track → quality gate → embed → compare with armed templates
  · below threshold → discarded, nothing stored
  · at/above threshold → alert raised or updated, evidence saved, audit logged
"""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from spyderweb.config import Settings
from spyderweb.perception.engine import DetectedFace, FaceEngine
from spyderweb.retrieval.threshold import threshold_for
from spyderweb.sources.live import LiveSource
from spyderweb.storage.db import Database
from spyderweb.tracking.tracker import IouTracker
from spyderweb.types import Frame
from spyderweb.watch.alerts import AlertEvent, AlertManager, LiveAlert
from spyderweb.watch.evidence import evidence_dir, save_evidence
from spyderweb.watch.watchlist import Watchlist, WatchMatch

SYSTEM_OPERATOR = "system"


@dataclass(frozen=True)
class FaceDecision:
    """What happened to one face in one frame (used to draw the live view)."""

    face: DetectedFace
    track_id: int
    match: WatchMatch | None  # best armed template, whatever the score
    candidate: bool  # at/above threshold → part of an alert

    @property
    def low_quality(self) -> bool:
        return self.face.embedding is None


OnAlert = Callable[[AlertEvent, LiveAlert, Frame, DetectedFace], None]
OnFrame = Callable[[Frame, list[FaceDecision]], None]


@dataclass
class WatchStats:
    frames: int = 0
    faces: int = 0
    faces_rejected: int = 0
    alerts_raised: int = 0


class LiveWatch:
    def __init__(
        self,
        engine: FaceEngine,
        watchlist: Watchlist,
        db: Database,
        settings: Settings,
        on_alert: OnAlert | None = None,
        on_frame: OnFrame | None = None,
        alerts: AlertManager | None = None,
        clock: Callable[[], float] = time.monotonic,
        process_fps: float | None = None,
        on_display: OnFrame | None = None,
    ):
        """Pass `alerts` to keep one alert history (and cooldown) across restarts of a source.

        With `process_fps` and `on_display`, display and recognition are decoupled: every
        frame goes to `on_display` at the source's rate (smooth video) with the latest
        decisions, while a background thread analyses the newest due frame at `process_fps`.
        If analysis is slower than that, frames are skipped for analysis only, never for
        display.
        """
        self.engine = engine
        self.watchlist = watchlist
        self.db = db
        self.threshold = threshold_for(settings, engine.model_name).value
        self.evidence_root: Path = settings.paths.resolve(settings.paths.data_dir) / "evidence"
        self.tracker = IouTracker(settings.scan.track_iou, settings.scan.track_max_gap_s)
        self.alerts = alerts or AlertManager(settings.live.alert_cooldown_s, db.next_alert_number())
        self.clock = clock  # wall clock for cooldowns: replays loop and cameras reconnect
        self.on_alert = on_alert
        self.on_frame = on_frame
        self.on_display = on_display
        self.process_interval_s = 1.0 / process_fps if process_fps else 0.0
        self.stats = WatchStats()
        self._stop = threading.Event()
        self._last_processed_s: float | None = None
        self._last_decisions: list[FaceDecision] = []

    def stop(self) -> None:
        self._stop.set()

    def run(self, source: LiveSource, max_frames: int | None = None) -> WatchStats:
        if self.on_display and self.process_interval_s:
            return self._run_smooth(source)
        try:
            for frame in source.frames():
                if self._stop.is_set():
                    break
                if self._due(frame):
                    self.process(frame)
                if max_frames is not None and self.stats.frames >= max_frames:
                    break
        finally:
            source.close()
        return self.stats

    def _run_smooth(self, source: LiveSource) -> WatchStats:
        """Show every frame; analyse the newest due frame in a background thread."""
        ready = threading.Condition()
        pending: list[Frame] = []  # at most one: the newest frame waiting for analysis
        finished = False

        def analyse() -> None:
            while True:
                with ready:
                    ready.wait_for(lambda: pending or finished)
                    if not pending:
                        return
                    frame = pending.pop()
                self.process(frame)

        worker = threading.Thread(target=analyse, daemon=True)
        worker.start()
        try:
            for frame in source.frames():
                if self._stop.is_set():
                    break
                if self._due(frame):
                    self._last_processed_s = frame.timestamp_s
                    with ready:
                        pending[:] = [frame]  # replaces a frame the analyser has not reached
                        ready.notify()
                self.on_display(frame, self._last_decisions)
        finally:
            with ready:
                finished = True
                pending.clear()
                ready.notify()
            worker.join(timeout=5)
            source.close()
        return self.stats

    def _due(self, frame: Frame) -> bool:
        """Whether this frame should be analysed at `process_fps` (always, if unset)."""
        last = self._last_processed_s
        # Small tolerance so frame-time jitter does not skip a whole interval.
        return last is None or frame.timestamp_s - last >= self.process_interval_s * 0.95

    def process(self, frame: Frame) -> list[FaceDecision]:
        self._last_processed_s = frame.timestamp_s
        faces = self.engine.analyze(frame.image)
        track_ids = self.tracker.update([f.bbox for f in faces], frame.timestamp_s)
        self.stats.frames += 1
        self.stats.faces += len(faces)
        decisions = []

        for face, track_id in zip(faces, track_ids, strict=True):
            if face.embedding is None:
                self.stats.faces_rejected += 1
                decisions.append(FaceDecision(face, track_id, None, False))
                continue
            match = self.watchlist.best_match(face.embedding)
            candidate = match is not None and match.score >= self.threshold
            decisions.append(FaceDecision(face, track_id, match, candidate))
            if not candidate:
                continue  # not a candidate: discard, store nothing
            event, alert = self.alerts.observe(
                match.template_id,
                frame.source_id,
                track_id,
                self.clock(),
                match.score,
                face.quality,
                frame.index,
            )
            self._record(event, alert, frame, face)

        self._last_decisions = decisions
        if self.on_frame:
            self.on_frame(frame, decisions)
        return decisions

    def _record(
        self, event: AlertEvent | None, alert: LiveAlert, frame: Frame, face: DetectedFace
    ) -> None:
        """Keep the alert row current on every sighting; rewrite evidence only when it improved."""
        if event is None:
            folder = evidence_dir(self.evidence_root, alert.alert_id)
        else:
            folder = save_evidence(self.evidence_root, alert.alert_id, frame.image, face.bbox)
        self.db.upsert_alert(alert, folder)
        if event is AlertEvent.RAISED:
            self.stats.alerts_raised += 1
            self.db.log(
                SYSTEM_OPERATOR,
                "Alert",
                alert.subject_id,
                f"{alert.alert_id} raised · {alert.source_id} · {alert.best_score:.2f}",
            )
        if event is not None and self.on_alert:
            self.on_alert(event, alert, frame, face)
