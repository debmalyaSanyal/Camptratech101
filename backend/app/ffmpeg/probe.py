import json
import subprocess
from pathlib import Path

from app.utils.config import settings


def probe_duration(video_path: Path) -> float:
    command = [
        settings.ffprobe_bin,
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "json",
        str(video_path),
    ]
    try:
        completed = subprocess.run(command, check=True, capture_output=True, text=True)
        payload = json.loads(completed.stdout)
        return float(payload["format"]["duration"])
    except Exception:
        return 0.0
