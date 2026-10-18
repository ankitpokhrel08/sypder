import numpy as np

from spyderweb.types import Template
from spyderweb.watch.alerts import AlertEvent, AlertManager
from spyderweb.watch.watchlist import Watchlist


def observe(
    manager: AlertManager,
    t: float,
    track: int = 1,
    score: float = 0.5,
    quality: float = 0.7,
    subject: str = "SUB-0001",
    source: str = "CAM-01",
):
    return manager.observe(subject, source, track, t, score, quality, frame_index=int(t * 5))


def test_one_alert_per_track_and_updates_only_when_better():
    manager = AlertManager(cooldown_s=60)
    first, alert = observe(manager, 0.0, score=0.50)
    same, _ = observe(manager, 0.2, score=0.49)
    better, updated = observe(manager, 0.4, score=0.60)

    assert first is AlertEvent.RAISED
    assert same is None
    assert better is AlertEvent.UPDATED
    assert updated is alert and alert.best_score == 0.60 and alert.frames_seen == 3


def test_new_track_within_cooldown_updates_the_recent_alert():
    manager = AlertManager(cooldown_s=60)
    _, alert = observe(manager, 0.0, track=1)
    event, again = observe(manager, 10.0, track=2, score=0.55)

    assert again is alert
    assert event is AlertEvent.UPDATED
    assert alert.track_ids == {1, 2}


def test_reappearing_after_cooldown_raises_a_new_alert():
    manager = AlertManager(cooldown_s=60)
    _, first = observe(manager, 0.0, track=1)
    event, second = observe(manager, 120.0, track=2)

    assert event is AlertEvent.RAISED
    assert second.alert_id != first.alert_id


def test_other_camera_is_a_separate_alert():
    manager = AlertManager(cooldown_s=60)
    _, a = observe(manager, 0.0, source="CAM-01")
    event, b = observe(manager, 1.0, source="MAC-CAM")
    assert event is AlertEvent.RAISED and a.alert_id != b.alert_id


def test_alert_numbers_continue_from_database():
    manager = AlertManager(cooldown_s=60, first_alert_number=143)
    _, alert = observe(manager, 0.0)
    assert alert.alert_id == "ALT-0143"


def unit(v):
    return (v / np.linalg.norm(v)).astype(np.float32)


def test_watchlist_best_match_and_disarm():
    rng = np.random.default_rng(1)
    a, b = unit(rng.normal(size=512)), unit(rng.normal(size=512))
    watchlist = Watchlist([Template("SUB-0001", "m", 1, 1, a), Template("SUB-0002", "m", 1, 1, b)])

    match = watchlist.best_match(b)
    assert match.template_id == "SUB-0002" and abs(match.score - 1.0) < 1e-5

    watchlist.disarm("SUB-0002")
    assert watchlist.best_match(b).template_id == "SUB-0001"
    assert Watchlist().best_match(a) is None
