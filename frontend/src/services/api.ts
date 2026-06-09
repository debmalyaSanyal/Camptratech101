import axios from "axios";

import type { ApiProject, AutomationProposal, DownloadItem, ExportProgress, Project, SubtitleTrack } from "../types";

export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

const client = axios.create({ baseURL: API_BASE });

export function normalizeProject(project: ApiProject): Project {
  return {
    id: project.id,
    name: project.name,
    videoName: project.video_name,
    videoUrl: project.video_url.startsWith("http") ? project.video_url : `${API_BASE}${project.video_url}`,
    duration: project.duration,
    tracks: project.tracks
  };
}

export async function uploadProject(video: File, subtitles: File[], onProgress: (value: number) => void) {
  const data = new FormData();
  data.append("video", video);
  for (const subtitle of subtitles) data.append("subtitles", subtitle);
  data.append("name", video.name.replace(/\.[^.]+$/, ""));
  const response = await client.post<ApiProject>("/upload", data, {
    onUploadProgress(event) {
      if (event.total) onProgress(Math.round((event.loaded / event.total) * 100));
    }
  });
  return { project: normalizeProject(response.data), warnings: response.data.warnings ?? [] };
}

export async function saveTimeline(projectId: string, tracks: SubtitleTrack[]) {
  const response = await client.post<ApiProject>("/save-timeline", { project_id: projectId, tracks });
  return normalizeProject(response.data);
}

export async function startExport(
  projectId: string,
  mode: "hardcode" | "soft",
  options: { includeVoiceover: boolean; voiceGender: "female" | "male"; playbackSpeed: number }
) {
  const response = await client.post<{ export_id: string; status: string }>("/export", {
    project_id: projectId,
    mode,
    include_voiceover: options.includeVoiceover,
    voice_gender: options.voiceGender,
    playback_speed: options.playbackSpeed
  });
  return response.data;
}

export async function getExportProgress(exportId: string) {
  const response = await client.get<ExportProgress>(`/export-progress/${exportId}`);
  return response.data;
}

export async function getAutomationProposal(projectId: string, prompt: string) {
  const response = await client.post<AutomationProposal>("/automation/proposal", {
    project_id: projectId,
    prompt
  });
  return response.data;
}

export async function applyAutomationPrompt(projectId: string, prompt: string, proposalId?: string) {
  const response = await client.post<ApiProject & { summary: string; actions: string[] }>("/automation/apply", {
    project_id: projectId,
    prompt,
    proposal_id: proposalId
  });
  return {
    project: normalizeProject(response.data),
    summary: response.data.summary,
    actions: response.data.actions
  };
}

export async function listDownloads() {
  const response = await client.get<DownloadItem[]>("/downloads");
  return response.data;
}

export async function generateSrtFromAudio(projectId: string) {
  const response = await client.post<ApiProject>("/transcription/generate-srt", {
    project_id: projectId
  });
  return normalizeProject(response.data);
}
