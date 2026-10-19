"""Index a recorded video: sample → detect → track → quality gate → embed → FAISS.

Indexes are cached per (video content, model, sampling rate, gate) so a second
search over the same footage is instant.
"""

from __future__ import annotations

import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from spyderweb.config import Settings
from spyderweb.evaluation.degradation import Degradation, yaw_proxy
from spyderweb.perception.engine import FaceEngine
from spyderweb.retrieval.index import FaceIndex
from spyderweb.sources.video import file_fingerprint, sample_frames, video_info
from spyderweb.tracking.tracker import IouTracker

Progress = Callable[[float], None]


@dataclass(frozen=True)
class IndexStats:
    frames: int
    faces_found: int
    faces_rejected: int
    tracks: int
    seconds: float
    from_cache: bool = False


def index_video(
    engine: FaceEngine,
    path: Path,
    settings: Settings,
    progress: Progress | None = None,
    degradation: Degradation | None = None,
) -> tuple[FaceIndex, IndexStats]:
    info = video_info(path)
    expected_frames = max(1, int(info.duration_s * settings.scan.sample_fps))
    tracker = IouTracker(settings.scan.track_iou, settings.scan.track_max_gap_s)
    index = FaceIndex()
    frames = found = rejected = 0
    track_ids: set[int] = set()
    started = time.perf_counter()

    for frame in sample_frames(path, settings.scan.sample_fps):
        image = degradation.apply(frame.image, frame.index) if degradation else frame.image
        faces = engine.analyze(image)
        ids = tracker.update([f.bbox for f in faces], frame.timestamp_s)
        for face, track_id in zip(faces, ids, strict=True):
            found += 1
            track_ids.add(track_id)
            if face.embedding is None:
                rejected += 1
                continue
            index.add(
                face.embedding,
                source_id=frame.source_id,
                frame_index=frame.index,
                timestamp_s=frame.timestamp_s,
                track_id=track_id,
                bbox=face.bbox,
                quality=face.quality,
                interocular_px=face.interocular_px,
                yaw_deg=yaw_proxy(face.landmarks),
            )
        frames += 1
        if progress:
            progress(min(1.0, frames / expected_frames))

    stats = IndexStats(frames, found, rejected, len(track_ids), time.perf_counter() - started)
    return index, stats


def cache_key(
    path: Path, settings: Settings, model: str, degradation: Degradation | None = None
) -> str:
    rec, scan = settings.recognition, settings.scan
    label = degradation.label() if degradation else "clean"
    return (
        f"{file_fingerprint(path)}_{model}_fps{scan.sample_fps:g}"
        f"_gate{rec.quality_gate:g}_det{rec.det_size}_{label}"
    )


def load_or_index(
    engine: FaceEngine,
    path: Path,
    settings: Settings,
    progress: Progress | None = None,
    degradation: Degradation | None = None,
) -> tuple[FaceIndex, IndexStats]:
    key = cache_key(path, settings, engine.model_name, degradation)
    folder = settings.paths.resolve(settings.paths.index_cache_dir) / key
    if folder.exists():
        index = FaceIndex.load(folder)
        tracks = len({(r.source_id, r.track_id) for r in index.records})
        return index, IndexStats(0, len(index), 0, tracks, 0.0, from_cache=True)

    index, stats = index_video(engine, path, settings, progress, degradation)
    index.save(folder)
    return index, stats
