import os
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from rcon.models import *
from rcon.blacklist_sync_journal import BlacklistSyncDelivery
from rcon.barricade_scan_journal import BarricadeScanDelivery, BarricadeScanIntegration, BarricadeScanIntegrationAudit, BarricadeScanReviewAudit
from rcon.live_map.models import TacticalBlock, TacticalReview, TacticalSettings
from rcon.population_models import PopulationSample, SeedingSession
from rcon import voice_language, voice_player_store  # register tables for schema comparison
from rcon import webhook_outbox  # register durable webhook tables
from rcon import player_evidence  # permanent case attachments

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Interpret the config file for Python logging.
# This line sets up loggers basically.
fileConfig(config.config_file_name)

# add your model's MetaData object here
# for 'autogenerate' support
# from myapp import mymodel
# target_metadata = mymodel.Base.metadata
target_metadata = Base.metadata

HLL_DB = os.getenv("HLL_DB_URL")
config.set_main_option("sqlalchemy.url", HLL_DB)
# other values from the config, defined by the needs of env.py,
# can be acquired:
# my_important_option = config.get_main_option("my_important_option")
# ... etc.


def include_object(object, name, type_, reflected, compare_to):
    if (
        name.startswith("auth_")
        or name.startswith("django_")
        or name.startswith("api_")
    ):
        return False
    else:
        return True


def run_migrations_offline():
    """Run migrations in 'offline' mode.ec

    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well.  By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.

    """
    connectable = engine_from_config(
        config.get_section(config.config_ini_section),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            include_object=include_object,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
