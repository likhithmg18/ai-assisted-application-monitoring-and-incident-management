
import asyncio
from loki_service import fetch_recent_error_logs
from ai_service import analyze_logs


async def main():
    print("=" * 55)
    print("AI-ASSISTED LOG ANALYSIS")
    print("=" * 55)

    try:
        # Step 1: Fetch logs from Loki
        print("\n[1] Fetching logs from Loki...")

        logs = await fetch_recent_error_logs(limit=100)

        if not logs:
            print("No ERROR or WARNING logs found.")
            return

        print(f"Successfully retrieved {len(logs)} characters.")

        # Step 2: Send retrieved logs to Qwen
        print("\n[2] Sending logs to Qwen AI...")

        analysis = await analyze_logs(logs)

        # Step 3: Display AI analysis
        print("\n[3] AI ANALYSIS COMPLETED")
        print("=" * 55)

        print("\nSUMMARY:")
        print(analysis["summary"])

        print("\nCONFIRMED FACTS:")
        for fact in analysis["confirmed_facts"]:
            print(f"- {fact}")

        print("\nPOSSIBLE CAUSES:")
        for cause in analysis["possible_causes"]:
            print(f"- {cause}")

        print("\nRECOMMENDED ACTIONS:")
        for action in analysis["recommended_actions"]:
            print(f"- {action}")

        print("\n" + "=" * 55)
        print("LOKI TO AI INTEGRATION SUCCESSFUL!")
        print("=" * 55)

    except Exception as error:
        print("\nIntegration failed:")
        print(error)


if __name__ == "__main__":
    asyncio.run(main())
