import asyncio
import re
import shlex
import subprocess
from datetime import datetime
from pathlib import Path

from sqlalchemy.orm import Session

from app.models.project import Cue, ExportJob, Project
from app.services.srt_parser import compose_srt
from app.services.storage_service import project_dir
from app.utils.config import settings
from app.websocket.manager import manager

SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9_.-]+")


def _ffmpeg_subtitle_path(path: Path) -> str:
    # FFmpeg subtitle filters parse paths through their own mini-language.
    # Forward slashes plus escaped drive colon are the most reliable Windows form.
    return path.resolve().as_posix().replace(":", "\\:").replace("'", "\\'")


async def _set_progress(db: Session, job: ExportJob, status: str, progress: float, error: str | None = None) -> None:
    job.status = status
    job.progress = round(progress, 2)
    if error:
        job.error = error
    db.commit()
    await manager.broadcast(
        job.id,
        {
            "export_id": job.id,
            "status": job.status,
            "progress": job.progress,
            "download_url": f"/download/{job.id}" if job.status == "complete" else None,
            "error": job.error,
        },
    )


def _safe_track_name(name: str, fallback: str) -> str:
    cleaned = SAFE_NAME_RE.sub("_", name).strip("._")
    return cleaned or fallback


def _track_cues(track) -> list[dict]:
    return [
        {"start": cue.start, "end": cue.end, "text": cue.text}
        for cue in sorted(track.cues, key=lambda c: c.start)
    ]


def _write_srt_files(project: Project, folder: Path) -> list[Path]:
    srt_paths: list[Path] = []
    for track in sorted(project.tracks, key=lambda item: item.position):
        path = folder / f"{track.position + 1}_{_safe_track_name(track.name, 'track')}.srt"
        path.write_text(compose_srt(_track_cues(track)), encoding="utf-8")
        srt_paths.append(path)
    return srt_paths


def _write_merged_srt(project: Project, folder: Path) -> Path:
    cues: list[dict] = []
    for track in sorted(project.tracks, key=lambda item: item.position):
        cues.extend(_track_cues(track))
    path = folder / "hardcoded_subtitles.srt"
    path.write_text(compose_srt(cues), encoding="utf-8")
    return path


def _all_cues(project: Project) -> list[dict]:
    cues: list[dict] = []
    for track in sorted(project.tracks, key=lambda item: item.position):
        cues.extend(_track_cues(track))
    return sorted(cues, key=lambda cue: cue["start"])


def _has_audio_stream(video_path: str) -> bool:
    command = [
        settings.ffprobe_bin,
        "-v",
        "error",
        "-select_streams",
        "a",
        "-show_entries",
        "stream=index",
        "-of",
        "csv=p=0",
        video_path,
    ]
    try:
        completed = subprocess.run(command, capture_output=True, text=True, check=False)
        return bool(completed.stdout.strip())
    except Exception:
        return True


def _speech_script(folder: Path) -> Path:
    script = folder / "make_voiceover.ps1"
    script.write_text(
        """
param([string]$TextPath, [string]$OutPath, [string]$Gender, [int]$Rate)
$text = Get-Content -Raw -Encoding UTF8 $TextPath
$voice = New-Object -ComObject SAPI.SpVoice
$tokens = @($voice.GetVoices())
foreach ($token in $tokens) {
  $description = $token.GetDescription()
  if ($Gender -eq "male" -and $description -match "David|Mark|Guy|Male") {
    $voice.Voice = $token
    break
  }
  if ($Gender -eq "female" -and $description -match "Zira|Jenny|Aria|Female") {
    $voice.Voice = $token
    break
  }
}
$stream = New-Object -ComObject SAPI.SpFileStream
$stream.Open($OutPath, 3)
$voice.AudioOutputStream = $stream
$voice.Rate = $Rate
$voice.Volume = 100
$voice.Speak($text) | Out-Null
$stream.Close()
""".strip(),
        encoding="utf-8",
    )
    return script


def _sapi_rate(playback_speed: float) -> int:
    if playback_speed >= 2:
        return 7
    if playback_speed >= 1.5:
        return 4
    if playback_speed <= 0.5:
        return -4
    return 0


def _generate_voiceover_audio(project: Project, folder: Path, gender: str, playback_speed: float) -> Path | None:
    cues = [cue for cue in _all_cues(project) if cue["text"].strip()]
    if not cues:
        return None

    voice_dir = folder / "voiceover"
    voice_dir.mkdir(parents=True, exist_ok=True)
    script = _speech_script(voice_dir)
    cue_audio_paths: list[tuple[Path, int]] = []
    voice_rate = _sapi_rate(playback_speed)

    for index, cue in enumerate(cues, start=1):
        text_path = voice_dir / f"cue_{index:03d}.txt"
        wav_path = voice_dir / f"cue_{index:03d}.wav"
        text_path.write_text(cue["text"], encoding="utf-8")
        command = [
            "powershell",
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(script),
            str(text_path),
            str(wav_path),
            gender,
            str(voice_rate),
        ]
        completed = subprocess.run(command, capture_output=True, text=True, check=False)
        if completed.returncode != 0 or not wav_path.exists():
            raise RuntimeError(f"Voice-over generation failed: {completed.stderr or completed.stdout}")
        cue_audio_paths.append((wav_path, int(cue["start"] * 1000)))

    voiceover_path = folder / "voiceover_mix.wav"
    command = [settings.ffmpeg_bin, "-y"]
    filter_parts: list[str] = []
    delayed_labels: list[str] = []
    for index, (wav_path, delay_ms) in enumerate(cue_audio_paths):
        command.extend(["-i", str(wav_path)])
        label = f"a{index}"
        filter_parts.append(f"[{index}:a]adelay={delay_ms}:all=1[{label}]")
        delayed_labels.append(f"[{label}]")
    filter_parts.append(f"{''.join(delayed_labels)}amix=inputs={len(delayed_labels)}:duration=longest:dropout_transition=0,volume=1.2[mix]")
    command.extend(["-filter_complex", ";".join(filter_parts), "-map", "[mix]", "-ar", "44100", "-ac", "2", str(voiceover_path)])
    completed = subprocess.run(command, capture_output=True, text=True, check=False)
    if completed.returncode != 0 or not voiceover_path.exists():
        raise RuntimeError(f"Voice-over mix failed: {completed.stderr or completed.stdout}")
    return voiceover_path


