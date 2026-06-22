import os
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Column,
    DateTime,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    desc,
    select,
    update,
)
from sqlalchemy.exc import IntegrityError
from dotenv import load_dotenv

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJECT_ROOT = os.path.dirname(BACKEND_DIR)

load_dotenv(os.path.join(BACKEND_DIR, ".env"))


def _database_url() -> str:
    url = os.getenv("DATABASE_URL")
    if url:
        return url
    db_path = os.getenv("DB_PATH", "fraud_detection.db")
    if not os.path.isabs(db_path):
        db_path = os.path.abspath(os.path.join(BACKEND_DIR, db_path))
    return f"sqlite:///{db_path}"


engine = create_engine(_database_url(), future=True, pool_pre_ping=True)
metadata = MetaData()

retrain_jobs = Table(
    "retrain_jobs",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("status", String(32), nullable=False, index=True),
    Column("triggered_by", String(128)),
    Column("started_at", DateTime),
    Column("completed_at", DateTime),
    Column("message", Text),
    Column("details", Text),
    Column("lock_key", String(64), unique=True, nullable=True),
    Column("created_at", DateTime, default=datetime.utcnow, nullable=False),
    Column("updated_at", DateTime, default=datetime.utcnow, nullable=False),
)


def init_retrain_jobs() -> None:
    metadata.create_all(engine)
    with engine.begin() as conn:
        existing = {row[1] for row in conn.exec_driver_sql(f"PRAGMA table_info({retrain_jobs.name})")} if engine.dialect.name == "sqlite" else set()
        if engine.dialect.name == "sqlite" and "lock_key" not in existing:
            conn.exec_driver_sql(f"ALTER TABLE {retrain_jobs.name} ADD COLUMN lock_key VARCHAR(64)")
            conn.exec_driver_sql(f"CREATE UNIQUE INDEX IF NOT EXISTS ix_{retrain_jobs.name}_lock_key ON {retrain_jobs.name}(lock_key)")
        elif engine.dialect.name == "postgresql":
            conn.exec_driver_sql(f"ALTER TABLE {retrain_jobs.name} ADD COLUMN IF NOT EXISTS lock_key VARCHAR(64)")
            conn.exec_driver_sql(f"CREATE UNIQUE INDEX IF NOT EXISTS ix_{retrain_jobs.name}_lock_key ON {retrain_jobs.name}(lock_key)")


def create_running_job(triggered_by: str, message: str = "Retraining is running") -> Optional[dict]:
    now = datetime.utcnow()
    with engine.begin() as conn:
        try:
            result = conn.execute(
                retrain_jobs.insert().values(
                    status="running",
                    triggered_by=triggered_by,
                    started_at=now,
                    message=message,
                    lock_key="global",
                    created_at=now,
                    updated_at=now,
                )
            )
        except IntegrityError:
            return None
        job_id = result.inserted_primary_key[0]
        job = conn.execute(
            select(retrain_jobs).where(retrain_jobs.c.id == job_id)
        ).mappings().one()
        return dict(job)


def complete_job(job_id: int, status: str, message: str, details: str = "") -> dict:
    now = datetime.utcnow()
    with engine.begin() as conn:
        conn.execute(
            update(retrain_jobs)
            .where(retrain_jobs.c.id == job_id)
            .values(
                status=status,
                message=message,
                details=details,
                lock_key=None,
                completed_at=now,
                updated_at=now,
            )
        )
        job = conn.execute(
            select(retrain_jobs).where(retrain_jobs.c.id == job_id)
        ).mappings().one()
        return dict(job)


def fail_stale_running_jobs(message: str = "Interrupted retrain marked failed") -> None:
    now = datetime.utcnow()
    with engine.begin() as conn:
        conn.execute(
            update(retrain_jobs)
            .where(retrain_jobs.c.status == "running")
            .values(status="failed", message=message, lock_key=None, completed_at=now, updated_at=now)
        )


def get_latest_job() -> Optional[dict]:
    with engine.begin() as conn:
        row = conn.execute(
            select(retrain_jobs).order_by(desc(retrain_jobs.c.created_at), desc(retrain_jobs.c.id)).limit(1)
        ).mappings().first()
        return dict(row) if row else None


def get_running_job() -> Optional[dict]:
    with engine.begin() as conn:
        row = conn.execute(
            select(retrain_jobs)
            .where(retrain_jobs.c.status == "running")
            .order_by(desc(retrain_jobs.c.started_at))
            .limit(1)
        ).mappings().first()
        return dict(row) if row else None


def list_jobs(limit: int = 10) -> list[dict]:
    with engine.begin() as conn:
        rows = conn.execute(
            select(retrain_jobs)
            .order_by(desc(retrain_jobs.c.created_at), desc(retrain_jobs.c.id))
            .limit(limit)
        ).mappings().all()
        return [dict(row) for row in rows]
