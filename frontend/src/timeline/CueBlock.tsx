import { Rnd } from "react-rnd";

import type { Cue } from "../types";
import { secondsToPx, pxToSeconds } from "../utils/time";
import { useEditorStore } from "../store/editorStore";

type Props = {
  cue: Cue;
  zoom: number;
  top: number;
  conflict: boolean;
  onEdit: (cueId: string) => void;
};

export function CueBlock({ cue, zoom, top, conflict, onEdit }: Props) {
  const { selectCue, selectedCueId, updateCue } = useEditorStore();
  const selected = selectedCueId === cue.id;
  const width = Math.max(18, secondsToPx(cue.end - cue.start, zoom));

  return (
    <Rnd
      bounds="parent"
      dragAxis="x"
      size={{ width, height: 42 }}
      position={{ x: secondsToPx(cue.start, zoom), y: top }}
      dragGrid={[Math.max(1, zoom / 10), 1]}
      style={{ zIndex: selected ? 20 : 10, cursor: "grab", touchAction: "none" }}
      enableResizing={{ left: true, right: true, top: false, bottom: false, topLeft: false, topRight: false, bottomLeft: false, bottomRight: false }}
      onClick={() => selectCue(cue.id)}
      onDoubleClick={() => {
        selectCue(cue.id);
        onEdit(cue.id);
      }}
      onDragStop={(_, data) => {
        const duration = cue.end - cue.start;
        const start = Math.max(0, pxToSeconds(data.x, zoom));
        updateCue(cue.id, { start, end: start + duration });
      }}
      onDrag={(_, data) => {
        const duration = cue.end - cue.start;
        const start = Math.max(0, pxToSeconds(data.x, zoom));
        updateCue(cue.id, { start, end: start + duration }, false);
      }}
      onResizeStop={(_, __, ref, ___, position) => {
        const start = Math.max(0, pxToSeconds(position.x, zoom));
        const end = start + pxToSeconds(ref.offsetWidth, zoom);
        updateCue(cue.id, { start, end });
      }}
      className={`group overflow-hidden rounded-md border text-sm shadow-lg transition ${
        conflict
          ? "border-danger bg-danger/40"
          : selected
            ? "border-accent bg-sky-400/30"
            : "border-cyan-200/20 bg-cyan-400/20 hover:border-accent/70"
      }`}
    >
      <div className="flex h-full items-center truncate px-3 text-xs font-medium text-ink">{cue.text}</div>
    </Rnd>
  );
}
