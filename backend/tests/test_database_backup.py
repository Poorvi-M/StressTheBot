import sqlite3

import pytest
from sqlalchemy import create_engine

from app.database import backup
from app.database.backup import BackupError


def test_create_backup_copies_database_and_passes_integrity_check(tmp_path, monkeypatch):
    source_path = tmp_path / "source.sqlite"
    source_engine = create_engine(f"sqlite:///{source_path}")
    with source_engine.begin() as connection:
        connection.exec_driver_sql("CREATE TABLE example (value TEXT NOT NULL)")
        connection.exec_driver_sql("INSERT INTO example VALUES ('saved')")
    monkeypatch.setattr(backup, "engine", source_engine)
    destination = tmp_path / "nested" / "backup.sqlite"

    created = backup.create_backup(destination)

    assert created == destination.resolve()
    backup.verify_backup(created)
    with sqlite3.connect(created) as connection:
        assert connection.execute("SELECT value FROM example").fetchone() == ("saved",)
    source_engine.dispose()


def test_verify_backup_reports_integrity_failure(tmp_path):
    corrupt = tmp_path / "not-a-database.sqlite"
    corrupt.write_text("not a sqlite database", encoding="utf-8")

    with pytest.raises(BackupError, match="Could not verify backup"):
        backup.verify_backup(corrupt)


def test_create_backup_does_not_overwrite_existing_destination(tmp_path, monkeypatch):
    source_engine = create_engine(f"sqlite:///{tmp_path / 'source.sqlite'}")
    destination = tmp_path / "backup.sqlite"
    destination.write_bytes(b"keep this file")
    monkeypatch.setattr(backup, "engine", source_engine)

    with pytest.raises(BackupError, match="Could not create backup"):
        backup.create_backup(destination)

    assert destination.read_bytes() == b"keep this file"
    source_engine.dispose()


def test_verify_missing_backup_does_not_create_a_database(tmp_path):
    missing = tmp_path / "missing.sqlite"

    with pytest.raises(BackupError, match="file does not exist"):
        backup.verify_backup(missing)

    assert not missing.exists()


def test_restore_backup_recovers_data_to_separate_database(tmp_path, monkeypatch):
    source_path = tmp_path / "active.sqlite"
    source_engine = create_engine(f"sqlite:///{source_path}")
    with source_engine.begin() as connection:
        connection.exec_driver_sql("CREATE TABLE example (value TEXT NOT NULL)")
        connection.exec_driver_sql("INSERT INTO example VALUES ('recovered')")
    monkeypatch.setattr(backup, "engine", source_engine)
    backup_path = backup.create_backup(tmp_path / "backup.sqlite")
    destination = tmp_path / "recovery" / "restored.sqlite"

    restored = backup.restore_backup(backup_path, destination)

    assert restored == destination.resolve()
    backup.verify_backup(restored)
    with sqlite3.connect(restored) as connection:
        assert connection.execute("SELECT value FROM example").fetchone() == ("recovered",)
    source_engine.dispose()


@pytest.mark.parametrize("backup_contents", [None, b"not a database"])
def test_restore_rejects_missing_or_corrupt_backup_without_output(tmp_path, backup_contents):
    backup_path = tmp_path / "backup.sqlite"
    if backup_contents is not None:
        backup_path.write_bytes(backup_contents)
    destination = tmp_path / "restored.sqlite"

    with pytest.raises(BackupError, match="Could not verify backup"):
        backup.restore_backup(backup_path, destination)

    assert not destination.exists()


def test_restore_refuses_active_database_destination(tmp_path, monkeypatch):
    active_path = tmp_path / "active.sqlite"
    source_engine = create_engine(f"sqlite:///{active_path}")
    with source_engine.begin() as connection:
        connection.exec_driver_sql("CREATE TABLE example (value TEXT)")
    monkeypatch.setattr(backup, "engine", source_engine)
    backup_path = backup.create_backup(tmp_path / "backup.sqlite")

    with pytest.raises(BackupError, match="active database"):
        backup.restore_backup(backup_path, active_path)

    source_engine.dispose()
