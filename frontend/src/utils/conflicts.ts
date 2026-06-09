import type { SubtitleTrack } from "../types";

export function findConflictCueIds(tracks: SubtitleTrack[]): Set<string> {
  const conflicts = new Set<string>();
  for (const track of tracks) {
    const sorted = [...track.cues].sort((a, b) => a.start - b.start);
    for (let i = 0; i < sorted.length - 1; i += 1) {
      const current = sorted[i];
      const next = sorted[i + 1];
      if (current.end > next.start) {
        conflicts.add(current.id);
        conflicts.add(next.id);
      }
    }
  }
  return conflicts;
}
