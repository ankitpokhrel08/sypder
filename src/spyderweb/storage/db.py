"""SQLite persistence: subjects (with face templates), live alerts and the append-only audit log."""

from __future__ import annotations

import json
import shutil
import sqlite3
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import numpy as np

from spyderweb.types import Template
from spyderweb.watch.alerts import LiveAlert

SCHEMA = """
CREATE TABLE IF NOT EXISTS subjects (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    alias       TEXT NOT NULL DEFAULT '',
    notes       TEXT NOT NULL DEFAULT '',
    tags        TEXT NOT NULL DEFAULT '[]',
    created_at  TEXT NOT NULL,
    created_by  TEXT NOT NULL,
    model       TEXT NOT NULL,
    n_photos    INTEGER NOT NULL,
    k_views     INTEGER NOT NULL,
    quality     REAL NOT NULL,
    template    BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS alerts (
    id            TEXT PRIMARY KEY,
    subject_id    TEXT NOT NULL,
    source_id     TEXT NOT NULL,
    raised_at     TEXT NOT NULL,
    updated_at    TEXT NOT NULL,
    best_score    REAL NOT NULL,
    best_quality  REAL NOT NULL,
    frames_seen   INTEGER NOT NULL,
    in_view_s     REAL NOT NULL,
    status        TEXT NOT NULL DEFAULT 'unverified',
    resolved_at   TEXT,
    evidence_dir  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    time      TEXT NOT NULL,
    operator  TEXT NOT NULL,
    action    TEXT NOT NULL,
    subject   TEXT NOT NULL,
    outcome   TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit
BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit
BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
"""


@dataclass(frozen=True)
class Subject:
    id: str
    name: str
    alias: str
    notes: str
    tags: list[str]
    created_at: str
    created_by: str
    quality: float
    template: Template


@dataclass(frozen=True)
class StoredAlert:
    id: str
    subject_id: str
    source_id: str
    raised_at: str
    updated_at: str
    best_score: float
    best_quality: float
    frames_seen: int
    in_view_s: float
    status: str
    resolved_at: str | None
    evidence_dir: str


RESOLVED_STATUSES = ("confirmed", "rejected")


@dataclass(frozen=True)
class AuditEntry:
    time: str
    operator: str
    action: str
    subject: str
    outcome: str


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


class Database:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        self._conn = sqlite3.connect(path)
        self._conn.row_factory = sqlite3.Row
        self._conn.executescript(SCHEMA)

    def close(self) -> None:
        self._conn.close()

    # Subjects -------------------------------------------------------------

    def next_subject_id(self) -> str:
        row = self._conn.execute(
            "SELECT MAX(CAST(SUBSTR(id, 5) AS INTEGER)) FROM subjects"
        ).fetchone()
        return f"SUB-{(row[0] or 0) + 1:04d}"

    def add_subject(
        self,
        template: Template,
        name: str,
        created_by: str,
        quality: float,
        alias: str = "",
        notes: str = "",
        tags: list[str] | None = None,
    ) -> Subject:
        created_at = _now()
        with self._conn:
            self._conn.execute(
                "INSERT INTO subjects VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    template.template_id,
                    name,
                    alias,
                    notes,
                    json.dumps(tags or []),
                    created_at,
                    created_by,
                    template.model_name,
                    template.n_photos,
                    template.k_views,
                    quality,
                    template.vector.astype(np.float32).tobytes(),
                ),
            )
        subject = self.get_subject(template.template_id)
        assert subject is not None
        return subject

    def get_subject(self, subject_id: str) -> Subject | None:
        row = self._conn.execute("SELECT * FROM subjects WHERE id = ?", (subject_id,)).fetchone()
        return _subject_from_row(row) if row else None

    def list_subjects(self) -> list[Subject]:
        rows = self._conn.execute("SELECT * FROM subjects ORDER BY id DESC").fetchall()
        return [_subject_from_row(r) for r in rows]

    # Alerts -----------------------------------------------------------------

    def next_alert_number(self) -> int:
        row = self._conn.execute(
            "SELECT MAX(CAST(SUBSTR(id, 5) AS INTEGER)) FROM alerts"
        ).fetchone()
        return (row[0] or 0) + 1

    def upsert_alert(self, alert: LiveAlert, evidence: Path) -> None:
        now = _now()
        with self._conn:
            self._conn.execute(
                """
                INSERT INTO alerts (id, subject_id, source_id, raised_at, updated_at, best_score,
                                    best_quality, frames_seen, in_view_s, status, evidence_dir)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    updated_at = excluded.updated_at, best_score = excluded.best_score,
                    best_quality = excluded.best_quality, frames_seen = excluded.frames_seen,
                    in_view_s = excluded.in_view_s
                """,
                (
                    alert.alert_id,
                    alert.subject_id,
                    alert.source_id,
                    alert.raised_at,
                    now,
                    alert.best_score,
                    alert.best_quality,
                    alert.frames_seen,
                    alert.in_view_s,
                    alert.status,
                    str(evidence),
                ),
            )

    def set_alert_status(self, alert_id: str, status: str) -> None:
        resolved_at = _now() if status in RESOLVED_STATUSES else None
        with self._conn:
            self._conn.execute(
                "UPDATE alerts SET status = ?, resolved_at = ? WHERE id = ?",
                (status, resolved_at, alert_id),
            )

    def list_alerts(self) -> list[StoredAlert]:
        rows = self._conn.execute(
            "SELECT * FROM alerts ORDER BY raised_at DESC, id DESC"
        ).fetchall()
        return [StoredAlert(**dict(r)) for r in rows]

    # Audit log --------------------------------------------------------------

    def log(self, operator: str, action: str, subject: str, outcome: str) -> None:
        with self._conn:
            self._conn.execute(
                "INSERT INTO audit (time, operator, action, subject, outcome)"
                " VALUES (?, ?, ?, ?, ?)",
                (_now(), operator, action, subject, outcome),
            )

    def audit_log(self) -> list[AuditEntry]:
        rows = self._conn.execute(
            "SELECT time, operator, action, subject, outcome FROM audit ORDER BY id DESC"
        ).fetchall()
        return [AuditEntry(**dict(r)) for r in rows]


def _subject_from_row(row: sqlite3.Row) -> Subject:
    return Subject(
        id=row["id"],
        name=row["name"],
        alias=row["alias"],
        notes=row["notes"],
        tags=json.loads(row["tags"]),
        created_at=row["created_at"],
        created_by=row["created_by"],
        quality=row["quality"],
        template=Template(
            template_id=row["id"],
            model_name=row["model"],
            n_photos=row["n_photos"],
            k_views=row["k_views"],
            vector=np.frombuffer(row["template"], dtype=np.float32).copy(),
        ),
    )


def store_reference_photos(data_dir: Path, subject_id: str, photos: list[Path]) -> list[Path]:
    """Copy reference photos into data/subjects/<id>/ so the UI can show them later."""
    folder = data_dir / "subjects" / subject_id
    folder.mkdir(parents=True, exist_ok=True)
    stored = []
    for i, photo in enumerate(photos, start=1):
        target = folder / f"ref_{i}{photo.suffix.lower()}"
        shutil.copyfile(photo, target)
        stored.append(target)
    return stored
