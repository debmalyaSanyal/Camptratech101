import subprocess
from pathlib import Path

from app.utils.config import settings


def generate_browser_preview(video_path: Path, project_folder: Path) -> Path:
    preview_path = project_folder / "browser_preview.mp4"
    command = [
        settings.ffmpeg_bin,
        "-y",
        "-i",
        str(video_path),
        "-vf",
        "scale='min(1280,iw)':-2",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "28",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        str(preview_path),
    ]
    completed = subprocess.run(command, capture_output=True, text=True, check=False)
    if completed.returncode != 0 or not preview_path.exists():
        raise RuntimeError(completed.stderr or "Could not generate browser preview")
    return preview_path
