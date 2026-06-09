import { formatTime, secondsToPx } from "../utils/time";

export function TimeRuler({ duration, zoom }: { duration: number; zoom: number }) {
  const interval = duration > 600 ? 5 : 1;
  const ticks = Array.from({ length: Math.ceil(duration / interval) + 1 }, (_, index) => index * interval);
  return (
    <div className="relative h-10 border-b border-white/10 text-[11px] text-muted" style={{ width: secondsToPx(duration, zoom) }}>
      {ticks.map((tick) => (
        <div key={tick} className="absolute top-0 h-full border-l border-white/10 pl-1" style={{ left: secondsToPx(tick, zoom) }}>
          {formatTime(tick)}
        </div>
      ))}
    </div>
  );
}
