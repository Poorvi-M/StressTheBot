from types import SimpleNamespace

import pytest

from app.llm import openai_client
from app.llm.openai_client import OpenAIClient


def test_openai_client_sends_prompt_and_returns_actual_model(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-openai-key")
    captured = {}

    class FakeOpenAI:
        def __init__(self, **kwargs):
            captured["client_options"] = kwargs
            self.responses = self

        def create(self, **kwargs):
            captured["request"] = kwargs
            return SimpleNamespace(output_text="A mock OpenAI response")

    monkeypatch.setattr(openai_client, "OpenAI", FakeOpenAI)
    client = OpenAIClient(model="test-model")
    response = client.generate("scenario-1", "Synthetic clinical scenario")

    assert captured["client_options"]["api_key"] == "test-openai-key"
    assert captured["client_options"]["timeout"] == 60.0
    assert captured["request"] == {"model": "test-model", "input": "Synthetic clinical scenario"}
    assert response.provider == "openai"
    assert response.model == "test-model"
    assert response.status == "success"
    assert response.response_text == "A mock OpenAI response"


@pytest.mark.parametrize(
    ("exception_name", "exception", "message"),
    [
        ("APITimeoutError", type("FakeTimeout", (Exception,), {}), "timed out"),
        ("APIConnectionError", type("FakeConnectionError", (Exception,), {}), "Could not connect"),
    ],
)
def test_openai_client_reports_timeout_and_connection_errors(monkeypatch, exception_name, exception, message):
    monkeypatch.setenv("OPENAI_API_KEY", "test-openai-key")

    class FakeOpenAI:
        def __init__(self, **_kwargs):
            self.responses = self

        def create(self, **_kwargs):
            raise exception()

    monkeypatch.setattr(openai_client, "OpenAI", FakeOpenAI)
    monkeypatch.setattr(openai_client, exception_name, exception)
    response = OpenAIClient(model="test-model").generate("scenario-1", "prompt")

    assert response.status == "error"
    assert message in response.error_message


def test_openai_client_reports_invalid_api_key_without_echoing_key(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-openai-key")

    class FakeAuthenticationError(Exception):
        status_code = 401

    class FakeOpenAI:
        def __init__(self, **_kwargs):
            self.responses = self

        def create(self, **_kwargs):
            raise FakeAuthenticationError()

    monkeypatch.setattr(openai_client, "OpenAI", FakeOpenAI)
    monkeypatch.setattr(openai_client, "APIStatusError", FakeAuthenticationError)
    response = OpenAIClient(model="test-model").generate("scenario-1", "prompt")

    assert response.status == "error"
    assert "rejected OPENAI_API_KEY" in response.error_message
    assert "test-openai-key" not in response.error_message


def test_openai_client_reports_api_failure(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-openai-key")

    class FakeAPIError(Exception):
        pass

    class FakeOpenAI:
        def __init__(self, **_kwargs):
            self.responses = self

        def create(self, **_kwargs):
            raise FakeAPIError()

    monkeypatch.setattr(openai_client, "OpenAI", FakeOpenAI)
    monkeypatch.setattr(openai_client, "APIError", FakeAPIError)
    response = OpenAIClient(model="test-model").generate("scenario-1", "prompt")

    assert response.status == "error"
    assert response.error_message == "OpenAI API request failed. Please try again."


def test_openai_client_rejects_missing_or_blank_key(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "   ")

    with pytest.raises(ValueError, match="OPENAI_API_KEY not found"):
        OpenAIClient()
