
import json

import httpx
from pydantic import BaseModel, ValidationError


OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL_NAME = "qwen2.5:3b"


class AIIncidentAnalysis(BaseModel):
    summary: str
    confirmed_facts: list[str]
    possible_causes: list[str]
    recommended_actions: list[str]


async def analyze_logs(log_text: str) -> dict:
    """
    Send application logs to Ollama and return
    validated incident analysis.
    """

    if not log_text or not log_text.strip():
        raise ValueError("Log input cannot be empty.")

    prompt = f"""
You are an application incident analysis assistant.

Analyze the following application logs as one incident.

Return ONLY a valid JSON object with exactly these fields:
{{
    "summary": "Short incident summary",
    "confirmed_facts": ["Confirmed fact"],
    "possible_causes": ["Possible cause"],
    "recommended_actions": ["Recommended action"]
}}

Rules:
- Separate confirmed facts from possible causes.
- Never present a possible cause as a confirmed fact.
- Do not invent information.
- Do not claim causation unless supported by the logs.
- Recommend investigation before suggesting configuration changes.
- All four fields must be present.
- Use strings in all lists.

Application logs:
{log_text}
"""

    payload = {
        "model": MODEL_NAME,
        "prompt": prompt,
        "stream": False,
        "format": "json",
        "options": {
            "temperature": 0.1
        }
    }

    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                OLLAMA_URL,
                json=payload
            )

            response.raise_for_status()
            result = response.json()

        model_output = result.get("response", "")

        if not model_output:
            raise ValueError("Ollama returned an empty response.")

        parsed_output = json.loads(model_output)

        validated_analysis = AIIncidentAnalysis.model_validate(
            parsed_output
        )

        return validated_analysis.model_dump()

    except httpx.RequestError as exc:
        raise RuntimeError(
            f"Could not connect to Ollama: {exc}"
        ) from exc

    except httpx.HTTPStatusError as exc:
        raise RuntimeError(
            f"Ollama API returned HTTP {exc.response.status_code}"
        ) from exc

    except (json.JSONDecodeError, ValidationError) as exc:
        raise ValueError(
            f"Ollama returned an invalid analysis response: {exc}"
        ) from exc
