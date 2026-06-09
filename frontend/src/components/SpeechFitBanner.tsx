import { MessageSquareWarning } from "lucide-react";

import type { SubtitleTrack } from "../types";
import { findSpeechFitIssues } from "../utils/speechFit";

export function SpeechFitBanner({ tracks, voiceOverEnabled }: { tracks: SubtitleTrack[]; voiceOverEnabled: boolean }) {
  if (!voiceOverEnabled) return null;
  const issues = findSpeechFitIssues(tracks);
  if (!issues.length) return null;

  return (
    <div className="flex items-center gap-3 border-b border-yellow-300/30 bg-yellow-300/10 px-4 py-3 text-sm text-yellow-100">
      <MessageSquareWarning className="h-4 w-4 text-yellow-200" />
      {issues.length} cue{issues.length === 1 ? "" : "s"} have too much text for voice-over timing. Edit them before exporting with voice-over.
    </div>
  );
}
