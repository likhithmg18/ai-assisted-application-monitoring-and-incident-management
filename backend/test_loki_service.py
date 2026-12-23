
import asyncio
from loki_service import fetch_recent_error_logs


async def main():
    print("Fetching ERROR and WARNING logs from Loki...\n")

    try:
        logs = await fetch_recent_error_logs(limit=100)

        if logs:
            print("LOGS RETRIEVED SUCCESSFULLY")
            print("-" * 50)
            print(logs)
            print("-" * 50)
            print(f"\nTotal characters retrieved: {len(logs)}")
        else:
            print("No ERROR or WARNING logs found in the last 24 hours.")

    except Exception as error:
        print("Log retrieval failed:")
        print(error)


if __name__ == "__main__":
    asyncio.run(main())
