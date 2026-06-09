import { create } from "zustand";

import type { Cue, Project, SubtitleTrack } from "../types";
import { findConflictCueIds } from "../utils/conflicts";
import { clamp } from "../utils/time";

type Snapshot = Pick<EditorState, "tracks" | "selectedCueId" | "zoom">;

export type VoiceGender = "female" | "male";

type EditorState = {
  project: Project | null;
  tracks: SubtitleTrack[];
  selectedCueId: string | null;
  currentTime: number;
  isPlaying: boolean;
  playbackSpeed: number;
  subtitlesVisible: boolean;
  voiceOverEnabled: boolean;
  voiceGender: VoiceGender;
  zoom: number;
  history: Snapshot[];
  future: Snapshot[];
  conflictCueIds: Set<string>;
  setProject: (project: Project) => void;
  resetProject: () => void;
  setCurrentTime: (time: number) => void;
  setPlaying: (value: boolean) => void;
  setPlaybackSpeed: (value: number) => void;
  setSubtitlesVisible: (value: boolean) => void;
  setVoiceOverEnabled: (value: boolean) => void;
  setVoiceGender: (value: VoiceGender) => void;
  setZoom: (zoom: number) => void;
  selectCue: (cueId: string | null) => void;
  updateCue: (cueId: string, patch: Partial<Cue>, pushHistory?: boolean) => void;
  deleteCue: (cueId: string) => void;
  nudgeSelected: (delta: number) => void;
  undo: () => void;
  redo: () => void;
};

const snapshot = (state: EditorState): Snapshot => ({
  tracks: structuredClone(state.tracks),
  selectedCueId: state.selectedCueId,
  zoom: state.zoom
});

const withConflicts = (tracks: SubtitleTrack[]) => findConflictCueIds(tracks);

export const useEditorStore = create<EditorState>((set, get) => ({
  project: null,
  tracks: [],
  selectedCueId: null,
  currentTime: 0,
  isPlaying: false,
  playbackSpeed: 1,
  subtitlesVisible: true,
  voiceOverEnabled: false,
  voiceGender: "female",
  zoom: 70,
  history: [],
  future: [],
  conflictCueIds: new Set(),
  setProject: (project) =>
    set({
      project,
      tracks: project.tracks,
      selectedCueId: null,
      currentTime: 0,
      conflictCueIds: withConflicts(project.tracks),
      history: [],
      future: []
    }),
  resetProject: () =>
    set({
      project: null,
      tracks: [],
      selectedCueId: null,
      currentTime: 0,
      isPlaying: false,
      playbackSpeed: 1,
      subtitlesVisible: true,
      voiceOverEnabled: false,
      voiceGender: "female",
      zoom: 70,
      history: [],
      future: [],
      conflictCueIds: new Set()
    }),
  setCurrentTime: (time) => set({ currentTime: time }),
  setPlaying: (value) => set({ isPlaying: value }),
  setPlaybackSpeed: (value) => set({ playbackSpeed: value }),
  setSubtitlesVisible: (value) => set({ subtitlesVisible: value }),
  setVoiceOverEnabled: (value) => set({ voiceOverEnabled: value }),
  setVoiceGender: (value) => set({ voiceGender: value }),
  setZoom: (zoom) =>
    set((state) => {
      const history = [...state.history, snapshot(state)].slice(-20);
      return { zoom: clamp(zoom, 24, 240), history, future: [] };
    }),
  selectCue: (cueId) => set({ selectedCueId: cueId }),
  updateCue: (cueId, patch, pushHistory = true) =>
    set((state) => {
      const history = pushHistory ? [...state.history, snapshot(state)].slice(-20) : state.history;
      const tracks = state.tracks.map((track) => ({
        ...track,
        cues: track.cues.map((cue) => {
          if (cue.id !== cueId) return cue;
          const next = { ...cue, ...patch };
          if (next.end <= next.start) next.end = next.start + 0.1;
          return next;
        })
      }));
      return { tracks, history, future: [], conflictCueIds: withConflicts(tracks) };
    }),
  deleteCue: (cueId) =>
    set((state) => {
      const tracks = state.tracks.map((track) => ({ ...track, cues: track.cues.filter((cue) => cue.id !== cueId) }));
      return {
        tracks,
        selectedCueId: null,
        history: [...state.history, snapshot(state)].slice(-20),
        future: [],
        conflictCueIds: withConflicts(tracks)
      };
    }),
  nudgeSelected: (delta) => {
    const state = get();
    if (!state.selectedCueId) return;
    const cue = state.tracks.flatMap((track) => track.cues).find((item) => item.id === state.selectedCueId);
    if (!cue) return;
    const duration = cue.end - cue.start;
    const start = Math.max(0, cue.start + delta);
    state.updateCue(cue.id, { start, end: start + duration });
  },
  undo: () =>
    set((state) => {
      const previous = state.history[state.history.length - 1];
      if (!previous) return state;
      const history = state.history.slice(0, -1);
      const future = [snapshot(state), ...state.future].slice(0, 20);
      return { ...previous, history, future, conflictCueIds: withConflicts(previous.tracks) };
    }),
  redo: () =>
    set((state) => {
      const next = state.future[0];
      if (!next) return state;
      return {
        ...next,
        history: [...state.history, snapshot(state)].slice(-20),
        future: state.future.slice(1),
        conflictCueIds: withConflicts(next.tracks)
      };
    })
}));
