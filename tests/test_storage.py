import sqlite3

import numpy as np
import pytest

from spyderweb.storage.db import Database
from spyderweb.types import Template


@pytest.fixture
def db(tmp_path):
    database = Database(tmp_path / "spyder.db")
    yield database
    database.close()


def template(subject_id: str) -> Template:
    vector = np.ones(512, dtype=np.float32) / np.sqrt(512)
    return Template(subject_id, "arcface_r50", 1, 1, vector)


def test_subject_ids_increment(db):
    assert db.next_subject_id() == "SUB-0001"
    db.add_subject(template("SUB-0001"), "Test A", "op.test", 0.8)
    assert db.next_subject_id() == "SUB-0002"


def test_subject_round_trip_keeps_template(db):
    db.add_subject(template("SUB-0001"), "Test A", "op.test", 0.8, tags=["demo"])
    subject = db.get_subject("SUB-0001")
    assert subject is not None
    assert subject.tags == ["demo"]
    assert np.allclose(subject.template.vector, template("SUB-0001").vector)


def test_audit_log_is_append_only(db):
    db.log("op.test", "Search", "SUB-0001", "no match")
    assert db.audit_log()[0].outcome == "no match"
    with pytest.raises(sqlite3.IntegrityError):
        db._conn.execute("DELETE FROM audit")
