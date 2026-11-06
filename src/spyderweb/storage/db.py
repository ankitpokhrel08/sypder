"""SQLite persistence: subjects, per-model face templates, recordings, live alerts
and the append-only audit log."""

from __future__ import annotations

import json
import shutil
import sqlite3
import threading
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import numpy as np

from spyderweb.types import Template
from spyderweb.watch.alerts import LiveAlert

SCHEMA_VERSION = 2

SCHEMA = """
CREATE TABLE IF NOT EXISTS subjects (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    alias       TEXT NOT NULL DEFAULT '',
    notes       TEXT NOT NULL DEFAULT '',
    tags        TEXT NOT NULL DEFAULT '[]',
    created_at  TEXT NOT NULL,
    created_by  TEXT NOT NULL,
    quality     REAL NOT NULL,
    photos      TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS templates (
    subject_id  TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    model       TEXT NOT NULL,
    n_photos    INTEGER NOT NULL,
    k_views     INTEGER NOT NULL,
    vector      BLOB NOT NULL,
    created_at  TEXT NOT NULL,
    PRIMARY KEY (subject_id, model)
);
CREATE TABLE IF NOT EXISTS recordings (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    path        TEXT NOT NULL UNIQUE,
    camera      TEXT NOT NULL DEFAULT '',
    duration_s  REAL NOT NULL,
    added_at    TEXT NOT NULL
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

RESOLVED_STATUSES = ("confirmed", "rejected")
ALERT_STATUSES = ("unverified", "escalated", *RESOLVED_STATUSES)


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
    photos: list[str]  # stored reference photo paths


@dataclass(frozen=True)
class Recording:
    id: str
    name: str
    path: str
    camera: str
    duration_s: float
    added_at: str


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


@dataclass(frozen=True)
class AuditEntry:
    time: str
    operator: str
    action: str
    subject: str
    outcome: str


class SchemaError(RuntimeError):
    pass


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _next_id(conn: sqlite3.Connection, table: str, prefix: str) -> str:
    row = conn.execute(
        f"SELECT MAX(CAST(SUBSTR(id, {len(prefix) + 1}) AS INTEGER)) FROM {table}"  # noqa: S608
    ).fetchone()
    return f"{prefix}{(row[0] or 0) + 1:04d}"


class Database:
    """Thread-safe for the API: one connection guarded by a lock."""

    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys = ON")
        version = self._conn.execute("PRAGMA user_version").fetchone()[0]
        has_tables = self._conn.execute("SELECT COUNT(*) FROM sqlite_master").fetchone()[0]
        if has_tables and version != SCHEMA_VERSION:
            raise SchemaError(
                f"{path} uses schema v{version}; this SPYDER needs v{SCHEMA_VERSION}. "
                "Move the old file aside (it only holds test data before the first release)."
            )
        self._conn.executescript(SCHEMA)
        self._conn.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")

    def close(self) -> None:
        self._conn.close()

    def _write(self, sql: str, params: tuple = ()) -> None:
        with self._lock, self._conn:
            self._conn.execute(sql, params)

    def _read(self, sql: str, params: tuple = ()) -> list[sqlite3.Row]:
        with self._lock:
            return self._conn.execute(sql, params).fetchall()

    # Subjects -----------------------------------------------------------------

    def next_subject_id(self) -> str:
        with self._lock:
            return _next_id(self._conn, "subjects", "SUB-")

    def add_subject(
        self,
        subject_id: str,
        name: str,
        created_by: str,
        quality: float,
        photos: list[Path],
        alias: str = "",
        notes: str = "",
        tags: list[str] | None = None,
    ) -> Subject:
        self._write(
            "INSERT INTO subjects VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                subject_id, name, alias, notes, json.dumps(tags or []), _now(), created_by,
                quality, json.dumps([str(p) for p in photos]),
            ),
        )  # fmt: skip
        subject = self.get_subject(subject_id)
        assert subject is not None
        return subject

    def get_subject(self, subject_id: str) -> Subject | None:
        rows = self._read("SELECT * FROM subjects WHERE id = ?", (subject_id,))
        return _subject(rows[0]) if rows else None

    def list_subjects(self) -> list[Subject]:
        return [_subject(r) for r in self._read("SELECT * FROM subjects ORDER BY id DESC")]

    def delete_subject(self, subject_id: str) -> None:
        self._write("DELETE FROM subjects WHERE id = ?", (subject_id,))

    # Templates ------------------------------------------------------------------

    def save_template(self, template: Template) -> None:
        self._write(
            "INSERT OR REPLACE INTO templates VALUES (?, ?, ?, ?, ?, ?)",
            (
                template.template_id, template.model_name, template.n_photos, template.k_views,
                template.vector.astype(np.float32).tobytes(), _now(),
            ),
        )  # fmt: skip

    def get_template(self, subject_id: str, model: str) -> Template | None:
        rows = self._read(
            "SELECT * FROM templates WHERE subject_id = ? AND model = ?", (subject_id, model)
        )
        if not rows:
            return None
        r = rows[0]
        return Template(
            template_id=r["subject_id"],
            model_name=r["model"],
            n_photos=r["n_photos"],
            k_views=r["k_views"],
            vector=np.frombuffer(r["vector"], dtype=np.float32).copy(),
        )

    # Recordings -------------------------------------------------------------------

    def add_recording(self, path: Path, name: str, camera: str, duration_s: float) -> Recording:
        existing = self._read("SELECT * FROM recordings WHERE path = ?", (str(path),))
        if existing:
            return Recording(**dict(existing[0]))
        with self._lock:
            recording_id = _next_id(self._conn, "recordings", "REC-")
        self._write(
            "INSERT INTO recordings VALUES (?, ?, ?, ?, ?, ?)",
            (recording_id, name, str(path), camera, duration_s, _now()),
        )
        return self.get_recording(recording_id)  # type: ignore[return-value]

    def get_recording(self, recording_id: str) -> Recording | None:
        rows = self._read("SELECT * FROM recordings WHERE id = ?", (recording_id,))
        return Recording(**dict(rows[0])) if rows else None

    def delete_recording(self, recording_id: str) -> None:
        self._write("DELETE FROM recordings WHERE id = ?", (recording_id,))

    def list_recordings(self) -> list[Recording]:
        return [
            Recording(**dict(r)) for r in self._read("SELECT * FROM recordings ORDER BY id DESC")
        ]

    # Alerts -------------------------------------------------------------------------

    def next_alert_number(self) -> int:
        with self._lock:
            return int(_next_id(self._conn, "alerts", "ALT-")[4:])

    def upsert_alert(self, alert: LiveAlert, evidence: Path) -> None:
        self._write(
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
                alert.alert_id, alert.subject_id, alert.source_id, alert.raised_at, _now(),
                alert.best_score, alert.best_quality, alert.frames_seen, alert.in_view_s,
                alert.status, str(evidence),
            ),
        )  # fmt: skip

    def set_alert_status(self, alert_id: str, status: str) -> None:
        if status not in ALERT_STATUSES:
            raise ValueError(f"Unknown alert status {status!r}")
        resolved_at = _now() if status in RESOLVED_STATUSES else None
        self._write(
            "UPDATE alerts SET status = ?, resolved_at = ? WHERE id = ?",
            (status, resolved_at, alert_id),
        )

    def get_alert(self, alert_id: str) -> StoredAlert | None:
        rows = self._read("SELECT * FROM alerts WHERE id = ?", (alert_id,))
        return StoredAlert(**dict(rows[0])) if rows else None

    def list_alerts(self) -> list[StoredAlert]:
        rows = self._read("SELECT * FROM alerts ORDER BY raised_at DESC, id DESC")
        return [StoredAlert(**dict(r)) for r in rows]

    # Audit log ----------------------------------------------------------------------

    def log(self, operator: str, action: str, subject: str, outcome: str) -> None:
        self._write(
            "INSERT INTO audit (time, operator, action, subject, outcome) VALUES (?, ?, ?, ?, ?)",
            (_now(), operator, action, subject, outcome),
        )

    def audit_log(self) -> list[AuditEntry]:
        rows = self._read(
            "SELECT time, operator, action, subject, outcome FROM audit ORDER BY id DESC"
        )
        return [AuditEntry(**dict(r)) for r in rows]


def _subject(row: sqlite3.Row) -> Subject:
    return Subject(
        id=row["id"],
        name=row["name"],
        alias=row["alias"],
        notes=row["notes"],
        tags=json.loads(row["tags"]),
        created_at=row["created_at"],
        created_by=row["created_by"],
        quality=row["quality"],
        photos=json.loads(row["photos"]),
    )


def store_reference_photos(data_dir: Path, subject_id: str, photos: list[Path]) -> list[Path]:
    """Copy reference photos into data/subjects/<id>/ so templates can be rebuilt for any model."""
    folder = data_dir / "subjects" / subject_id
    folder.mkdir(parents=True, exist_ok=True)
    stored = []
    for i, photo in enumerate(photos, start=1):
        target = folder / f"ref_{i}{photo.suffix.lower() or '.jpg'}"
        shutil.copyfile(photo, target)
        stored.append(target)
    return stored