def _audio_mix_args(project: Project, voiceover_input_index: int) -> list[str]:
    has_audio = _has_audio_stream(project.video_path)

    if has_audio:
        return [
            "-filter_complex",
            f"[0:a]volume=0.70[orig];[{voiceover_input_index}:a]volume=1.0[vo];[orig][vo]amix=inputs=2:duration=first:dropout_transition=0[aout]",
            "-map",
            "0:v",
            "-map",
            "[aout]",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
        ]
    return ["-map", "0:v", "-map", f"{voiceover_input_index}:a", "-c:a", "aac", "-b:a", "192k"]


async def run_export(db: Session, export_id: str) -> None:
    job = db.get(ExportJob, export_id)
    if not job:
        return
    project = db.get(Project, job.project_id)
    if not project:
        await _set_progress(db, job, "failed", 0, "Project not found")
        return

    folder = project_dir(project.id) / "exports"
    folder.mkdir(parents=True, exist_ok=True)
    srt_paths = _write_srt_files(project, folder)
    output = folder / f"{job.id}.mp4"

    if not srt_paths:
        await _set_progress(db, job, "failed", 0, "No subtitle tracks available")
        return

    voiceover_path: Path | None = None
    if job.include_voiceover:
        try:
            await _set_progress(db, job, "processing", 5)
            voiceover_path = await asyncio.to_thread(
                _generate_voiceover_audio,
                project,
                folder,
                job.voice_gender,
                job.playback_speed,
            )
        except Exception as exc:
            await _set_progress(db, job, "failed", job.progress, str(exc))
            return

    if job.mode == "hardcode":
        hardcode_srt = _write_merged_srt(project, folder)
        subtitle_filter = f"subtitles='{_ffmpeg_subtitle_path(hardcode_srt)}'"
        command = [
            settings.ffmpeg_bin,
            "-y",
            "-nostats",
            "-i",
            project.video_path,
        ]
        if voiceover_path:
            command.extend(["-i", str(voiceover_path)])
        command.extend(
            [
            "-vf",
            subtitle_filter,
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-crf",
            "28",
            "-threads",
            "0",
            ]
        )
        if voiceover_path:
            command.extend(_audio_mix_args(project, 1))
        else:
            command.extend(["-c:a", "copy"])
        command.extend(
            [
            "-movflags",
            "+faststart",
            str(output),
            ]
        )
    else:
        tracks = sorted(project.tracks, key=lambda item: item.position)
        command = [settings.ffmpeg_bin, "-y", "-nostats", "-i", project.video_path]
        for path in srt_paths:
            command.extend(["-i", str(path)])
        if voiceover_path:
            voiceover_input_index = len(srt_paths) + 1
            command.extend(["-i", str(voiceover_path)])
            command.extend(_audio_mix_args(project, voiceover_input_index))
        else:
            command.extend(["-map", "0:v", "-map", "0:a?", "-c:a", "copy"])
        for idx in range(len(srt_paths)):
            command.extend(["-map", str(idx + 1)])
            command.extend([f"-metadata:s:s:{idx}", f"title={tracks[idx].name}"])
        command.extend(["-c:v", "copy", "-c:s", "mov_text", "-movflags", "+faststart", str(output)])

    await _set_progress(db, job, "processing", 1)
    try:
        await _set_progress(db, job, "processing", 10)
        completed = await asyncio.to_thread(
            subprocess.run,
            command,
            capture_output=True,
            text=True,
            check=False,
        )
    except FileNotFoundError:
        await _set_progress(db, job, "failed", 0, f"FFmpeg binary not found: {settings.ffmpeg_bin}")
        return
    except Exception as exc:
        await _set_progress(db, job, "failed", job.progress, f"Could not start FFmpeg: {exc}")
        return

    await _set_progress(db, job, "processing", 90)
    if completed.returncode == 0 and output.exists():
        job.output_path = str(output)
        job.completed_at = datetime.utcnow()
        await _set_progress(db, job, "complete", 100)
    else:
        stderr_lines = [line for line in completed.stderr.splitlines() if line.strip()]
        error_tail = "\n".join(stderr_lines[-10:])
        message = f"FFmpeg failed with exit code {completed.returncode}.\n{error_tail}\nCommand: {shlex.join(command)}"
        await _set_progress(db, job, "failed", job.progress, message)


def has_track_conflicts(project: Project) -> bool:
    for track in project.tracks:
        cues: list[Cue] = sorted(track.cues, key=lambda cue: cue.start)
        for left, right in zip(cues, cues[1:]):
            if left.end > right.start:
                return True
    return False
