from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.database.repository import get_experiment_analytics


router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("")
def experiment_analytics(
    days: int = Query(30, ge=1, le=90),
    db: Session = Depends(get_db),
):
    """Return database-backed experiment, evaluation, and risk summaries."""
    return get_experiment_analytics(db, days=days)
