import logging
from pathlib import Path

# Create the logs directory inside the backend folder
BASE_DIR = Path(__file__).resolve().parent
LOG_DIR = BASE_DIR / "logs"
LOG_DIR.mkdir(parents=True, exist_ok=True)

LOG_FILE = LOG_DIR / "app.log"

# Log format
LOG_FORMAT = (
    "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
)

def setup_logging():
    logger = logging.getLogger()

    logger.setLevel(logging.INFO)

    # Avoid adding duplicate handlers during development reloads
    if logger.handlers:
        return

    formatter = logging.Formatter(LOG_FORMAT)

    # Write logs to a file
    file_handler = logging.FileHandler(
        LOG_FILE,
        encoding="utf-8"
    )
    file_handler.setLevel(logging.INFO)
    file_handler.setFormatter(formatter)

    # Also display logs in the terminal
    console_handler = logging.StreamHandler()
    console_handler.setLevel(logging.INFO)
    console_handler.setFormatter(formatter)

    logger.addHandler(file_handler)
    logger.addHandler(console_handler)


# Application logger
app_logger = logging.getLogger("incident_management")