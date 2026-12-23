
import httpx
import time


LOKI_URL = "http://localhost:3100"
LOKI_QUERY = '{job="fastapi-backend"} |~ "(?i)(error|warning)"'


async def fetch_recent_error_logs(limit: int = 100) -> str:
    """
    Fetch recent ERROR and WARNING logs from Loki.
    Returns log messages as a single string.
    """

    end_time = time.time_ns()
    start_time = end_time - (24 * 60 * 60 * 1_000_000_000)

    params = {
        "query": LOKI_QUERY,
        "start": str(start_time),
        "end": str(end_time),
        "limit": limit,
        "direction": "backward",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(
                f"{LOKI_URL}/loki/api/v1/query_range",
                params=params,
            )

            response.raise_for_status()
            result = response.json()

        if result.get("status") != "success":
            raise RuntimeError("Loki returned an unsuccessful response.")

        streams = result.get("data", {}).get("result", [])

        log_messages = []

        for stream in streams:
            values = stream.get("values", [])

            for entry in values:
                if len(entry) >= 2:
                    log_messages.append(entry[1])

        if not log_messages:
            return ""

        return "\n".join(log_messages)

    except httpx.RequestError as exc:
        raise RuntimeError(
            f"Could not connect to Loki: {exc}"
        ) from exc

    except httpx.HTTPStatusError as exc:
        raise RuntimeError(
            f"Loki API returned HTTP {exc.response.status_code}"
        ) from exc
