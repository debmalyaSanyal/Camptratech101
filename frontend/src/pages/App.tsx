import { useEffect, useRef, useState } from "react";
import { Bot, Captions, Download, Minus, Plus, Redo2, Save, Scissors, SlidersHorizontal, Undo2, Upload, Volume2, Wrench } from "lucide-react";
import { motion } from "framer-motion";

import { AutomationPanel } from "../components/AutomationPanel";
import { ConflictBanner } from "../components/ConflictBanner";
import { CueEditorModal } from "../components/CueEditorModal";
import { DownloadsPanel } from "../components/DownloadsPanel";
import { SpeechFitBanner } from "../components/SpeechFitBanner";
import { ToolbarButton } from "../components/ToolbarButton";
import { UploadPanel } from "../components/UploadPanel";
import { useKeyboardShortcuts } from "../hooks/useKeyboardShortcuts";
import { useSubtitleVoiceOver } from "../hooks/useSubtitleVoiceOver";
import { VideoPreview } from "../player/VideoPreview";
import { API_BASE, getExportProgress, saveTimeline, startExport } from "../services/api";
import { useEditorStore } from "../store/editorStore";
import { TimelineEditor } from "../timeline/TimelineEditor";
import type { ExportProgress } from "../types";
import { findSpeechFitIssues } from "../utils/speechFit";

