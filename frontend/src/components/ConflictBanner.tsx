import { AlertTriangle } from "lucide-react";

export function ConflictBanner({ count }: { count: number }) {
  if (!count) return null;
  return (
    <div className="flex items-center gap-3 border-b border-danger/30 bg-danger/15 px-4 py-3 text-sm text-rose-100">
      <AlertTriangle className="h-4 w-4 text-danger" />
      Resolve {count} overlapping subtitle cue{count === 1 ? "" : "s"} before exporting.
    </div>
  );
}
