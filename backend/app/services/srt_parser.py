from dataclasses import dataclass
from datetime import timedelta
from uuid import uuid4

import srt


@dataclass
class ParsedCue:
    id: str
    sequence: int
    start: float
    end: float
    text: str


class SrtValidationError(ValueError):
    pass


def parse_srt(content: str) -> tuple[list[ParsedCue], list[str]]:
    try:
        subtitles = list(srt.parse(content))
    except Exception as exc:
        raise SrtValidationError(f"Malformed SRT: {exc}") from exc

    if not subtitles:
        raise SrtValidationError("SRT contains no subtitle cues")

    warnings: list[str] = []
    cues: list[ParsedCue] = []
    expected = 1
    for item in subtitles:
        if item.index != expected:
            warnings.append(f"Missing or out-of-order sequence near cue {item.index}; expected {expected}.")
            expected = item.index
        expected += 1

        start = item.start.total_seconds()
        end = item.end.total_seconds()
        text = item.content.strip()
        if start < 0 or end <= start:
            raise SrtValidationError(f"Invalid timing in cue {item.index}")
        if not text:
            raise SrtValidationError(f"Empty subtitle text in cue {item.index}")

        cues.append(
            ParsedCue(
                id=str(uuid4()),
                sequence=item.index,
                start=start,
                end=end,
                text=text,
            )
        )
    return cues, warnings


def compose_srt(cues: list[dict]) -> str:
    subtitles = []
    for i, cue in enumerate(sorted(cues, key=lambda c: c["start"]), start=1):
        subtitles.append(
            srt.Subtitle(
                index=i,
                start=timedelta(seconds=max(0, cue["start"])),
                end=timedelta(seconds=max(cue["start"] + 0.1, cue["end"])),
                content=cue["text"].strip(),
            )
        )
    return srt.compose(subtitles)
