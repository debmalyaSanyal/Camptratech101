from dataclasses import dataclass
from uuid import uuid4

from app.models.project import Project


@dataclass
class AutomationResult:
    proposal_id: str
    quote: str
    actions: list[str]
    confidence: float


def _cue_count(project: Project) -> int:
    return sum(len(track.cues) for track in project.tracks)


def _voice_setting_actions(prompt: str) -> list[str]:
    lower = prompt.lower().replace("-", " ")
    actions: list[str] = []
    explicit_female = re_search(r"\b(to|into)\s+(a\s+)?(female|woman|girl|lady)\b", lower)
    explicit_male = re_search(r"\b(to|into)\s+(a\s+)?(male|man|boy|guy)\b", lower)
    wants_female = explicit_female or re_search(r"\b(female|woman|girl|lady)\b", lower)
    wants_male = explicit_male or re_search(r"\b(male|man|boy|guy)\b", lower)
    if explicit_female or (wants_female and not explicit_male):
        actions.append("Switch preview/export voice-over to a female voice.")
    elif explicit_male or wants_male:
        actions.append("Switch preview/export voice-over to a male voice.")
    if re_search(r"\b(turn on|switch on|enable|start|use|add|play|read|speak)\s+(the\s+)?(voice over|voiceover|voice|narration|audio narration|subtitles aloud)\b", lower):
        actions.append("Turn voice-over on.")
    if re_search(r"\b(turn off|switch off|disable|stop|mute|remove|no|without)\s+(the\s+)?(voice over|voiceover|voice|narration|audio narration)\b", lower):
        actions.append("Turn voice-over off.")
    if any(token in lower for token in ["2x", "1.5x", "0.5x", "speed up", "speedup", "faster", "slow down", "slower"]):
        actions.append("Update preview/export voice-over speed.")
    return actions


def re_search(pattern: str, value: str) -> bool:
    import re

    return bool(re.search(pattern, value))


def build_proposal(project: Project, prompt: str) -> AutomationResult:
    lower = prompt.lower()
    actions: list[str] = []

    if any(word in lower for word in ["merge", "add srt", "subtitle", "preview"]):
        actions.append("Attach the uploaded SRT cues to the video preview timeline.")
    if "overlap" in lower or "conflict" in lower:
        actions.append("Resolve same-track overlaps by moving later cues after earlier cues.")
    if "shift" in lower or "move" in lower or "delay" in lower:
        actions.append("Shift matching cues on the timeline based on the requested timing.")
    if "shorten" in lower or "too long" in lower or "voice" in lower:
        actions.append("Check voice-over fit and shorten cue text where it exceeds the timing budget.")
    actions.extend(_voice_setting_actions(prompt))
    if "delete" in lower or "remove" in lower:
        actions.append("Remove cues that match the requested cue number or text.")
    if "export" in lower or "download" in lower:
        actions.append("Prepare the project for export after timeline changes are applied.")
    if not actions:
        actions.append("Review the prompt and apply safe timeline cleanup: sort cues, normalize timings, and refresh the preview.")

    quote = (
        f"I will update project '{project.name}' using your prompt: \"{prompt}\". "
        f"The timeline currently has {_cue_count(project)} cue(s). "
        "I will only apply these changes after you approve this quote."
    )
    return AutomationResult(str(uuid4()), quote, actions, 0.78 if len(actions) > 1 else 0.62)


def _resolve_overlaps(project: Project) -> int:
    changed = 0
    for track in project.tracks:
        cues = sorted(track.cues, key=lambda cue: cue.start)
        previous_end = 0.0
        for cue in cues:
            duration = max(0.2, cue.end - cue.start)
            if cue.start < previous_end:
                cue.start = round(previous_end + 0.05, 3)
                cue.end = round(cue.start + duration, 3)
                changed += 1
            previous_end = max(previous_end, cue.end)
    return changed


def _shift_all(project: Project, delta: float) -> int:
    changed = 0
    for track in project.tracks:
        for cue in track.cues:
            duration = cue.end - cue.start
            cue.start = round(max(0, cue.start + delta), 3)
            cue.end = round(cue.start + duration, 3)
            changed += 1
    return changed


def _shorten_long_text(project: Project) -> int:
    changed = 0
    words_per_second = 2.6
    for track in project.tracks:
        for cue in track.cues:
            words = cue.text.split()
            limit = max(2, int((cue.end - cue.start) * words_per_second))
            if len(words) > limit:
                cue.text = " ".join(words[:limit])
                changed += 1
    return changed


def apply_prompt(project: Project, prompt: str) -> list[str]:
    lower = prompt.lower()
    actions: list[str] = []

    if "overlap" in lower or "conflict" in lower or "fix" in lower:
        changed = _resolve_overlaps(project)
        actions.append(f"Resolved overlap timing for {changed} cue(s).")

    if any(token in lower for token in ["shift", "move", "delay"]):
        delta = 1.0
        if "left" in lower or "earlier" in lower or "back" in lower:
            delta = -1.0
        if "2 second" in lower or "2s" in lower:
            delta *= 2
        elif "500" in lower:
            delta *= 0.5
        changed = _shift_all(project, delta)
        actions.append(f"Shifted {changed} cue(s) by {delta:g} second(s).")

    if "shorten" in lower or "too long" in lower or "voice" in lower:
        changed = _shorten_long_text(project)
        actions.append(f"Shortened {changed} cue(s) to fit voice-over timing.")

    if not actions:
        for track in project.tracks:
            track.cues.sort(key=lambda cue: cue.start)
        actions.append("Sorted cues by start time and refreshed the timeline preview.")

    return actions
