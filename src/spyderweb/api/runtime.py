"""Everything the API needs while running: models, watchlist, live sources, scan jobs.

One `Runtime` per server. Heavy work (live watch, indexing) runs in background
threads; results reach the browser through the event bus. Face models are shared
by every thread behind one lock (OpenCV's SFace is not thread-safe).
"""

from __future__ import annotations

import json
import shutil
import threading
import time
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field, replace
from datetime import datetime
from pathlib import Path

import cv2

from spyderweb.api.annotate import annotate, to_jpeg
from spyderweb.api.events import EventBus
from spyderweb.config import Settings
from spyderweb.description.attributes import ColourAttributes
from spyderweb.enrolment.service import enrol_subject, template_for
from spyderweb.enrolment.template import build_template
from spyderweb.perception.engine import FaceEngine, load_image
from spyderweb.retrieval.indexing import load_or_index
from spyderweb.retrieval.search import outcome_summary, search_tracks
from spyderweb.retrieval.threshold import ThresholdInfo, threshold_for
from spyderweb.sources.live import LiveSource, open_source
from spyderweb.sources.video import file_fingerprint, video_info
from spyderweb.storage.db import Database, StoredAlert, Subject
from spyderweb.types import Frame, SearchResult, Template
from spyderweb.watch.alerts import AlertEvent, AlertManager, LiveAlert
from spyderweb.watch.runner import FaceDecision, LiveWatch
from spyderweb.watch.watchlist import Watchlist

RECONNECT_S = 3.0
STATS_EVERY_S = 1.0


def now() -> str:
    return datetime.now().isoformat(timespec="seconds")


class LockedEngine:
    """FaceEngine whose inference is serialised across threads."""

    def __init__(self, engine: FaceEngine):
        self._engine = engine
        self._lock = threading.Lock()
        self.model_name = engine.model_name
        self.dim = engine.dim
        self.detector = engine.detector
        self.recognizer = engine.recognizer

    def analyze(self, image, quality_gate=None):
        with self._lock:
            return self._engine.analyze(image, quality_gate)

    def embed_crop(self, crop):
        with self._lock:
            return self._engine.embed_crop(crop)

    def largest_face(self, image):
        with self._lock:
            return self._engine.largest_face(image)


@dataclass
class QuickScan:
    id: str
    template: Template
    photo: Path
    quality: float
    armed_at: str
    operator: str


@dataclass
class SourceState:
    id: str
    name: str
    kind: str  # replay | live | network
    spec: str
    status: str = "connecting"  # connecting | online | offline | ended (replay finished) | stopped
    error: str = ""
    resolution: str = "—"
    fps: float = 0.0
    faces_seen: int = 0
    started_at: str = field(default_factory=now)
    latest_jpeg: bytes = b""
    stop: threading.Event = field(default_factory=threading.Event)
    watch: LiveWatch | None = None
    announced_tracks: set[int] = field(default_factory=set)
    stats_window_start: float = 0.0
    frames_in_window: int = 0
    alerts: AlertManager | None = None  # survives loops and reconnects (keeps the cooldown)
    stopped_by_operator: bool = False  # stopped from the UI but kept on the camera wall
    mirror: bool = False  # flip left-right (applied before detection, so boxes stay readable)
    rotate180: bool = False  # upside-down mount (ceiling CCTV)


class OrientedSource:
    """Wraps a live source and flips each frame as the operator set it (changes apply live)."""

    def __init__(self, inner: LiveSource, state: SourceState):
        self.inner, self.state = inner, state
        self.source_id = inner.source_id

    def frames(self) -> Iterator[Frame]:
        for frame in self.inner.frames():
            code = orientation_code(self.state.mirror, self.state.rotate180)
            yield frame if code is None else replace(frame, image=cv2.flip(frame.image, code))

    def close(self) -> None:
        self.inner.close()


def orientation_code(mirror: bool, rotate180: bool) -> int | None:
    """cv2.flip code: 1 = left-right, -1 = rotate 180°, 0 = both (= upside down only)."""
    if mirror and rotate180:
        return 0
    if rotate180:
        return -1
    return 1 if mirror else None


