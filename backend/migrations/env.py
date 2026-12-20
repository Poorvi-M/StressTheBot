from logging.config import fileConfig
from pathlib import Path

from alembic import context
from dotenv import load_dotenv

# Match the backend's configuration when Alembic is run directly from the CLI.
load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from app.database import models  # noqa: F401
from app.database.connection import Base, engine


config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline():
    context.configure(
        url=engine.url.render_as_string(hide_password=False),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    existing_connection = config.attributes.get("connection")
    if existing_connection is not None:
        run_with_connection(existing_connection)
    else:
        with engine.connect() as connection:
            run_with_connection(connection)


def run_with_connection(connection):
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
        render_as_batch=connection.dialect.name == "sqlite",
    )
    with context.begin_transaction():
        context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
