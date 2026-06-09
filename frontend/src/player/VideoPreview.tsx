import { forwardRef, useState } from "react";

import { API_BASE } from "../services/api";
import { useEditorStore } from "../store/editorStore";

export const VideoPreview = forwardRef<HTMLVideoElement>((_, ref) => {
  const { currentTime, project, setCurrentTime, setPlaying, subtitlesVisible, tracks } = useEditorStore();
  const [status, setStatus] = useState("Loading video preview...");
  const [error, setError] = useState("");
  const [dimensions, setDimensions] = useState("");
  const activeCues = tracks.flatMap((track) =>
    track.cues.filter((cue) => currentTime >= cue.start && currentTime <= cue.end)
  );

  if (!project) return null;
  return (
    <div className="relative h-full min-h-[360px] overflow-hidden bg-black">
      <video
        key={project.videoUrl}
        ref={ref}
        src={project.videoUrl}
        className="block h-full min-h-[360px] w-full bg-black object-contain"
        preload="auto"
        playsInline
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          setDimensions(`${video.videoWidth} x ${video.videoHeight}`);
          setStatus("Video loaded. Press play to preview.");
          setError("");
        }}
        onCanPlay={() => {
          setStatus("Ready");
          setError("");
        }}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={(event) => {
          const code = event.currentTarget.error?.code;
          const message =
            code === 4
              ? "This MP4 loaded from the server, but the browser cannot decode its video codec."
              : "The video preview could not be loaded.";
          setError(message);
          setStatus("Preview unavailable");
        }}
        controls
      />
      {(status !== "Ready" || error) && (
        <div className="pointer-events-none absolute left-4 top-4 max-w-lg rounded bg-black/75 px-3 py-2 text-xs text-slate-200">
          <div>{error || status}</div>
          {dimensions && <div className="mt-1 text-muted">Detected size: {dimensions}</div>}
        </div>
      )}
      {error && (
        <a
          href={project.videoUrl}
          target="_blank"
          rel="noreferrer"
          className="absolute left-4 top-20 rounded bg-accent px-3 py-2 text-xs font-semibold text-slate-950"
        >
          Open video directly
        </a>
      )}
      {subtitlesVisible && (
        <div className="pointer-events-none absolute inset-x-0 bottom-12 flex flex-col items-center gap-2 px-10">
          {activeCues.map((cue) => (
            <div key={cue.id} className="max-w-4xl rounded bg-black/70 px-4 py-2 text-center text-2xl font-semibold text-white">
              {cue.text}
            </div>
          ))}
        </div>
      )}
      <div className="absolute right-4 top-4 rounded bg-black/60 px-3 py-1 text-xs text-muted">
        Source: {project.videoUrl.replace(API_BASE, "")}
      </div>
    </div>
  );
});
