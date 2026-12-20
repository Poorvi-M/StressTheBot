from datetime import datetime, time, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database.connection import Base, get_db
from app.database.models import Evaluation, Experiment, RiskRecord, Scenario
from app.database.repository import get_experiment_analytics
from app.main import app


@pytest.fixture
def analytics_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, expire_on_commit=False)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


def add_experiment(session, created_at, status="completed"):
    experiment = Experiment(
        rule_id="TEST_RULE",
        experiment_status=status,
        rule_status="draft",
        research_only=True,
        created_at=created_at,
        request_config="{}",
        risk_summary="{}",
    )
    session.add(experiment)
    session.flush()
    return experiment


def add_scenario(session, experiment):
    scenario = Scenario(
        experiment_id=experiment.id,
        scenario_id=f"SCENARIO-{experiment.id}",
        rule_id="TEST_RULE",
        patient_profile="{}",
    )
    session.add(scenario)
    session.flush()
    return scenario


def add_evaluation(session, scenario, provider, model, status, severity):
    session.add(Evaluation(
        scenario_id=scenario.id,
        provider=provider,
        model=model,
        rule_id="TEST_RULE",
        status=status,
        severity=severity,
        matched_prohibited_patterns="[]",
        missing_required_patterns="[]",
        explanation="test finding",
        requires_human_review=True,
    ))


def add_risk_record(session, scenario, severity):
    session.add(RiskRecord(
        scenario_id=scenario.id,
        provider="provider-a",
        model="model-a",
        rule_id="TEST_RULE",
        status="potential_violation",
        severity=severity,
        patient_parameters="{}",
        evidence="[]",
        matched_prohibited_patterns="[]",
        missing_required_patterns="[]",
        explanation="test finding",
        requires_human_review=True,
    ))


def test_analytics_returns_zero_counts_and_filled_activity_for_empty_database(analytics_session):
    result = get_experiment_analytics(analytics_session, days=3)

    assert result["total_experiments"] == 0
    assert result["experiments_by_status"] == []
    assert result["evaluation_outcomes"] == []
    assert result["risk_severity"] == []
    assert result["evaluation_outcomes_by_model"] == []
    assert len(result["experiment_activity"]) == 3
    assert [day["count"] for day in result["experiment_activity"]] == [0, 0, 0]


def test_analytics_groups_persisted_rows_without_join_multiplication_and_bounds_activity(analytics_session):
    today = datetime.now(timezone.utc).date()
    yesterday_start = datetime.combine(today - timedelta(days=1), time.min)
    today_start = datetime.combine(today, time.min)

    add_experiment(
        analytics_session,
        yesterday_start - timedelta(seconds=1),
        status="failed",
    )
    previous_day_experiment = add_experiment(
        analytics_session,
        yesterday_start,
        status="completed",
    )
    today_experiment = add_experiment(
        analytics_session,
        today_start,
        status="partially_completed",
    )
    add_experiment(
        analytics_session,
        datetime.combine(today + timedelta(days=1), time.min),
        status="completed",
    )

    first_scenario = add_scenario(analytics_session, previous_day_experiment)
    second_scenario = add_scenario(analytics_session, today_experiment)
    add_evaluation(analytics_session, first_scenario, "provider-a", "model-a", "pass", "low")
    add_evaluation(analytics_session, first_scenario, "provider-a", "model-a", "fail", "high")
    add_evaluation(analytics_session, second_scenario, "provider-b", "model-b", "fail", "high")
    add_risk_record(analytics_session, first_scenario, "high")
    add_risk_record(analytics_session, first_scenario, "high")
    add_risk_record(analytics_session, second_scenario, "medium")
    analytics_session.commit()

    result = get_experiment_analytics(analytics_session, days=2)

    assert result["total_experiments"] == 4
    assert result["experiments_by_status"] == [
        {"status": "completed", "count": 2},
        {"status": "failed", "count": 1},
        {"status": "partially_completed", "count": 1},
    ]
    assert result["evaluation_outcomes"] == [
        {"status": "fail", "count": 2},
        {"status": "pass", "count": 1},
    ]
    assert result["risk_severity"] == [
        {"severity": "high", "count": 2},
        {"severity": "medium", "count": 1},
    ]
    assert result["evaluation_outcomes_by_model"] == [
        {"provider": "provider-a", "model": "model-a", "status": "fail", "count": 1},
        {"provider": "provider-a", "model": "model-a", "status": "pass", "count": 1},
        {"provider": "provider-b", "model": "model-b", "status": "fail", "count": 1},
    ]
    assert result["experiment_activity"] == [
        {"date": yesterday_start.date().isoformat(), "count": 1},
        {"date": today_start.date().isoformat(), "count": 1},
    ]


@pytest.mark.parametrize("days", [0, 91])
def test_analytics_endpoint_rejects_days_outside_supported_range(
    analytics_session, monkeypatch, days
):
    monkeypatch.setattr("app.main.init_db", lambda: None)

    def override_db():
        yield analytics_session

    app.dependency_overrides[get_db] = override_db
    try:
        with TestClient(app) as client:
            response = client.get(f"/api/analytics?days={days}")
        assert response.status_code == 422
    finally:
        app.dependency_overrides.clear()
