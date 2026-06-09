# Subtitle Timeline Studio

Production-style POC for **Problem 1: SRT & Video Merge with Timeline Preview**.

The app lets a user upload one video and one or more SRT files, edit subtitles on a multi-track timeline, preview subtitles over the video in real time, detect overlaps, and export a merged video with either hardcoded or soft subtitle tracks using server-side FFmpeg.

## Architecture

### Backend

FastAPI is responsible for upload validation, SRT parsing, local storage, timeline persistence, FFmpeg/FFprobe orchestration, export progress, and downloads.

Key modules:

- `backend/app/routes/upload.py`: `POST /upload` with MP4/MOV/WebM and SRT validation.
- `backend/app/routes/timeline.py`: `GET /timeline/{id}` and `POST /save-timeline`.
- `backend/app/routes/export.py`: `POST /export`, `GET /export-progress/{id}`, `GET /download/{id}`, and WebSocket progress.
- `backend/app/services/srt_parser.py`: structured SRT parsing, timestamp checks, empty text checks, and sequence warnings.
- `backend/app/ffmpeg/exporter.py`: hardcoded subtitle burn-in and soft subtitle stream export.
- `backend/app/models/project.py`: SQLite models for projects, tracks, cues, and export jobs.

### Frontend

React + TypeScript provides the editor workspace.

Key modules:

- `frontend/src/components/UploadPanel.tsx`: drag-and-drop video/SRT upload with inline errors.
- `frontend/src/player/VideoPreview.tsx`: native video playback and live subtitle overlay.
- `frontend/src/timeline/TimelineEditor.tsx`: horizontal timeline, ruler, playhead, mini-map, multi-track rows.
- `frontend/src/timeline/CueBlock.tsx`: draggable, resizable, selectable, editable subtitle cue blocks using React RND.
- `frontend/src/store/editorStore.ts`: Zustand state, undo/redo, zoom, selection, conflict detection.
- `frontend/src/services/api.ts`: Axios integration with the FastAPI server.

## Feature Coverage

- Video upload: MP4, MOV, WebM, max 2 GB.
- Subtitle upload: one or more SRT files.
- SRT validation: malformed timestamps, missing/out-of-order sequence warnings, invalid timing, empty text.
- Timeline: video row, separate subtitle tracks, cue blocks, ruler, zoom, scroll, mini-map.
- Cue editing: drag, resize, select, double-click text edit, delete.
- Preview: real-time subtitle overlay, seek, playback speed selector.
- Keyboard shortcuts: Space, Ctrl+Z, Ctrl+Y, Left/Right nudge by 100 ms, Delete.
- Conflict detection: same-track overlap highlights and export disabling.
- Export: hardcoded burn-in and soft subtitle streams with FFmpeg.
- Progress: polling and WebSocket export progress.
- Persistence: SQLite and auto-save from the frontend.

## Local Setup

### Prerequisites

- Python 3.11 or 3.12 recommended
- Node.js 20+
- FFmpeg and FFprobe available in `PATH`

Python 3.14 can force `pydantic-core` to compile locally on Windows. If you see an error mentioning `kernel32.lib`, install Python 3.12 and recreate the backend virtual environment.

### Backend

```bash
cd backend
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python -m uvicorn app.main:app --reload --port 8000
```

The backend runs at `http://localhost:8000`.

### Frontend

```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```

The frontend runs at `http://localhost:5173`.

## Docker Setup

```bash
docker compose up --build
```

Frontend: `http://localhost:5173`

Backend: `http://localhost:8000`

## Netlify Deployment

Deploy the frontend to Netlify using the root `netlify.toml`.

Set this Netlify environment variable:

```bash
VITE_API_BASE_URL=https://your-fastapi-backend.example.com
```

The FastAPI backend cannot run on Netlify static hosting. Host `backend/` on a Python service such as Render, Railway, Fly.io, or a VPS with FFmpeg installed. The frontend will call that backend through `VITE_API_BASE_URL`.

For 2 GB uploads, make sure your backend host and any reverse proxy also allow large request bodies. For example, Nginx needs `client_max_body_size 2048m;`.

## AI Automation Workflow

The editor supports two modes:

- Manual mode: drag, resize, edit, and export directly.
- AI mode: write or speak a prompt, review the generated Quote, approve it, then the app applies the timeline changes and refreshes the preview.

The current automation engine safely handles timeline operations such as overlap cleanup, shifting cues, shortening cue text for voice-over fit, and preparing export. It is structured so a hosted LLM can be added later behind the same `/automation/proposal` and `/automation/apply` APIs.

## Downloads Retention

Completed exports appear in the Downloads panel and are kept for 30 days. Expired files are removed by the backend when downloads are listed.

## Audio Transcription

The app includes a `Generate SRT from video audio` action and backend route. The route extracts audio with FFmpeg and returns a clear setup message until Whisper or faster-whisper is installed on the backend host.

## API Summary

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/upload` | Upload video and SRT files, create a project |
| `GET` | `/project/{id}` | Fetch project metadata and tracks |
| `GET` | `/timeline/{id}` | Fetch saved timeline |
| `POST` | `/save-timeline` | Persist edited cue timing/text |
| `POST` | `/export` | Start FFmpeg export |
| `GET` | `/export-progress/{id}` | Poll export status |
| `WS` | `/ws/export-progress/{id}` | Receive live export progress |
| `GET` | `/download/{id}` | Download completed video |

## Testing Instructions

1. Start backend and frontend.
2. Open `http://localhost:5173`.
3. Upload a short MP4/MOV/WebM and `samples/sample.srt`.
4. Drag a cue two seconds to the right.
5. Play the video and confirm the preview reflects the new timing.
6. Resize a cue so it overlaps another cue on the same track.
7. Confirm both cues turn red and export is disabled.
8. Press Ctrl+Z and confirm the cue returns to the previous position.
9. Choose hardcoded export and confirm the downloaded MP4 has visible subtitles.
10. Choose soft subtitle export and confirm the downloaded MP4 exposes subtitle tracks in VLC.

## Notes

- Hardcoded export burns the first subtitle track into the video, matching FFmpeg's native subtitle filter behavior for simple POC use.
- Soft export embeds all uploaded SRT tracks as `mov_text` streams.
- Local storage is used under `backend/data` by default.
