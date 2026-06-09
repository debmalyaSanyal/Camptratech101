import type { Cue, SubtitleTrack } from "../types";

const WORDS_PER_SECOND = 2.6;
const MIN_WORD_LIMIT = 2;

export function countWords(text: string): number {
  const words = text.trim().match(/\S+/g);
  return words ? words.length : 0;
}

export function maxWordsForCueDuration(durationSeconds: number): number {
  return Math.max(MIN_WORD_LIMIT, Math.floor(Math.max(0, durationSeconds) * WORDS_PER_SECOND));
}

export function speechFitForCue(cue: Pick<Cue, "start" | "end" | "text">) {
  const duration = Math.max(0, cue.end - cue.start);
  const wordCount = countWords(cue.text);
  const maxWords = maxWordsForCueDuration(duration);
  return {
    duration,
    wordCount,
    maxWords,
    fits: wordCount <= maxWords
  };
}

export function findSpeechFitIssues(tracks: SubtitleTrack[]) {
  return tracks.flatMap((track) =>
    track.cues
      .map((cue) => ({ trackName: track.name, cue, fit: speechFitForCue(cue) }))
      .filter((item) => !item.fit.fits)
  );
}
