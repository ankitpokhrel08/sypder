"""Live Watch with a fake engine and source: checks the M2 gate rules without models."""

from collections.abc import Iterator
from pathlib import Path

import numpy as np
import pytest

from spyderweb.config import Settings
from spyderweb.perception.engine import DetectedFace
from spyderweb.storage.db import Database
from spyderweb.types import Frame, Template
from spyderweb.watch.runner import LiveWatch
from spyderweb.watch.watchlist import Watchlist

rng = np.random.default_rng(2)


def unit(v):
    return (v / np.linalg.norm(v)).astype(np.float32)


SUBJECT = unit(rng.normal(size=512))
STRANGER = unit(rng.normal(size=512))


def face(embedding, x: int, quality: float = 0.8) -> DetectedFace:
    return DetectedFace(
        bbox=(x, 40, x + 60, 120),
        landmarks=np.zeros((5, 2), dtype=np.float32),
        det_score=0.9,
        interocular_px=30,
        quality=quality,
        embedding=embedding,
    )


class FakeEngine:
    """Returns pre-scripted faces per frame index."""

    model_name = "arcface_r50"

    def __init__(self, script: dict[int, list[DetectedFace]]):
        self.script = script

    def analyze(self, image):
        return self.script.get(int(image[0, 0, 0]), [])


class FakeSource:
    source_id = "CAM-01"

    def __init__(self, n: int, fps: float = 5):
        self.n, self.fps = n, fps

    def frames(self) -> Iterator[Frame]:
        for i in range(self.n):
            image = np.full((200, 300, 3), i, dtype=np.uint8)  # pixel value = frame index
            yield Frame(self.source_id, i, i / self.fps, image)

    def close(self):
        pass


@pytest.fixture
def setup(tmp_path: Path):
    settings = Settings.model_validate(
        {"paths": {"data_dir": str(tmp_path), "database": str(tmp_path / "db.sqlite")}}
    )
    db = Database(settings.paths.database)
    watchlist = Watchlist([Template("SUB-0001", "arcface_r50", 1, 1, SUBJECT)])
    yield settings, db, watchlist
    db.close()


def test_one_alert_per_pass_and_nothing_stored_for_strangers(setup, tmp_path):
    settings, db, watchlist = setup
    # Subject walks left→right over 10 frames next to a stranger; quality improves mid-way.
    script = {
        i: [face(SUBJECT, 20 + i * 5, quality=0.5 + 0.04 * i), face(STRANGER, 220)]
        for i in range(10)
    }
    events = []
    watch = LiveWatch(
        FakeEngine(script), watchlist, db, settings, on_alert=lambda e, *_: events.append(e)
    )

    stats = watch.run(FakeSource(10))

    assert stats.alerts_raised == 1
    alerts = db.list_alerts()
    assert len(alerts) == 1 and alerts[0].subject_id == "SUB-0001"
    assert alerts[0].frames_seen == 10
    evidence = [p.name for p in (tmp_path / "evidence").iterdir()]
    assert evidence == [alerts[0].id]  # only the alert's folder exists
    assert {p.name for p in (tmp_path / "evidence" / alerts[0].id).iterdir()} == {
        "face.jpg",
        "frame.jpg",
    }
    assert [e.action for e in db.audit_log()] == ["Alert"]


def test_strangers_only_store_nothing(setup, tmp_path):
    settings, db, watchlist = setup
    script = {i: [face(STRANGER, 50)] for i in range(5)}
    watch = LiveWatch(FakeEngine(script), watchlist, db, settings)

    watch.run(FakeSource(5))

    assert db.list_alerts() == []
    assert not (tmp_path / "evidence").exists()


def test_faces_below_quality_gate_are_never_matched(setup):
    settings, db, watchlist = setup
    script = {0: [face(None, 50, quality=0.1)]}  # engine returns no embedding below the gate
    watch = LiveWatch(FakeEngine(script), watchlist, db, settings)

    stats = watch.run(FakeSource(1))

    assert stats.faces_rejected == 1 and db.list_alerts() == []
