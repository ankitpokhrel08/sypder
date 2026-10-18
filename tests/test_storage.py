import sqlite3

import numpy as np
import pytest

from spyderweb.storage.db import Database, SchemaError
from spyderweb.types import Template


@pytest.fixture
def db(tmp_path):
    database = Database(tmp_path / "spyder.db")
    yield database
    database.close()


def add(db: Database, subject_id: str = "SUB-0001", **kwargs):
    return db.add_subject(subject_id, "Test A", "op.test", 0.8, [], **kwargs)


def test_subject_ids_increment(db):
    assert db.next_subject_id() == "SUB-0001"
    add(db)
    assert db.next_subject_id() == "SUB-0002"


def test_templates_are_stored_per_model(db):
    add(db, tags=["demo"])
    arc = Template("SUB-0001", "arcface_r50", 1, 1, np.full(512, 1 / np.sqrt(512), np.float32))
    sface = Template("SUB-0001", "sface", 1, 1, np.full(128, 1 / np.sqrt(128), np.float32))
    db.save_template(arc)
    db.save_template(sface)

    assert db.get_subject("SUB-0001").tags == ["demo"]
    assert db.get_template("SUB-0001", "arcface_r50").vector.shape == (512,)
    assert db.get_template("SUB-0001", "sface").vector.shape == (128,)
    assert db.get_template("SUB-0001", "adaface_ir101") is None


def test_deleting_a_subject_deletes_its_templates(db):
    add(db)
    db.save_template(Template("SUB-0001", "sface", 1, 1, np.ones(128, np.float32)))
    db.delete_subject("SUB-0001")
    assert db.get_template("SUB-0001", "sface") is None


def test_recordings_are_registered_once(db, tmp_path):
    first = db.add_recording(tmp_path / "a.mp4", "Corridor", "CAM-01", 42.0)
    again = db.add_recording(tmp_path / "a.mp4", "Corridor", "CAM-01", 42.0)
    assert first.id == again.id == "REC-0001"
    assert len(db.list_recordings()) == 1


def test_audit_log_is_append_only(db):
    db.log("op.test", "Search", "SUB-0001", "no match")
    assert db.audit_log()[0].outcome == "no match"
    with pytest.raises(sqlite3.IntegrityError):
        db._conn.execute("DELETE FROM audit")


def test_old_schema_is_refused(tmp_path):
    path = tmp_path / "old.db"
    conn = sqlite3.connect(path)
    conn.execute("CREATE TABLE subjects (id TEXT)")
    conn.commit()
    conn.close()
    with pytest.raises(SchemaError):
        Database(path)
