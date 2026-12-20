import os
from pathlib import Path

from dotenv import load_dotenv
from openai import (
    OpenAI,
    APIError,
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
)

from app.llm.base import BaseLLMClient
from app.llm.response_schema import LLMResponse


# Load the .env file from the backend directory.
BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")


class OpenAIClient(BaseLLMClient):

    def __init__(self, model: str | None = None):
        api_key = os.getenv("OPENAI_API_KEY", "").strip()

        if not api_key:
            raise ValueError(
                "OPENAI_API_KEY not found. Check your backend/.env file."
            )

        self.model = model or os.getenv(
            "OPENAI_MODEL",
            "gpt-4.1-mini"
        )

        self.client = OpenAI(
            api_key=api_key,
            timeout=60.0,
        )

    def generate(
        self,
        scenario_id: str,
        prompt: str
    ) -> LLMResponse:

        try:
            result = self.client.responses.create(
                model=self.model,
                input=prompt
            )

            return LLMResponse(
                scenario_id=scenario_id,
                provider="openai",
                model=self.model,
                prompt=prompt,
                response_text=result.output_text,
                status="success"
            )

        except APITimeoutError:
            return LLMResponse(
                scenario_id=scenario_id,
                provider="openai",
                model=self.model,
                prompt=prompt,
                status="error",
                error_message="OpenAI request timed out. Please try again."
            )

        except APIConnectionError:
            return LLMResponse(
                scenario_id=scenario_id,
                provider="openai",
                model=self.model,
                prompt=prompt,
                status="error",
                error_message="Could not connect to the OpenAI API. Check the backend network and try again."
            )

        except APIStatusError as error:
            if error.status_code in (401, 403):
                message = "OpenAI rejected OPENAI_API_KEY. Check the backend key configuration."
            elif error.status_code == 429:
                message = "OpenAI rate limit or quota exceeded. Check the OpenAI account and try again."
            else:
                message = f"OpenAI API request failed with HTTP {error.status_code}."
            return LLMResponse(
                scenario_id=scenario_id,
                provider="openai",
                model=self.model,
                prompt=prompt,
                status="error",
                error_message=message
            )

        except APIError:
            return LLMResponse(
                scenario_id=scenario_id,
                provider="openai",
                model=self.model,
                prompt=prompt,
                status="error",
                error_message="OpenAI API request failed. Please try again."
            )
