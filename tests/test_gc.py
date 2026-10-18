import os
import time

from spyderweb.config import StorageConfig
from spyderweb.storage.db import Database
from spyderweb.storage.gc import run_gc
from spyderweb.watch.alerts import LiveAlert


def alert(alert_id: str) -> LiveAlert:
    return LiveAlert(alert_id, "SUB-0001", "CAM-01", "2026-10-18T20:00:00", 0, 1, 0.5, 0.7, 0)


def make_dir(path):
    path.mkdir(parents=True)
    (path / "face.jpg").write_bytes(b"x" * 1000)
    return path


def test_gc_keeps_unreviewed_evidence_and_removes_old_resolved_and_orphans(tmp_path):
    db = Database(tmp_path / "db.sqlite")
    evidence = tmp_path / "evidence"
    for alert_id in ("ALT-0001", "ALT-0002", "ALT-0003"):
        db.upsert_alert(alert(alert_id), make_dir(evidence / alert_id))
    make_dir(evidence / "ALT-9999")  # orphan: no alert row

    db.set_alert_status("ALT-0002", "rejected")  # resolved just now: kept
    db.set_alert_status("ALT-0003", "confirmed")
    with db._conn:
        db._conn.execute(
            "UPDATE alerts SET resolved_at = '2020-01-01T00:00:00' WHERE id = 'ALT-0003'"
        )

    report = run_gc(db, tmp_path, tmp_path / "cache", StorageConfig(evidence_retention_days=7))

    assert sorted(p.name for p in report.removed) == ["ALT-0003", "ALT-9999"]
    assert sorted(p.name for p in evidence.iterdir()) == ["ALT-0001", "ALT-0002"]


def test_gc_trims_index_cache_by_age_then_size(tmp_path):
    db = Database(tmp_path / "db.sqlite")
    cache = tmp_path / "cache"
    old = make_dir(cache / "old")
    os.utime(old, (time.time() - 30 * 86400,) * 2)
    for name, age in (("a", 300), ("b", 200), ("c", 100)):
        folder = make_dir(cache / name)
        os.utime(folder, (time.time() - age,) * 2)

    budget_gb = 2500 / 1024**3  # room for two 1000-byte caches
    storage = StorageConfig(index_cache_max_age_days=7, index_cache_max_gb=budget_gb)
    report = run_gc(db, tmp_path, cache, storage)

    # "old" is past the max age; "a" is the oldest that no longer fits the size budget.
    assert sorted(p.name for p in report.removed) == ["a", "old"]
    assert sorted(p.name for p in cache.iterdir()) == ["b", "c"]
