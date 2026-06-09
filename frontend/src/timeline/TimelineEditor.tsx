import { Stage, Layer, Line } from "react-konva";

import { CueBlock } from "./CueBlock";
import { MiniMap } from "./MiniMap";
import { TimeRuler } from "./TimeRuler";
import { useEditorStore } from "../store/editorStore";
import { secondsToPx } from "../utils/time";

export function TimelineEditor({ onEditCue, onSeek }: { onEditCue: (cueId: string) => void; onSeek: (time: number) => void }) {
  const { conflictCueIds, currentTime, project, tracks, zoom } = useEditorStore();
  if (!project) return null;
  const width = Math.max(1200, secondsToPx(project.duration || 60, zoom));
  const rowHeight = 64;
  const totalHeight = 48 + rowHeight * (tracks.length + 1);
  const cueBlocks = tracks.flatMap((track, trackIndex) =>
    track.cues.map((cue) => (
      <CueBlock
        key={cue.id}
        cue={cue}
        zoom={zoom}
        top={70 + trackIndex * rowHeight}
        conflict={conflictCueIds.has(cue.id)}
        onEdit={onEditCue}
      />
    ))
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col border-t border-white/10 bg-[#0e1117]">
      <div className="flex items-center border-b border-white/10 bg-slate-950/70 text-xs text-muted">
        <div className="w-48 shrink-0 px-4">Tracks</div>
        <div className="min-w-0 flex-1 overflow-x-auto" onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          onSeek((event.clientX - rect.left + event.currentTarget.scrollLeft) / zoom);
        }}>
          <TimeRuler duration={project.duration || 60} zoom={zoom} />
        </div>
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-auto">
        <div className="flex">
          <div className="w-48 shrink-0 bg-slate-950/80 text-sm text-muted">
            <div className="flex h-16 items-center border-b border-white/10 px-4 text-ink">Video</div>
            {tracks.map((track) => (
              <div key={track.id} className="flex h-16 items-center border-b border-white/10 px-4">{track.name}</div>
            ))}
          </div>
          <div className="relative" style={{ width, height: totalHeight }}>
            <Stage width={width} height={totalHeight} listening={false} style={{ pointerEvents: "none" }}>
              <Layer>
                {Array.from({ length: Math.ceil((project.duration || 60) / 1) + 1 }, (_, i) => (
                  <Line key={i} points={[i * zoom, 0, i * zoom, totalHeight]} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
                ))}
              </Layer>
            </Stage>
            <div className="absolute inset-0 z-10">
              <div className="h-16 border-b border-white/10 bg-white/[0.02]" />
              {tracks.map((track, trackIndex) => (
                <div key={track.id} className="h-16 border-b border-white/10 bg-white/[0.015]" />
              ))}
              {cueBlocks}
              <div className="absolute top-0 h-full w-0.5 bg-accent shadow-glow" style={{ left: secondsToPx(currentTime, zoom) }} />
            </div>
          </div>
        </div>
      </div>
      <MiniMap />
    </div>
  );
}
