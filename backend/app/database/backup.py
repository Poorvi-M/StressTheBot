"""Create and verify local backups of the configured SQLite database."""

import argparse
from contextlib import closing
from datetime import datetime
from pathlib import Path
import sqlite3
import sys

from app.database.connection import DEFAULT_DATABASE_PATH, engine


DEFAULT_BACKUP_DIRECTORY = DEFAULT_DATABASE_PATH.parent / "backups"


class BackupError(Exception):
    """Raised when a database backup cannot be created or verified."""


def _configured_database_path() -> Path | None:
    database = engine.url.database
    if engine.dialect.name != "sqlite" or not database or database == ":memory:":
        return None
    return Path(database).expanduser().resolve()


def verify_backup(path: str | Path) -> None:
    """Run SQLite's integrity check and raise BackupError unless it passes."""
    backup_path = Path(path).expanduser()
    if not backup_path.is_file():
        raise BackupError(f"Could not verify backup '{backup_path}': file does not exist")
    try:
        with closing(sqlite3.connect(backup_path)) as connection:
            results = connection.execute("PRAGMA integrity_check").fetchall()
    except (OSError, sqlite3.Error) as exc:
        raise BackupError(f"Could not verify backup '{backup_path}': {exc}") from exc

    if results != [("ok",)]:
        details = "; ".join(str(row[0]) for row in results) or "no result returned"
        raise BackupError(f"Integrity check failed for '{backup_path}': {details}")


def create_backup(destination: str | Path | None = None) -> Path:
    """Back up the configured SQLite database using SQLite's online backup API."""
    if engine.dialect.name != "sqlite":
        raise BackupError("Backups are supported only when STRESSTHEBOT_DATABASE_URL uses SQLite.")

    if destination is None:
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        destination_path = DEFAULT_BACKUP_DIRECTORY / f"stressthebot-{stamp}.sqlite"
    else:
        destination_path = Path(destination).expanduser()
    destination_path = destination_path.resolve()

    source = None
    target = None
    destination_created = False
    try:
        destination_path.parent.mkdir(parents=True, exist_ok=True)
        source = engine.raw_connection()
        source_connection = source.driver_connection
        source_database_path = source_connection.execute("PRAGMA database_list").fetchone()[2]
        if source_database_path:
            source_path = Path(source_database_path).resolve()
            if source_path == destination_path:
                raise BackupError("Backup destination must differ from the source database.")

        # Exclusive creation prevents a race from truncating an existing file.
        with destination_path.open("xb"):
            destination_created = True
        target = sqlite3.connect(destination_path)
        source_connection.backup(target)
        target.close()
        target = None
        verify_backup(destination_path)
        return destination_path
    except BackupError:
        if destination_created:
            destination_path.unlink(missing_ok=True)
        raise
    except (OSError, sqlite3.Error, AttributeError) as exc:
        if destination_created:
            destination_path.unlink(missing_ok=True)
        raise BackupError(f"Could not create backup '{destination_path}': {exc}") from exc
    finally:
        try:
            if target is not None:
                target.close()
        finally:
            if source is not None:
                source.close()


def restore_backup(backup: str | Path, destination: str | Path) -> Path:
    """Restore a verified backup to a new SQLite file, never the active database."""
    if engine.dialect.name != "sqlite":
        raise BackupError("Recovery is supported only when STRESSTHEBOT_DATABASE_URL uses SQLite.")

    backup_path = Path(backup).expanduser().resolve()
    destination_path = Path(destination).expanduser().resolve()
    if backup_path == destination_path:
        raise BackupError("Recovery destination must differ from the backup file.")
    if destination_path == _configured_database_path():
        raise BackupError("Recovery destination must differ from the active database.")

    # Validate the input before creating any output file.
    verify_backup(backup_path)

    source = None
    target = None
    destination_created = False
    try:
        destination_path.parent.mkdir(parents=True, exist_ok=True)
        # Exclusive creation protects existing files, including symlink targets.
        with destination_path.open("xb"):
            destination_created = True
        source = sqlite3.connect(backup_path)
        target = sqlite3.connect(destination_path)
        source.backup(target)
        target.close()
        target = None
        verify_backup(destination_path)
        return destination_path
    except BackupError:
        if destination_created:
            destination_path.unlink(missing_ok=True)
        raise
    except (OSError, sqlite3.Error) as exc:
        if destination_created:
            destination_path.unlink(missing_ok=True)
        raise BackupError(f"Could not restore backup '{backup_path}' to '{destination_path}': {exc}") from exc
    finally:
        try:
            if target is not None:
                target.close()
        finally:
            if source is not None:
                source.close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create or verify a local SQLite backup.")
    parser.add_argument("destination", nargs="?", help="backup file path (default: backend/app/data/backups)")
    parser.add_argument("--verify", metavar="BACKUP", help="verify an existing backup instead of creating one")
    parser.add_argument("--restore", metavar="BACKUP", help="restore a backup to a separate database file")
    parser.add_argument("--to", metavar="DESTINATION", help="new database path used with --restore")
    args = parser.parse_args(argv)
    if args.restore:
        if args.destination or args.verify or not args.to:
            parser.error("use --restore BACKUP --to DESTINATION without other commands")
    elif args.to:
        parser.error("--to requires --restore BACKUP")
    elif args.verify and args.destination:
        parser.error("provide either a destination or --verify, not both")

    try:
        if args.verify:
            verify_backup(args.verify)
            print(f"Backup integrity check passed: {Path(args.verify).expanduser()}")
        elif args.restore:
            path = restore_backup(args.restore, args.to)
            print(f"Backup restored and verified: {path}")
        else:
            path = create_backup(args.destination)
            print(f"Backup created and verified: {path}")
    except BackupError as exc:
        print(f"Backup error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
