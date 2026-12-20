import pytest
from fastapi import HTTPException

from app import main


def test_health_returns_service_unavailable_when_database_is_down(monkeypatch):
    class UnavailableEngine:
        def connect(self):
            raise RuntimeError("database is unavailable")

    monkeypatch.setattr(main, "engine", UnavailableEngine())

    with pytest.raises(HTTPException) as error:
        main.health()

    assert error.value.status_code == 503
    assert error.value.detail == "Database connection is unavailable."
