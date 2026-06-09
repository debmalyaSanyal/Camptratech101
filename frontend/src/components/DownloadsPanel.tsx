import { useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";

import { API_BASE, listDownloads } from "../services/api";
import type { DownloadItem } from "../types";

export function DownloadsPanel() {
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [open, setOpen] = useState(false);

  async function refresh() {
    setItems(await listDownloads());
  }

  useEffect(() => {
    if (open) void refresh();
  }, [open]);

  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="inline-flex h-10 items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-sm text-ink hover:bg-white/10">
        <Download className="h-4 w-4" /> Downloads
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-40 w-[420px] rounded-lg border border-white/10 bg-[#121821] p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">Downloads kept for 30 days</p>
            <button onClick={refresh} className="grid h-8 w-8 place-items-center rounded-md border border-white/10 bg-white/5">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          <div className="max-h-80 space-y-3 overflow-auto">
            {items.length === 0 && <p className="text-sm text-muted">No completed downloads yet.</p>}
            {items.map((item) => (
              <div key={item.export_id} className="rounded-md border border-white/10 bg-white/5 p-3">
                <p className="truncate text-sm font-medium text-ink">{item.project_name}</p>
                <p className="mt-1 text-xs text-muted">
                  {item.mode} {item.include_voiceover ? `with ${item.voice_gender} voice-over` : ""}
                </p>
                <p className="mt-1 text-xs text-muted">Expires {new Date(item.expires_at).toLocaleDateString()}</p>
                <a className="mt-2 inline-flex items-center gap-2 text-sm text-accent" href={`${API_BASE}${item.download_url}`}>
                  <Download className="h-4 w-4" /> Download again
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
