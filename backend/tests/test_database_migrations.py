from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text

from app.database import models  # noqa: F401
from app.database.connection import Base


def test_initial_migration_adopts_existing_database_without_losing_rows(tmp_path):
    database_path = tmp_path / "existing.sqlite"
    database_url = f"sqlite:///{database_path.as_posix()}"
    engine = create_engine(database_url)
    with engine.begin() as connection:
        Base.metadata.tables["experiments"].create(connection)
        connection.execute(
            text(
                "INSERT INTO experiments "
                "(rule_id, experiment_status, rule_status, research_only, "
                "created_at, request_config, risk_summary) "
                "VALUES ('EXISTING', 'completed', 'draft', 1, "
                "'2026-01-01 00:00:00', '{}', '{}')"
            )
        )

    config = Config(Path(__file__).resolve().parents[1] / "alembic.ini")
    with engine.connect() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "head")
        command.upgrade(config, "head")

    with engine.connect() as connection:
        preserved_rule = connection.execute(
            text("SELECT rule_id FROM experiments WHERE id = 1")
        ).scalar_one()
    tables = set(inspect(engine).get_table_names())
    engine.dispose()

    assert preserved_rule == "EXISTING"
    assert {"experiments", "scenarios", "model_responses", "alembic_version"} <= tables
