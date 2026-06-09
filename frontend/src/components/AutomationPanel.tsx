import { useEffect, useMemo, useState } from "react";
import { Bot, Check, FileAudio, Loader2, Mic, Send, Sparkles, X } from "lucide-react";

import { applyAutomationPrompt, generateSrtFromAudio, getAutomationProposal } from "../services/api";
import { useEditorStore } from "../store/editorStore";
import type { AutomationProposal } from "../types";

type SpeechRecognitionConstructor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type PromptSettings = {
  actions: string[];
  hasSettings: boolean;
  hasTimelineChanges: boolean;
  voiceGender?: "female" | "male";
  voiceOverEnabled?: boolean;
  subtitlesVisible?: boolean;
  playbackSpeed?: number;
};

const hasAny = (value: string, phrases: string[]) => phrases.some((phrase) => value.includes(phrase));

function normalizePrompt(prompt: string) {
  return prompt.toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();
}

function readPromptSettings(rawPrompt: string): PromptSettings {
  const lower = normalizePrompt(rawPrompt);
  const actions: string[] = [];
  const settings: PromptSettings = {
    actions,
    hasSettings: false,
    hasTimelineChanges: hasAny(lower, [
      "overlap",
      "conflict",
      "fix cue",
      "fix subtitle",
      "shift",
      "move cue",
      "move subtitle",
      "delay",
      "shorten",
      "too long",
      "delete cue",
      "remove cue",
      "sort cue",
      "timeline"
    ])
  };

  const voiceOff =
    /\b(turn off|switch off|disable|stop|mute|remove|no|without)\s+(the\s+)?(voice over|voiceover|voice|narration|audio narration)\b/.test(lower) ||
    /\b(voice over|voiceover|narration)\s+(off|disabled|muted)\b/.test(lower);
  const voiceOn =
    /\b(turn on|switch on|enable|start|use|add|play|read|speak)\s+(the\s+)?(voice over|voiceover|voice|narration|audio narration|subtitles aloud)\b/.test(lower) ||
    /\b(voice over|voiceover|narration)\s+(on|enabled)\b/.test(lower) ||
    lower.includes("read subtitles aloud");

  const explicitFemaleTarget = /\b(to|into)\s+(a\s+)?(female|woman|girl|lady)\b/.test(lower);
  const explicitMaleTarget = /\b(to|into)\s+(a\s+)?(male|man|boy|guy)\b/.test(lower);
  const wantsFemale =
    /\b(to|use|make|change|switch|select|choose|set)\s+(a\s+)?(female|woman|girl|lady)\b/.test(lower) ||
    /\b(female|woman|girl|lady)\s+(voice|voice over|voiceover|narration)\b/.test(lower) ||
    /\b(voice|voice over|voiceover|narration)\s+(to\s+)?(female|woman|girl|lady)\b/.test(lower) ||
    /\b(female|woman|girl|lady)\b/.test(lower);
  const wantsMale =
    /\b(to|use|make|change|switch|select|choose|set)\s+(a\s+)?(male|man|boy|guy)\b/.test(lower) ||
    /\b(male|man|boy|guy)\s+(voice|voice over|voiceover|narration)\b/.test(lower) ||
    /\b(voice|voice over|voiceover|narration)\s+(to\s+)?(male|man|boy|guy)\b/.test(lower) ||
    /\b(male|man|boy|guy)\b/.test(lower);

  const targetGender = explicitFemaleTarget ? "female" : explicitMaleTarget ? "male" : wantsFemale ? "female" : wantsMale ? "male" : undefined;

  if (targetGender === "female") {
    settings.voiceGender = "female";
    if (!voiceOff) settings.voiceOverEnabled = true;
    settings.hasSettings = true;
    actions.push("Switched voice-over to female voice.");
  } else if (targetGender === "male") {
    settings.voiceGender = "male";
    if (!voiceOff) settings.voiceOverEnabled = true;
    settings.hasSettings = true;
    actions.push("Switched voice-over to male voice.");
  }

  if (voiceOn) {
    settings.voiceOverEnabled = true;
    settings.hasSettings = true;
    actions.push("Turned voice-over on.");
  }
  if (voiceOff) {
    settings.voiceOverEnabled = false;
    settings.hasSettings = true;
    actions.push("Turned voice-over off.");
  }

  if (/\b(hide|turn off|switch off|disable|remove|no)\s+(the\s+)?subtitles?\b/.test(lower) || /\bsubtitles?\s+(off|hidden|disabled)\b/.test(lower)) {
    settings.subtitlesVisible = false;
    settings.hasSettings = true;
    actions.push("Hid subtitle overlay.");
  }
  if (/\b(show|turn on|switch on|enable|display|add)\s+(the\s+)?subtitles?\b/.test(lower) || /\bsubtitles?\s+(on|visible|enabled)\b/.test(lower)) {
    settings.subtitlesVisible = true;
    settings.hasSettings = true;
    actions.push("Showed subtitle overlay.");
  }

  const speedMatch = lower.match(/\b(0\.5|1(?:\.0)?|1\.5|2(?:\.0)?)\s*x\b/);
  if (speedMatch) {
    settings.playbackSpeed = Number(speedMatch[1]);
  } else if (hasAny(lower, ["two x", "twice", "double speed", "speed up", "speedup", "faster"])) {
    settings.playbackSpeed = 2;
  } else if (hasAny(lower, ["one point five", "one and half", "1 and half"])) {
    settings.playbackSpeed = 1.5;
  } else if (hasAny(lower, ["half speed", "slow down", "slower"])) {
    settings.playbackSpeed = 0.5;
  } else if (hasAny(lower, ["normal speed", "regular speed", "default speed"])) {
    settings.playbackSpeed = 1;
  }

  if (settings.playbackSpeed) {
    settings.hasSettings = true;
    actions.push(`Set preview speed to ${settings.playbackSpeed}x and voice-over will speak at ${settings.playbackSpeed}x.`);
  }

  return settings;
}