@dataclass
class ScanJob:
    id: str
    template_id: str
    label: str
    recording_ids: list[str]
    operator: str
    status: str = "queued"  # queued | indexing | searching | done | failed
    progress: float = 0.0
    current: str = ""
    faces_checked: int = 0
    faces_unclear: int = 0
    result: SearchResult | None = None
    error: str = ""
    started_at: str = field(default_factory=now)
    sources: dict[str, Path] = field(default_factory=dict)  # source_id -> video path


class Runtime:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.db = Database(settings.paths.resolve(settings.paths.database))
        self.bus = EventBus()
        self.watchlist = Watchlist()
        self.describer = ColourAttributes()
        self.sources: dict[str, SourceState] = {}
        self.scans: dict[str, ScanJob] = {}
        self.quick_scans: dict[str, QuickScan] = {}
        self._engine: LockedEngine | None = None
        self._engine_lock = threading.Lock()
        self._next_source = 1
        self._alert_lock = threading.Lock()
        self.closing = threading.Event()  # set on shutdown so open streams end
        self._next_alert = self.db.next_alert_number()

    # Paths ------------------------------------------------------------------------

    @property
    def data_dir(self) -> Path:
        return self.settings.paths.resolve(self.settings.paths.data_dir)

    @property
    def evidence_root(self) -> Path:
        return self.data_dir / "evidence"

    # Models and matching ----------------------------------------------------------

    @property
    def engine(self) -> LockedEngine:
        with self._engine_lock:
            if self._engine is None:
                self._engine = LockedEngine(FaceEngine(self.settings))
            return self._engine

    def warm_up(self) -> None:
        """Load models and arm the watchlist in the background at startup."""

        def run() -> None:
            try:
                self.rearm()
                self.bus.publish("system", status="ready")
            except Exception as error:  # noqa: BLE001 — report any load failure to the UI
                self.bus.publish("system", status="error", error=str(error))

        threading.Thread(target=run, daemon=True).start()

    @property
    def threshold(self) -> ThresholdInfo:
        return threshold_for(self.settings)

    def rearm(self) -> None:
        """Arm every subject (and live quick scans) for the current model."""
        engine = self.engine
        self.watchlist.clear()
        for subject in self.db.list_subjects():
            self.watchlist.arm(template_for(subject, engine, self.db, self.settings))
        for quick in self.quick_scans.values():
            self.watchlist.arm(quick.template)

    def update_settings(
        self, model: str | None, target_fpir: float | None, gate: float | None
    ) -> None:
        rec = self.settings.recognition
        changes = {}
        if model and model != rec.model:
            changes["model"] = model
        if gate is not None and gate != rec.quality_gate:
            changes["quality_gate"] = gate
        matching = self.settings.matching
        if target_fpir is not None and target_fpir != matching.target_fpir:
            matching = matching.model_copy(update={"target_fpir": target_fpir})
        self.settings = self.settings.model_copy(
            update={"recognition": rec.model_copy(update=changes), "matching": matching}
        )
        if "model" in changes or "quality_gate" in changes:
            with self._engine_lock:
                self._engine = None
            if "model" in changes:
                for quick in list(self.quick_scans.values()):  # templates belong to the old model
                    self.watchlist.disarm(quick.id)
                    self.quick_scans.pop(quick.id)
            self.rearm()
        self._restart_sources()
        self.bus.publish("settings", **self.settings_payload())

    def settings_payload(self) -> dict:
        info = self.threshold
        return {
            "model": self.settings.recognition.model,
            "target_fpir": self.settings.matching.target_fpir,
            "quality_gate": self.settings.recognition.quality_gate,
            "threshold": info.value,
            "threshold_source": info.source,
            "device": self.settings.device,
        }

    # Subjects -------------------------------------------------------------------------

    def enrol(
        self, photo: Path, name: str, operator: str, alias: str, notes: str, tags: list[str]
    ) -> Subject:
        subject, template = enrol_subject(
            self.engine, self.db, self.settings, [photo], name, operator, alias, notes, tags
        )
        self.watchlist.arm(template)
        self.bus.publish("subject", action="added", id=subject.id)
        return subject

    def delete_subject(self, subject_id: str, operator: str) -> None:
        self.watchlist.disarm(subject_id)
        self.db.delete_subject(subject_id)
        shutil.rmtree(self.data_dir / "subjects" / subject_id, ignore_errors=True)
        self.db.log(operator, "Delete subject", subject_id, "Removed with reference photos")
        self.bus.publish("subject", action="deleted", id=subject_id)

    def analyze_photo(self, photo: Path) -> dict:
        """Faces in a reference photo with a quality breakdown (Add Subject, step 2)."""
        from spyderweb.perception.quality import FULL_SHARPNESS, FULL_SIZE_INTEROCULAR_PX, sharpness

        image = load_image(photo)
        faces = self.engine.detector.detect(image)
        h, w = image.shape[:2]
        result = []
        for f in sorted(faces, key=lambda f: f.area, reverse=True):
            result.append(
                {
                    "bbox": [f.bbox[0] / w, f.bbox[1] / h, f.bbox[2] / w, f.bbox[3] / h],
                    "landmarks": [[x / w, y / h] for x, y in f.landmarks.tolist()],
                    "quality": round(f.quality, 3),
                    "breakdown": {
                        "detection": round(f.det_score, 3),
                        "face_size": round(min(f.interocular_px / FULL_SIZE_INTEROCULAR_PX, 1), 3),
                        "sharpness": round(min(sharpness(f.crop) / FULL_SHARPNESS, 1), 3),
                    },
                }
            )
        return {"width": w, "height": h, "faces": result}

    # Quick scan ---------------------------------------------------------------------

    def quick_scan(self, photo: Path, operator: str) -> QuickScan:
        engine = self.engine
        qs_id = f"QS-{uuid.uuid4().hex[:6].upper()}"
        template, quality = build_template(
            engine, [load_image(photo)], self.settings.recognition.enrolment_views, qs_id,
            engine.model_name,
        )  # fmt: skip
        folder = self.data_dir / "quickscans"
        folder.mkdir(parents=True, exist_ok=True)
        stored = folder / f"{qs_id}{photo.suffix.lower() or '.jpg'}"
        shutil.copyfile(photo, stored)
        quick = QuickScan(qs_id, template, stored, quality, now(), operator)
        self.quick_scans[qs_id] = quick
        self.watchlist.arm(template)
        online = [s.id for s in self.sources.values() if s.status == "online"]
        self.db.log(
            operator,
            "Quick scan",
            "(unsaved photo)",
            f"Live watch armed · {', '.join(online) or 'no live sources'}",
        )
        self.bus.publish("quickscan", action="armed", id=qs_id)
        return quick

    def discard_quick_scan(self, qs_id: str, operator: str) -> None:
        quick = self.quick_scans.pop(qs_id, None)
        if quick is None:
            return
        self.watchlist.disarm(qs_id)
        quick.photo.unlink(missing_ok=True)
        self.db.log(
            operator, "Quick scan", "(unsaved photo)", f"{qs_id} discarded · live watch disarmed"
        )
        self.bus.publish("quickscan", action="discarded", id=qs_id)

    def save_quick_scan(
        self, qs_id: str, name: str, operator: str, alias: str, notes: str, tags: list[str]
    ) -> Subject:
        quick = self.quick_scans[qs_id]
        subject = self.enrol(quick.photo, name, operator, alias, notes, tags)
        self.discard_quick_scan(qs_id, operator)
        return subject

    # Recordings and retrospective scans ---------------------------------------------

    def add_recording(self, path: Path, name: str, camera: str):
        info = video_info(path)
        return self.db.add_recording(path, name, camera, info.duration_s)

    def delete_recording(self, recording_id: str, operator: str) -> None:
        """Forget a recording: stop its replays, drop its face indexes, delete our copy.

        Only videos uploaded through the UI (copied into data/recordings) are deleted from
        disk; a file registered from elsewhere (CLI add-recording) is left untouched.
        """
        recording = self.db.get_recording(recording_id)
        if recording is None:
            raise KeyError(recording_id)
        path = Path(recording.path)
        for source_id, state in list(self.sources.items()):
            if state.kind == "replay" and Path(state.spec) == path:
                self.remove_source(source_id)
        if path.exists():
            cache_dir = self.settings.paths.resolve(self.settings.paths.index_cache_dir)
            for index in cache_dir.glob(f"{file_fingerprint(path)}_*"):
                shutil.rmtree(index, ignore_errors=True)
            if path.parent.resolve() == (self.data_dir / "recordings").resolve():
                path.unlink(missing_ok=True)
        self.db.delete_recording(recording_id)
        self.db.log(operator, "Delete recording", "—", f"{recording.id} · {recording.name}")

    def template_by_id(self, template_id: str) -> tuple[Template, str]:
        if template_id in self.quick_scans:
            return self.quick_scans[template_id].template, "(unsaved photo)"
        subject = self.db.get_subject(template_id)
        if subject is None:
            raise KeyError(template_id)
        return template_for(
            subject, self.engine, self.db, self.settings
        ), f"{subject.id} · {subject.name}"

    def start_scan(self, template_id: str, recording_ids: list[str], operator: str) -> ScanJob:
        recordings = [self.db.get_recording(r) for r in recording_ids]
        if not recordings or any(r is None for r in recordings):
            raise KeyError("unknown recording")
        _, label = self.template_by_id(template_id)
        job = ScanJob(uuid.uuid4().hex[:10], template_id, label, recording_ids, operator)
        job.sources = {Path(r.path).name: Path(r.path) for r in recordings}
        self.scans[job.id] = job
        threading.Thread(target=self._run_scan, args=(job,), daemon=True).start()
        return job

    def _run_scan(self, job: ScanJob) -> None:
        try:
            template, _ = self.template_by_id(job.template_id)
            indexes = []
            paths = list(job.sources.values())
            last = 0.0
            for i, path in enumerate(paths):
                job.status, job.current = "indexing", path.name

                def progress(fraction: float, i=i) -> None:
                    nonlocal last
                    job.progress = (i + fraction) / len(paths)
                    if time.monotonic() - last > 0.3:
                        last = time.monotonic()
                        self.bus.publish("scan", **self.scan_payload(job))

                index, stats = load_or_index(self.engine, path, self.settings, progress)
                job.faces_checked += len(index)
                job.faces_unclear += stats.faces_rejected
                indexes.append(index)
            job.status = "searching"
            info = self.threshold
            job.result = search_tracks(
                indexes, template, info.value, self.settings.matching.top_r,
                self.settings.matching.target_fpir,
            )  # fmt: skip
            job.status, job.progress = "done", 1.0
            result = job.result
            outcome = outcome_summary(result)
            names = ", ".join(p.name for p in paths)
            self.db.log(job.operator, "Search", job.template_id, f"{names} · {outcome}")
        except Exception as error:  # noqa: BLE001 — surface any failure to the UI
            job.status, job.error = "failed", str(error)
        self.bus.publish("scan", **self.scan_payload(job))

    def scan_payload(self, job: ScanJob) -> dict:
        result = job.result
        payload = {
            "id": job.id,
            "template_id": job.template_id,
            "label": job.label,
            "recording_ids": job.recording_ids,
            "status": job.status,
            "progress": round(job.progress, 3),
            "current": job.current,
            "faces_checked": job.faces_checked,
            "faces_unclear": job.faces_unclear,
            "error": job.error,
            "result": None,
        }
        if result is not None:
            durations = {name: video_info(path).duration_s for name, path in job.sources.items()}
            payload["result"] = {
                "threshold": result.threshold,
                "target_fpir": result.target_fpir,
                "faces_searched": result.faces_searched,
                "best_score": result.best_score,
                "candidates": [
                    {
                        "rank": c.rank,
                        "score": round(c.score, 4),
                        "quality": round(c.quality, 3),
                        "video": c.source_id,
                        "time_s": round(c.best_timestamp_s, 2),
                        "position": round(
                            c.best_timestamp_s / max(durations.get(c.source_id, 1), 1e-6), 4
                        ),
                        "track_id": c.track_id,
                    }
                    for c in result.candidates
                ],
            }
        return payload

    def candidate_crop(self, job_id: str, rank: int) -> bytes:
        import cv2

        job = self.scans[job_id]
        candidate = next(c for c in job.result.candidates if c.rank == rank)
        capture = cv2.VideoCapture(str(job.sources[candidate.source_id]))
        capture.set(cv2.CAP_PROP_POS_FRAMES, candidate.best_frame_index)
        ok, frame = capture.read()
        capture.release()
        if not ok:
            raise KeyError("frame not readable")
        x1, y1, x2, y2 = candidate.bbox
        mx, my = (x2 - x1) // 2, (y2 - y1) // 2
        crop = frame[max(0, y1 - my) : y2 + my, max(0, x1 - mx) : x2 + mx]
        return to_jpeg(crop, max_width=320)

    # Live sources ---------------------------------------------------------------------

    def add_source(self, kind: str, spec: str, name: str) -> SourceState:
        source_id = f"CAM-{self._next_source:02d}" if kind != "live" else "LAPTOP-CAM"
        if source_id in self.sources:
            source_id = f"{source_id}-{self._next_source}"
        self._next_source += 1
        state = SourceState(source_id, name or source_id, kind, spec)
        self.sources[source_id] = state
        threading.Thread(target=self._run_source, args=(state,), daemon=True).start()
        return state

    def remove_source(self, source_id: str) -> None:
        state = self.sources.pop(source_id, None)
        if state:
            state.stop.set()
            if state.watch:
                state.watch.stop()
            self.bus.publish("source", **self.source_payload(state, status="stopped"))

    def stop_source(self, source_id: str) -> SourceState:
        """Stop the feed but keep the source: a replay can play again, a camera reconnect."""
        state = self.sources[source_id]
        state.stopped_by_operator = True
        state.stop.set()
        if state.watch:
            state.watch.stop()
        self._set_stopped_status(state)
        return state

    def _set_stopped_status(self, state: SourceState) -> None:
        if state.kind == "replay":
            self._set_status(state, "ended")
        else:
            self._set_status(state, "offline", "stopped by operator")

    def reconnect_source(self, source_id: str) -> SourceState:
        old = self.sources[source_id]
        self.remove_source(source_id)
        state = SourceState(old.id, old.name, old.kind, old.spec)
        state.mirror, state.rotate180 = old.mirror, old.rotate180  # keep the operator's flip
        self.sources[old.id] = state
        threading.Thread(target=self._run_source, args=(state,), daemon=True).start()
        return state

    def orient_source(self, source_id: str, mirror: bool, rotate180: bool) -> SourceState:
        state = self.sources[source_id]
        state.mirror, state.rotate180 = mirror, rotate180
        self.bus.publish("source", **self.source_payload(state))
        return state

    def _restart_sources(self) -> None:
        for source_id in list(self.sources):
            self.reconnect_source(source_id)

    def _set_status(self, state: SourceState, status: str, error: str = "") -> None:
        state.status, state.error = status, error
        self.bus.publish("source", **self.source_payload(state))

    def _run_source(self, state: SourceState) -> None:
        # Frames arrive at the display rate (smooth video); recognition runs at sample_fps.
        live_cfg = self.settings.live
        fps = max(live_cfg.display_fps, live_cfg.sample_fps)
        while not state.stop.is_set():
            try:
                live = open_source(state.spec, fps, realtime=True, source_id=state.id)
            except ValueError as error:
                self._set_status(state, "offline", str(error))
                if state.kind == "replay":  # a missing file will not come back
                    return
                state.stop.wait(RECONNECT_S)
                continue
            if state.stop.is_set():  # stopped while the camera was still opening
                live.close()
                break
            if state.alerts is None:
                state.alerts = AlertManager(
                    self.settings.live.alert_cooldown_s, next_number=self._take_alert_number
                )
            watch = LiveWatch(
                self.engine, self.watchlist, self.db, self.settings,
                on_alert=self._on_alert, on_frame=lambda f, d, s=state: self._on_frame(s, f, d),
                alerts=state.alerts, process_fps=live_cfg.sample_fps,
                on_display=lambda f, d, s=state: self._show(s, f, d),
            )  # fmt: skip
            state.watch = watch
            self._set_status(state, "online")
            watch.run(OrientedSource(live, state))
            if state.stop.is_set():
                break
            if state.kind == "replay":  # a recording plays once; "play again" restarts it
                self._set_status(state, "ended")
                return
            self._set_status(state, "offline", "signal lost")  # cameras and streams reconnect
            state.stop.wait(RECONNECT_S)
        if state.stopped_by_operator and self.sources.get(state.id) is state:
            self._set_stopped_status(state)  # the worker may have reported "online" mid-stop

    def _show(self, state: SourceState, frame: Frame, decisions: list[FaceDecision]) -> None:
        """Update the live tile; between analysed frames the latest boxes are redrawn."""
        state.latest_jpeg = to_jpeg(annotate(frame.image, decisions))

    def _on_frame(self, state: SourceState, frame: Frame, decisions: list[FaceDecision]) -> None:
        """An analysed frame (drawing happens in `_show`, which sees every frame)."""
        h, w = frame.image.shape[:2]
        state.resolution = f"{w}×{h}"
        state.faces_seen += len(decisions)
        state.frames_in_window += 1
        elapsed = time.monotonic() - state.stats_window_start
        if elapsed >= STATS_EVERY_S:
            first_window = state.stats_window_start == 0.0
            state.fps = 0.0 if first_window else round(state.frames_in_window / elapsed, 1)
            state.stats_window_start, state.frames_in_window = time.monotonic(), 0
            self.bus.publish("source", **self.source_payload(state))
        for d in decisions:  # one feed line per new person in view
            if d.track_id in state.announced_tracks:
                continue
            state.announced_tracks.add(d.track_id)
            if d.candidate:
                message, kind = (
                    f"face #{d.track_id} · CANDIDATE MATCH · {d.match.template_id}",
                    "candidate",
                )
            elif d.low_quality:
                message, kind = f"face #{d.track_id} · low quality — skipped", "low"
            else:
                message, kind = f"face #{d.track_id} · no match", "none"
            self.bus.publish("feed", time=now()[11:], camera=state.id, message=message, kind=kind)

    def _on_alert(self, event: AlertEvent, alert: LiveAlert, frame: Frame, face) -> None:
        threshold = self.threshold.value
        attributes = self.describer.describe(frame.image, face.bbox, alert.best_score, threshold)
        folder = self.evidence_root / alert.alert_id
        (folder / "attributes.json").write_text(
            json.dumps([{"label": a.label, "confidence": a.confidence} for a in attributes])
        )
        stored = self.db.get_alert(alert.alert_id)
        if stored:
            self.bus.publish("alert", event=event.value, alert=self.alert_payload(stored))

    # Alerts ---------------------------------------------------------------------------

    def _take_alert_number(self) -> int:
        """One alert-number sequence shared by every source."""
        with self._alert_lock:
            number = self._next_alert
            self._next_alert += 1
            return number

    def alert_payload(self, alert: StoredAlert) -> dict:
        subject = self.db.get_subject(alert.subject_id)
        attributes_file = Path(alert.evidence_dir) / "attributes.json"
        attributes = json.loads(attributes_file.read_text()) if attributes_file.exists() else []
        source = self.sources.get(alert.source_id)
        return {
            "id": alert.id,
            "subject_id": alert.subject_id,
            "subject_name": subject.name if subject else "(unsaved photo)",
            "source_id": alert.source_id,
            "camera_name": source.name if source else alert.source_id,
            "raised_at": alert.raised_at,
            "updated_at": alert.updated_at,
            "similarity": round(alert.best_score, 4),
            "quality": round(alert.best_quality, 3),
            "frames_seen": alert.frames_seen,
            "in_view_s": round(alert.in_view_s, 1),
            "status": alert.status,
            "attributes": attributes,
        }

    def decide_alert(self, alert_id: str, status: str, note: str, operator: str) -> StoredAlert:
        alert = self.db.get_alert(alert_id)
        if alert is None:
            raise KeyError(alert_id)
        self.db.set_alert_status(alert_id, status)
        verbs = {"confirmed": "Confirm", "rejected": "Reject", "escalated": "Escalate"}
        suffix = f" · note: {note.strip()}" if note.strip() else ""
        self.db.log(
            operator, verbs.get(status, status), alert.subject_id, f"{alert_id} {status}{suffix}"
        )
        updated = self.db.get_alert(alert_id)
        self.bus.publish("alert", event="decided", alert=self.alert_payload(updated))
        return updated

    # Lifecycle -------------------------------------------------------------------------

    def source_payload(self, state: SourceState, status: str | None = None) -> dict:
        return {
            "id": state.id,
            "name": state.name,
            "kind": state.kind,
            "status": status or state.status,
            "error": state.error,
            "resolution": state.resolution,
            "fps": state.fps,
            "faces_seen": state.faces_seen,
            "started_at": state.started_at,
            "mirror": state.mirror,
            "rotate180": state.rotate180,
        }

    def shutdown(self) -> None:
        self.closing.set()
        for source_id in list(self.sources):
            self.remove_source(source_id)
