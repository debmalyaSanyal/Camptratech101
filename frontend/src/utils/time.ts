export const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 1000);
  return `${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${ms
    .toString()
    .padStart(3, "0")}`;
}

export function pxToSeconds(px: number, zoom: number): number {
  return px / zoom;
}

export function secondsToPx(seconds: number, zoom: number): number {
  return seconds * zoom;
}
