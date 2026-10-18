"""Garbage collection (WORKFLOW §6): keep only what is still needed.

- Evidence of resolved alerts (confirmed/rejected) is deleted after the retention period.
  Unresolved alerts keep their evidence until an operator reviews them.
- Evidence folders with no matching alert are deleted.
- Recorded-video index caches are deleted when older than the max age, then
  oldest-first until the cache fits the size cap.
"""

from __future__ import annotations

import shutil
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

from spyderweb.config import StorageConfig
from spyderweb.storage.db import RESOLVED_STATUSES, Database


@dataclass
class GcReport:
    removed: list[Path] = field(default_factory=list)

    @property
    def count(self) -> int:
        return len(self.removed)


def _size(path: Path) -> int:
    return sum(f.stat().st_size for f in path.rglob("*") if f.is_file())


def _remove(path: Path, report: GcReport) -> None:
    shutil.rmtree(path, ignore_errors=True)
    report.removed.append(path)


def purge_evidence(
    db: Database, evidence_root: Path, retention_days: int, report: GcReport
) -> None:
    if not evidence_root.exists():
        return
    cutoff = datetime.now() - timedelta(days=retention_days)
    alerts = {a.id: a for a in db.list_alerts()}
    for folder in evidence_root.iterdir():
        if not folder.is_dir():
            continue
        alert = alerts.get(folder.name)
        if alert is None:
            _remove(folder, report)  # orphan
        elif (
            alert.status in RESOLVED_STATUSES
            and alert.resolved_at
            and datetime.fromisoformat(alert.resolved_at) < cutoff
        ):
            _remove(folder, report)


def purge_index_cache(cache_root: Path, max_age_days: int, max_gb: float, report: GcReport) -> None:
    if not cache_root.exists():
        return
    folders = sorted(
        (p for p in cache_root.iterdir() if p.is_dir()), key=lambda p: p.stat().st_mtime
    )
    cutoff = time.time() - max_age_days * 86400
    kept = []
    for folder in folders:
        if folder.stat().st_mtime < cutoff:
            _remove(folder, report)
        else:
            kept.append(folder)

    budget = int(max_gb * 1024**3)
    sizes = {f: _size(f) for f in kept}
    total = sum(sizes.values())
    for folder in kept:  # oldest first
        if total <= budget:
            break
        total -= sizes[folder]
        _remove(folder, report)


def run_gc(db: Database, data_dir: Path, cache_dir: Path, storage: StorageConfig) -> GcReport:
    report = GcReport()
    purge_evidence(db, data_dir / "evidence", storage.evidence_retention_days, report)
    purge_index_cache(
        cache_dir, storage.index_cache_max_age_days, storage.index_cache_max_gb, report
    )
    return report
