
import asyncio
import json

from ai_service import analyze_logs


sample_logs = """
2026-12-22 10:15:01 | INFO | auth | User login successful
2026-12-22 10:15:05 | INFO | api | GET /incidents request received
2026-12-22 10:15:13 | ERROR | database | Database connection pool exhausted
2026-12-22 10:15:13 | ERROR | api | GET /incidents returned 500 Internal Server Error
2026-12-22 10:15:20 | WARNING | monitoring | Multiple API failures detected
"""


async def main():
    print("Sending logs to Qwen through Ollama...\n")

    try:
        result = await analyze_logs(sample_logs)

        print("AI INCIDENT ANALYSIS")
        print(json.dumps(result, indent=4))

    except Exception as error:
        print("AI analysis failed:")
        print(error)


if __name__ == "__main__":
    asyncio.run(main())