export function AutomationPanel() {
  const { project, setPlaybackSpeed, setProject, setSubtitlesVisible, setVoiceGender, setVoiceOverEnabled } = useEditorStore();
  const [prompt, setPrompt] = useState("");
  const [proposal, setProposal] = useState<AutomationProposal | null>(null);
  const [status, setStatus] = useState("");
  const [statusKind, setStatusKind] = useState<"idle" | "info" | "success" | "warning" | "error">("idle");
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [lastActions, setLastActions] = useState<string[]>([]);

  const SpeechRecognition = useMemo(
    () =>
      ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null) as
        | SpeechRecognitionConstructor
        | null,
    []
  );

  useEffect(() => {
    setProposal(null);
    setLastActions([]);
    setStatus("");
    setStatusKind("idle");
  }, [project?.id]);

  if (!project) return null;

  function applySettings(settings: PromptSettings) {
    if (settings.voiceGender) setVoiceGender(settings.voiceGender);
    if (typeof settings.voiceOverEnabled === "boolean") setVoiceOverEnabled(settings.voiceOverEnabled);
    if (typeof settings.subtitlesVisible === "boolean") setSubtitlesVisible(settings.subtitlesVisible);
    if (settings.playbackSpeed) setPlaybackSpeed(settings.playbackSpeed);
  }

  function previewSettings(nextPrompt: string) {
    const settings = readPromptSettings(nextPrompt);
    if (!settings.hasSettings) return;
    applySettings(settings);
    setLastActions(settings.actions);
    setStatus("Settings preview updated from your prompt. Use Get quote and Approve for the full AI flow.");
    setStatusKind("info");
  }

  async function requestQuote() {
    if (!project) return;
    if (!prompt.trim()) {
      setStatus("Write or speak a prompt first.");
      setStatusKind("warning");
      return;
    }

    const settings = readPromptSettings(prompt);
    setStatus("Preparing quote...");
    setStatusKind("info");
    try {
      const nextProposal = await getAutomationProposal(project.id, prompt.trim());
      setProposal({ ...nextProposal, actions: [...nextProposal.actions, ...settings.actions] });
      setStatus(settings.hasSettings ? "Quote is ready. I found the settings changes in your prompt." : "");
      setStatusKind(settings.hasSettings ? "success" : "idle");
    } catch (err: any) {
      if (!settings.hasSettings) {
        setStatus(err.response?.data?.detail ?? "Could not prepare the quote.");
        setStatusKind("error");
        return;
      }
      setProposal({
        proposal_id: `local-settings-${Date.now()}`,
        quote: "I will update the preview and export settings from your prompt. I will only apply this after you approve.",
        actions: settings.actions,
        confidence: 0.9
      });
      setStatus("Quote is ready. This prompt only changes settings.");
      setStatusKind("success");
    }
  }

  async function approveAndApply() {
    if (!project || !proposal) return;
    const settings = readPromptSettings(prompt);
    setStatus("Applying approved automation...");
    setStatusKind("info");

    try {
      let timelineActions: string[] = [];
      let summary = "";
      if (settings.hasTimelineChanges) {
        const result = await applyAutomationPrompt(project.id, prompt.trim(), proposal.proposal_id);
        setProject(result.project);
        timelineActions = result.actions;
        summary = result.summary;
      }

      applySettings(settings);
      setLastActions([...timelineActions, ...settings.actions]);
      setProposal(null);
      setStatus(summary || "Settings updated from prompt.");
      setStatusKind("success");
    } catch (err: any) {
      if (settings.hasSettings) {
        applySettings(settings);
        setLastActions(settings.actions);
        setProposal(null);
        setStatus("Settings updated from prompt. Timeline automation could not run.");
        setStatusKind("warning");
        return;
      }
      setStatus(err.response?.data?.detail ?? "Could not apply the approved automation.");
      setStatusKind("error");
    }
  }

  function applySettingsDirectly() {
    const settings = readPromptSettings(prompt);
    if (!settings.hasSettings) {
      setStatus("I could not find a settings command in that prompt.");
      setStatusKind("warning");
      return;
    }
    applySettings(settings);
    setProposal(null);
    setLastActions(settings.actions);
    setStatus("Settings updated from prompt.");
    setStatusKind("success");
  }

  async function requestTranscription() {
    if (!project) return;
    setTranscribing(true);
    setStatus("Listening through the video and building captions...");
    setStatusKind("info");
    try {
      const updated = await generateSrtFromAudio(project.id);
      setProject(updated);
      setStatus("Generated captions from the video audio and refreshed the timeline.");
      setStatusKind("success");
    } catch (err: any) {
      const unavailable = err.response?.status === 501 || err.response?.status === 503;
      setStatus(unavailable ? "Automatic SRT generation is not available yet. Please upload an SRT file for now." : err.response?.data?.detail ?? "Audio transcription is not available.");
      setStatusKind(unavailable ? "warning" : "error");
    } finally {
      setTranscribing(false);
    }
  }

  function startSpeechInput() {
    if (!SpeechRecognition) {
      setStatus("Speech input is not available in this browser.");
      setStatusKind("warning");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = "en-US";
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      const nextPrompt = `${prompt}${prompt ? " " : ""}${transcript}`.trim();
      setPrompt(nextPrompt);
      setProposal(null);
      previewSettings(nextPrompt);
    };
    recognition.onend = () => setListening(false);
    setListening(true);
    recognition.start();
  }

  const promptSettings = readPromptSettings(prompt);
  const statusClasses = {
    idle: "border-white/10 bg-white/5 text-muted",
    info: "border-accent/20 bg-accent/10 text-slate-200",
    success: "border-ok/20 bg-ok/10 text-slate-100",
    warning: "border-yellow-300/20 bg-yellow-300/10 text-yellow-100",
    error: "border-danger/25 bg-danger/10 text-rose-100"
  };

  return (
    <aside className="flex w-[25rem] shrink-0 flex-col border-l border-white/10 bg-[radial-gradient(circle_at_top_right,rgba(56,189,248,0.14),transparent_34%),#050814]/95">
      <div className="border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <span className="grid h-7 w-7 place-items-center rounded-md border border-accent/30 bg-accent/10 shadow-glow">
            <Bot className="h-4 w-4 text-accent" />
          </span>
          AI automation
        </div>
        <p className="mt-1 text-xs text-muted">Prompt edits, approve the quote, then preview the result.</p>
      </div>

      <div className="flex-1 space-y-3 overflow-auto p-4 pr-6">
        <textarea
          value={prompt}
          onBlur={() => previewSettings(prompt)}
          onChange={(event) => {
            setPrompt(event.target.value);
            setProposal(null);
          }}
          placeholder="Try: turn voice-over on, use female voice, set speed to 2x"
          className="min-h-28 w-full resize-y rounded-md border border-white/10 bg-black/40 p-3 text-sm leading-6 text-ink outline-none focus:border-accent"
        />

        {promptSettings.hasSettings && (
          <p className="rounded-md border border-accent/20 bg-accent/10 p-3 text-xs leading-5 text-slate-200">
            {promptSettings.actions.join(" ")}
          </p>
        )}

        <div className="grid gap-2">
          <button onClick={requestQuote} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-accent px-3 text-sm font-semibold text-slate-950">
            <Send className="h-4 w-4" /> Get quote
          </button>
          <button
            onClick={startSpeechInput}
            disabled={!SpeechRecognition}
            className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${
              listening ? "border-accent bg-accent/15 text-ink" : "border-white/10 bg-white/5 text-muted"
            }`}
          >
            <Mic className="h-4 w-4" /> {listening ? "Listening..." : "Speak"}
          </button>
          <button
            onClick={applySettingsDirectly}
            disabled={!promptSettings.hasSettings}
            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md border border-accent/40 bg-accent/10 px-3 text-sm text-ink hover:bg-accent/15 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-muted disabled:opacity-50"
          >
            <Check className="h-4 w-4" /> {promptSettings.hasSettings ? "Apply prompt settings now" : "Type or speak a settings prompt"}
          </button>
        </div>

        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3 shadow-glow">
          <div className="mb-3 flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-accent/15 text-accent">
              <FileAudio className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Auto captions</p>
              <p className="mt-1 text-xs leading-5 text-muted">Generate an editable SRT track from the video audio.</p>
            </div>
          </div>
          <button
            onClick={requestTranscription}
            disabled={transcribing}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-accent/40 bg-accent/15 px-3 text-sm font-semibold text-ink hover:bg-accent/20 disabled:cursor-wait disabled:opacity-70"
          >
            {transcribing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {transcribing ? "Generating captions..." : "Generate captions from audio"}
          </button>
        </div>

        {proposal && (
          <div className="rounded-md border border-accent/30 bg-accent/10 p-4">
            <p className="text-sm font-semibold text-ink">Quote</p>
            <p className="mt-2 text-sm leading-6 text-slate-200">{proposal.quote}</p>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {proposal.actions.map((action, index) => (
                <li key={`${action}-${index}`}>{action}</li>
              ))}
            </ul>
            <div className="mt-4 flex gap-2">
              <button onClick={approveAndApply} className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-ok px-3 py-2 text-sm font-semibold text-slate-950">
                <Check className="h-4 w-4" /> Approve
              </button>
              <button onClick={() => setProposal(null)} className="inline-flex items-center justify-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm">
                <X className="h-4 w-4" /> Cancel
              </button>
            </div>
          </div>
        )}

        {status && <p className={`rounded-md border p-3 text-xs leading-5 ${statusClasses[statusKind]}`}>{status}</p>}

        {lastActions.length > 0 && (
          <div className="rounded-md border border-white/10 bg-white/5 p-4">
            <p className="text-sm font-semibold text-ink">Applied changes</p>
            <ul className="mt-2 space-y-2 text-sm text-muted">
              {lastActions.map((action, index) => (
                <li key={`${action}-${index}`}>{action}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </aside>
  );
}
