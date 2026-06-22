# scheduler.py
# This is the alarm clock — it runs auto_retrain every week automatically

import schedule
import time
import logging
from pathlib import Path
from auto_retrain import run_retrain

PROJECT_ROOT = Path(__file__).resolve().parent.parent
LOG_DIR = PROJECT_ROOT / "logs"
LOG_DIR.mkdir(exist_ok=True)

logging.basicConfig(
    filename=str(LOG_DIR / "retrain.log"),
    level=logging.INFO,
    format="%(asctime)s  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S"
)


def job():
    print(" Weekly retrain alarm triggered!")
    logging.info("Scheduled retrain triggered")
    run_retrain()


# ── Schedule: every Sunday at midnight ───────────────────────────
schedule.every().sunday.at("00:00").do(job)

print(" Scheduler is running...")
print(" Models will auto-retrain every Sunday at midnight.")
print(" Press Ctrl+C to stop.\n")

# Keep running forever (checking every 60 seconds if it's time)
while True:
    schedule.run_pending()
    time.sleep(60)
