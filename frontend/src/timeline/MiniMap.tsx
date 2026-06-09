import { useEditorStore } from "../store/editorStore";
import { secondsToPx } from "../utils/time";

export function MiniMap() {
  const { currentTime, project, tracks } = useEditorStore();
  if (!project) return null;
  return (
    <div className="h-12 border-t border-white/10 bg-slate-950/80 px-4 py-3">
      <div className="relative h-4 overflow-hidden rounded bg-white/10">
        {tracks.flatMap((track, trackIndex) =>
          track.cues.map((cue) => (
            <div
              key={cue.id}
              className="absolute h-1 rounded bg-accent/70"
              style={{
                left: `${(cue.start / project.duration) * 100}%`,
                width: `${((cue.end - cue.start) / project.duration) * 100}%`,
                top: 2 + trackIndex * 4
              }}
            />
          ))
        )}
        <div className="absolute top-0 h-full w-0.5 bg-white" style={{ left: `${(currentTime / project.duration) * 100}%` }} />
      </div>
    </div>
  );
}
