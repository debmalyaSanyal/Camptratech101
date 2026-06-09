import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";

import { useEditorStore } from "../store/editorStore";
import { countWords, maxWordsForCueDuration } from "../utils/speechFit";

function secondsToInput(value: number): string {
  return Math.max(0, value).toFixed(3);
}

function parseSeconds(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

type Props = {
  cueId: string | null;
  onClose: () => void;
};

export function CueEditorModal({ cueId, onClose }: Props) {
  const { tracks, updateCue } = useEditorStore();
  const cue = useMemo(() => tracks.flatMap((track) => track.cues).find((item) => item.id === cueId) ?? null, [cueId, tracks]);
  const [text, setText] = useState("");
  const [start, setStart] = useState("0.000");
  const [end, setEnd] = useState("0.000");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!cue) return;
    setText(cue.text);
    setStart(secondsToInput(cue.start));
    setEnd(secondsToInput(cue.end));
    setError("");
  }, [cue]);

  if (!cue) return null;

  const duration = Math.max(0, parseSeconds(end) - parseSeconds(start));
  const wordCount = countWords(text);
  const maxWords = maxWordsForCueDuration(duration);
  const isOverSpeechLimit = wordCount > maxWords;

  function applyChanges() {
    if (!cue) return;
    const nextStart = parseSeconds(start);
    const nextEnd = parseSeconds(end);
    if (!text.trim()) {
      setError("Subtitle text cannot be empty.");
      return;
    }
    if (nextEnd <= nextStart) {
      setError("End time must be greater than start time.");
      return;
    }
    if (countWords(text) > maxWordsForCueDuration(nextEnd - nextStart)) {
      setError("This cue has too much text for its duration. Shorten the text or increase the cue duration.");
      return;
    }
    updateCue(cue.id, { text: text.trim(), start: nextStart, end: nextEnd });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/65 px-6 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-lg border border-white/10 bg-[#121821] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Edit subtitle cue</h2>
            <p className="text-xs text-muted">Cue #{cue.sequence}</p>
          </div>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-md border border-white/10 bg-white/5 text-muted hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <label className="block">
            <span className="mb-2 flex items-center justify-between text-sm font-medium text-muted">
              <span>Subtitle text</span>
              <span className={isOverSpeechLimit ? "text-danger" : "text-muted"}>
                {wordCount} / {maxWords} words
              </span>
            </span>
            <textarea
              autoFocus
              value={text}
              onChange={(event) => setText(event.target.value)}
              className={`min-h-36 w-full resize-y rounded-md border bg-slate-950/80 p-3 text-sm leading-6 text-ink outline-none focus:border-accent ${
                isOverSpeechLimit ? "border-danger" : "border-white/10"
              }`}
            />
          </label>
          <p className="text-xs text-muted">
            Voice-over budget is based on cue duration. If the video is previewed faster or slower, the speech rate changes with it.
          </p>
          {isOverSpeechLimit && (
            <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-rose-100">
              This text is too long to finish inside this cue. Shorten it or extend the cue duration.
            </p>
          )}

          <div className="grid grid-cols-3 gap-4">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-muted">Start seconds</span>
              <input
                value={start}
                onChange={(event) => setStart(event.target.value)}
                className="h-11 w-full rounded-md border border-white/10 bg-slate-950/80 px-3 text-sm text-ink outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-muted">End seconds</span>
              <input
                value={end}
                onChange={(event) => setEnd(event.target.value)}
                className="h-11 w-full rounded-md border border-white/10 bg-slate-950/80 px-3 text-sm text-ink outline-none focus:border-accent"
              />
            </label>
            <div>
              <span className="mb-2 block text-sm font-medium text-muted">Duration</span>
              <div className="flex h-11 items-center rounded-md border border-white/10 bg-white/5 px-3 text-sm text-ink">
                {duration.toFixed(3)}s
              </div>
            </div>
          </div>

          {error && <p className="text-sm text-danger">{error}</p>}
        </div>

        <div className="flex justify-end gap-3 border-t border-white/10 px-5 py-4">
          <button onClick={onClose} className="rounded-md border border-white/10 bg-white/5 px-4 py-2 text-sm text-ink hover:bg-white/10">
            Cancel
          </button>
          <button onClick={applyChanges} className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-300">
            Apply changes
          </button>
        </div>
      </div>
    </div>
  );
}