export function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const exportPollRef = useRef<number | null>(null);
  const exportSocketRef = useRef<WebSocket | null>(null);
  const {
    conflictCueIds,
    project,
    redo,
    resetProject,
    setCurrentTime,
    setPlaybackSpeed,
    setProject,
    setSubtitlesVisible,
    setVoiceOverEnabled,
    setVoiceGender,
    setZoom,
    subtitlesVisible,
    playbackSpeed,
    tracks,
    undo,
    voiceGender,
    voiceOverEnabled,
    zoom
  } = useEditorStore();
  const [exportMode, setExportMode] = useState<"hardcode" | "soft">("hardcode");
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [editingCueId, setEditingCueId] = useState<string | null>(null);
  const [workMode, setWorkMode] = useState<"manual" | "ai">("ai");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useKeyboardShortcuts(videoRef);
  useSubtitleVoiceOver();

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (project) void saveTimeline(project.id, tracks).catch(() => undefined);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [project, tracks]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    return () => {
      if (exportPollRef.current) window.clearInterval(exportPollRef.current);
      exportSocketRef.current?.close();
    };
  }, []);

  async function persist() {
    if (!project) return;
    setSaving(true);
    try {
      const updated = await saveTimeline(project.id, tracks);
      setProject(updated);
    } finally {
      setSaving(false);
    }
  }

  function startNewUpload() {
    if (exportPollRef.current) window.clearInterval(exportPollRef.current);
    exportPollRef.current = null;
    exportSocketRef.current?.close();
    exportSocketRef.current = null;
    videoRef.current?.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setEditingCueId(null);
    setExportProgress(null);
    setExportError("");
    setExporting(false);
    resetProject();
  }

  async function exportVideo() {
    if (!project || conflictCueIds.size) return;
    if (voiceOverEnabled) {
      const speechIssues = findSpeechFitIssues(tracks);
      if (speechIssues.length) {
        setExportError("Some cues are too long for voice-over. Open those cues and reduce the text or increase their duration.");
        setExportProgress({ export_id: "", status: "failed", progress: 0 });
        return;
      }
    }
    setExporting(true);
    setExportError("");
    setExportProgress({ export_id: "", status: "queued", progress: 0 });
    if (exportPollRef.current) window.clearInterval(exportPollRef.current);
    exportSocketRef.current?.close();
    try {
      await persist();
      const job = await startExport(project.id, exportMode, {
        includeVoiceover: voiceOverEnabled,
        voiceGender,
        playbackSpeed
      });
      setExportProgress({ export_id: job.export_id, status: "queued", progress: 0 });
      const wsUrl = API_BASE.replace(/^http/, "ws") + `/ws/export-progress/${job.export_id}`;
      const ws = new WebSocket(wsUrl);
      exportSocketRef.current = ws;
      ws.onmessage = (event) => setExportProgress(JSON.parse(event.data));
      exportPollRef.current = window.setInterval(async () => {
        try {
          const progress = await getExportProgress(job.export_id);
          setExportProgress(progress);
          if (progress.status === "complete" || progress.status === "failed") {
            if (exportPollRef.current) window.clearInterval(exportPollRef.current);
            exportPollRef.current = null;
            ws.close();
            exportSocketRef.current = null;
            setExporting(false);
            if (progress.status === "failed") setExportError(progress.error ?? "Export failed.");
          }
        } catch (err: any) {
          if (exportPollRef.current) window.clearInterval(exportPollRef.current);
          exportPollRef.current = null;
          ws.close();
          exportSocketRef.current = null;
          setExporting(false);
          setExportError(err.response?.data?.detail ?? "Could not read export progress.");
        }
      }, 1200);
    } catch (err: any) {
      setExporting(false);
      setExportError(err.response?.data?.detail ?? "Export failed.");
    }
  }

  if (!project) return <UploadPanel />;

  return (
    <div className="flex h-screen w-screen min-w-0 flex-col overflow-hidden bg-[#0b0e13] text-ink">
      <header className="relative z-50 flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-950/90 px-4 py-2 backdrop-blur">
        <div className="min-w-0 flex-1 basis-64">
          <p className="truncate text-sm font-semibold">{project.name}</p>
          <p className="truncate text-xs text-muted">{project.videoName}</p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          <button
            onClick={startNewUpload}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-sm text-ink hover:bg-white/10"
          >
            <Upload className="h-4 w-4" /> New upload
          </button>
          <button
            onClick={() => setWorkMode(workMode === "manual" ? "ai" : "manual")}
            className={`inline-flex h-10 items-center gap-2 rounded-md border px-3 text-sm ${
              workMode === "ai" ? "border-accent/60 bg-accent/15 text-ink" : "border-white/10 bg-white/5 text-ink"
            }`}
          >
            {workMode === "ai" ? <Bot className="h-4 w-4" /> : <Wrench className="h-4 w-4" />}
            {workMode === "ai" ? "AI mode" : "Manual mode"}
          </button>
          <DownloadsPanel />
          <ToolbarButton icon={<Undo2 className="h-4 w-4" />} label="Undo" onClick={undo} />
          <ToolbarButton icon={<Redo2 className="h-4 w-4" />} label="Redo" onClick={redo} />
          <div className="relative">
            <button
              onClick={() => setSettingsOpen(!settingsOpen)}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-sm text-ink hover:bg-white/10"
            >
              <SlidersHorizontal className="h-4 w-4" /> Settings
            </button>
            {settingsOpen && (
              <div className="fixed right-4 top-16 z-[100] w-[min(20rem,calc(100vw-2rem))] rounded-lg border border-white/10 bg-[#121821] p-4 shadow-2xl">
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-sm font-semibold text-ink">Preview and export</p>
                  <span className="text-xs text-muted">{playbackSpeed}x</span>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm text-ink">
                      <Captions className="h-4 w-4 text-accent" /> Subtitles
                    </div>
                    <button
                      onClick={() => setSubtitlesVisible(!subtitlesVisible)}
                      className={`rounded-md border px-3 py-1.5 text-xs ${
                        subtitlesVisible ? "border-accent/60 bg-accent/15 text-ink" : "border-white/10 bg-white/5 text-muted"
                      }`}
                    >
                      {subtitlesVisible ? "On" : "Off"}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm text-ink">
                      <Volume2 className="h-4 w-4 text-accent" /> Voice-over
                    </div>
                    <button
                      onClick={() => setVoiceOverEnabled(!voiceOverEnabled)}
                      className={`rounded-md border px-3 py-1.5 text-xs ${
                        voiceOverEnabled ? "border-accent/60 bg-accent/15 text-ink" : "border-white/10 bg-white/5 text-muted"
                      }`}
                    >
                      {voiceOverEnabled ? "On" : "Off"}
                    </button>
                  </div>

                  <label className="block">
                    <span className="mb-2 block text-xs font-medium text-muted">Voice</span>
                    <select
                      value={voiceGender}
                      onChange={(event) => setVoiceGender(event.target.value as "female" | "male")}
                      disabled={!voiceOverEnabled}
                      className="h-10 w-full rounded-md border border-white/10 bg-slate-950/80 px-3 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <option value="female">Female voice</option>
                      <option value="male">Male voice</option>
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="mb-2 block text-xs font-medium text-muted">Playback</span>
                      <select
                        value={playbackSpeed}
                        onChange={(event) => setPlaybackSpeed(Number(event.target.value))}
                        className="h-10 w-full rounded-md border border-white/10 bg-slate-950/80 px-3 text-sm"
                      >
                        <option value={0.5}>0.5x</option>
                        <option value={1}>1x</option>
                        <option value={1.5}>1.5x</option>
                        <option value={2}>2x</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-xs font-medium text-muted">Export</span>
                      <select
                        value={exportMode}
                        onChange={(event) => setExportMode(event.target.value as "hardcode" | "soft")}
                        className="h-10 w-full rounded-md border border-white/10 bg-slate-950/80 px-3 text-sm"
                      >
                        <option value="hardcode">Hardcoded</option>
                        <option value="soft">Soft subtitle</option>
                      </select>
                    </label>
                  </div>

                  <div>
                    <span className="mb-2 block text-xs font-medium text-muted">Timeline zoom</span>
                    <div className="flex items-center gap-2">
                      <ToolbarButton icon={<Minus className="h-4 w-4" />} label="Zoom out" onClick={() => setZoom(zoom - 12)} />
                      <div className="h-2 flex-1 overflow-hidden rounded bg-white/10">
                        <div className="h-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, (zoom / 240) * 100))}%` }} />
                      </div>
                      <ToolbarButton icon={<Plus className="h-4 w-4" />} label="Zoom in" onClick={() => setZoom(zoom + 12)} />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          <button onClick={persist} className="inline-flex h-10 items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-sm hover:bg-white/10">
            <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save"}
          </button>
          <button
            onClick={exportVideo}
            disabled={conflictCueIds.size > 0 || exporting}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-slate-950 hover:bg-sky-300 disabled:opacity-40"
          >
            <Scissors className="h-4 w-4" /> {exporting ? "Exporting..." : "Export"}
          </button>
        </div>
      </header>
      <ConflictBanner count={conflictCueIds.size} />
      <SpeechFitBanner tracks={tracks} voiceOverEnabled={voiceOverEnabled} />
      <main className="flex min-h-0 min-w-0 flex-1">
        <div className="grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(320px,44vh)_1fr]">
          <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="h-full min-h-[360px] border-b border-white/10 bg-black">
            <VideoPreview ref={videoRef} />
          </motion.section>
          <TimelineEditor
            onEditCue={setEditingCueId}
            onSeek={(time) => {
              if (videoRef.current) videoRef.current.currentTime = time;
              setCurrentTime(time);
            }}
          />
        </div>
        {workMode === "ai" && <AutomationPanel />}
      </main>
      <CueEditorModal cueId={editingCueId} onClose={() => setEditingCueId(null)} />
      {exportProgress && (
        <div className="border-t border-white/10 bg-slate-950 px-4 py-3 text-sm">
          <div className="flex items-center justify-between">
            <span>Export {exportProgress.status}: {Math.round(exportProgress.progress)}%</span>
            {exportProgress.download_url && (
              <a className="inline-flex items-center gap-2 text-accent" href={`${API_BASE}${exportProgress.download_url}`}>
                <Download className="h-4 w-4" /> Download
              </a>
            )}
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded bg-white/10">
            <div className="h-full bg-ok transition-all" style={{ width: `${exportProgress.progress}%` }} />
          </div>
          {exportProgress.error && <p className="mt-2 text-danger">{exportProgress.error}</p>}
          {exportError && <p className="mt-2 whitespace-pre-wrap text-danger">{exportError}</p>}
        </div>
      )}
    </div>
  );
}
