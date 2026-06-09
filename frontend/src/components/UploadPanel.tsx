import { useState } from "react";
import { useDropzone } from "react-dropzone";
import { UploadCloud } from "lucide-react";

import { uploadProject } from "../services/api";
import { useEditorStore } from "../store/editorStore";

const videoPattern = /\.(mp4|mov|webm)$/i;
const srtPattern = /\.srt$/i;
const maxVideoBytes = 2 * 1024 * 1024 * 1024;

export function UploadPanel() {
  const setProject = useEditorStore((state) => state.setProject);
  const [video, setVideo] = useState<File | null>(null);
  const [subtitles, setSubtitles] = useState<File[]>([]);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const dropzone = useDropzone({
    onDrop(files) {
      setError("");
      const nextVideo = files.find((file) => videoPattern.test(file.name));
      const nextSubtitles = files.filter((file) => srtPattern.test(file.name));
      const unsupported = files.filter((file) => !videoPattern.test(file.name) && !srtPattern.test(file.name));
      if (nextVideo && nextVideo.size > maxVideoBytes) {
        setError("Video limit is 2 GB. Choose a smaller file or compress the video first.");
        return;
      }
      if (nextVideo) setVideo(nextVideo);
      if (nextSubtitles.length) setSubtitles((current) => [...current, ...nextSubtitles]);
      if (unsupported.length) {
        setError(`Unsupported file type: ${unsupported.map((file) => file.name).join(", ")}`);
      }
    }
  });

  async function submit() {
    if (!video) {
      setError("Upload one video file. SRT files are optional.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await uploadProject(video, subtitles, setProgress);
      setWarnings(result.warnings);
      setProject(result.project);
    } catch (err: any) {
      setError(err.response?.data?.detail ?? "Upload failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto grid min-h-screen max-w-5xl place-items-center px-6 py-12">
      <div className="w-full">
        <div className="mb-8">
          <p className="text-sm uppercase tracking-[0.28em] text-accent">Subtitle Timeline Studio</p>
          <h1 className="mt-3 text-4xl font-semibold text-ink">Upload media and start editing</h1>
        </div>
        <div
          {...dropzone.getRootProps()}
          className="flex min-h-72 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-white/20 bg-panel p-10 text-center shadow-glow backdrop-blur"
        >
          <input {...dropzone.getInputProps()} />
          <UploadCloud className="mb-5 h-12 w-12 text-accent" />
          <p className="text-lg font-medium text-ink">Drop MP4, MOV, WebM, and optional SRT files here</p>
          <p className="mt-2 text-sm text-muted">Video limit is 2 GB. You can upload SRT now or generate it from video audio later.</p>
        </div>
        <div className="mt-5 grid gap-4 text-sm text-muted md:grid-cols-2">
          <div className="rounded-md border border-white/10 bg-white/5 p-4">Video: {video?.name ?? "None selected"}</div>
          <div className="rounded-md border border-white/10 bg-white/5 p-4">
            SRT files: {subtitles.length ? subtitles.map((file) => file.name).join(", ") : "None selected"}
          </div>
        </div>
        {progress > 0 && <div className="mt-4 h-2 overflow-hidden rounded bg-white/10"><div className="h-full bg-accent" style={{ width: `${progress}%` }} /></div>}
        {warnings.map((warning) => (
          <p key={warning} className="mt-3 text-sm text-yellow-200">{warning}</p>
        ))}
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        <button
          onClick={submit}
          disabled={loading}
          className="mt-6 rounded-md bg-accent px-5 py-3 font-semibold text-slate-950 transition hover:bg-sky-300 disabled:opacity-50"
        >
          {loading ? "Uploading..." : "Open timeline"}
        </button>
      </div>
    </section>
  );
}
