"""Database bootstrap: create tables and optionally seed demo data."""
from __future__ import annotations

import argparse
import logging

from sqlalchemy.orm import Session

from app.database.session import SessionLocal, engine
from app.models import Base

logger = logging.getLogger(__name__)


def create_tables() -> None:
    Base.metadata.create_all(bind=engine)


def init_database(seed: bool = True) -> None:
    create_tables()
    if not seed:
        return
    from app.core.config import get_settings
    from app.database.seed import seed_if_empty

    settings = get_settings()
    if not settings.seed_demo_data:
        logger.info("Demo seeding disabled (SEED_DEMO_DATA=false)")
        return
    with SessionLocal() as db:
        created = seed_if_empty(db)
        if created:
            logger.info("Demo data seeded")
        else:
            logger.info("Database already populated, skipping seed")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-seed", action="store_true")
    parser.add_argument("--force", action="store_true", help="wipe and re-seed demo data")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO)
    create_tables()
    if args.force:
        from app.database.seed import seed_database

        with SessionLocal() as db:
            seed_database(db, reset=True)
    elif not args.no_seed:
        with SessionLocal() as db:
            seed_if_empty(db)


if __name__ == "__main__":
    main()
