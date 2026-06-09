import { useEffect, useRef } from "react";

import { useEditorStore } from "../store/editorStore";
import type { VoiceGender } from "../store/editorStore";

const femaleHints = ["female", "woman", "zira", "jenny", "aria", "susan", "samantha", "victoria", "karen", "moira", "tessa"];
const maleHints = ["male", "man", "david", "mark", "guy", "alex", "daniel", "fred", "tom", "george", "ravi"];

function pickVoice(gender: VoiceGender): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const englishVoices = voices.filter((voice) => voice.lang.toLowerCase().startsWith("en"));
  const candidates = englishVoices.length ? englishVoices : voices;
  const hints = gender === "female" ? femaleHints : maleHints;
  return candidates.find((voice) => hints.some((hint) => voice.name.toLowerCase().includes(hint))) ?? candidates[0];
}

export function useSubtitleVoiceOver() {
  const { currentTime, isPlaying, playbackSpeed, tracks, voiceGender, voiceOverEnabled } = useEditorStore();
  const spokenCueIds = useRef<Set<string>>(new Set());
  const lastTime = useRef(0);
  const lastVoiceConfig = useRef(`${voiceGender}-${playbackSpeed}-${voiceOverEnabled}`);
  const voicesReady = useRef(false);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const voiceConfig = `${voiceGender}-${playbackSpeed}-${voiceOverEnabled}`;
    if (voiceConfig !== lastVoiceConfig.current) {
      spokenCueIds.current.clear();
      window.speechSynthesis.cancel();
      lastVoiceConfig.current = voiceConfig;
    }
    if (!voiceOverEnabled || !isPlaying) {
      window.speechSynthesis.cancel();
      return;
    }

    if (currentTime < lastTime.current - 0.5) {
      spokenCueIds.current.clear();
    }
    lastTime.current = currentTime;

    const activeCue = tracks
      .flatMap((track) => track.cues)
      .sort((a, b) => a.start - b.start)
      .find((cue) => currentTime >= cue.start && currentTime <= cue.end && !spokenCueIds.current.has(cue.id));

    if (!activeCue) return;

    spokenCueIds.current.add(activeCue.id);
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(activeCue.text);
    const voice = pickVoice(voiceGender);
    if (voice) utterance.voice = voice;
    utterance.rate = Math.min(2, Math.max(0.45, playbackSpeed));
    utterance.pitch = voiceGender === "female" ? 1.08 : 0.92;
    utterance.volume = 1;
    window.speechSynthesis.speak(utterance);
  }, [currentTime, isPlaying, playbackSpeed, tracks, voiceGender, voiceOverEnabled]);

  useEffect(() => {
    if (!voiceOverEnabled && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [voiceOverEnabled]);

  useEffect(() => {
    if ("speechSynthesis" in window) {
      const loadVoices = () => {
        window.speechSynthesis.getVoices();
        voicesReady.current = true;
      };
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
      return () => {
        window.speechSynthesis.onvoiceschanged = null;
      };
    }
  }, []);

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);
}
