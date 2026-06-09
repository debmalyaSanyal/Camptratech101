export type Cue = {
  id: string;
  sequence: number;
  start: number;
  end: number;
  text: string;
};

export type SubtitleTrack = {
  id: string;
  name: string;
  position: number;
  cues: Cue[];
};

export type Project = {
  id: string;
  name: string;
  videoName: string;
  videoUrl: string;
  duration: number;
  tracks: SubtitleTrack[];
};

export type ApiProject = {
  id: string;
  name: string;
  video_name: string;
  video_url: string;
  duration: number;
  tracks: SubtitleTrack[];
  warnings?: string[];
};

export type ExportProgress = {
  export_id: string;
  status: "queued" | "processing" | "complete" | "failed" | "expired";
  progress: number;
  download_url?: string;
  error?: string;
};

export type AutomationProposal = {
  proposal_id: string;
  quote: string;
  actions: string[];
  confidence: number;
};

export type DownloadItem = {
  export_id: string;
  project_id: string;
  project_name: string;
  mode: string;
  include_voiceover: boolean;
  voice_gender: string;
  playback_speed: number;
  created_at: string;
  expires_at: string;
  download_url: string;
};
