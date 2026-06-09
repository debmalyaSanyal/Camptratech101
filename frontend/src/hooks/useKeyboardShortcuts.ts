import { useEffect } from "react";
import type { RefObject } from "react";

import { useEditorStore } from "../store/editorStore";

export function useKeyboardShortcuts(videoRef: RefObject<HTMLVideoElement | null>) {
  const { deleteCue, nudgeSelected, redo, selectedCueId, setPlaying, undo } = useEditorStore();

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        undo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
      } else if (event.code === "Space") {
        event.preventDefault();
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) {
          void video.play();
          setPlaying(true);
        } else {
          video.pause();
          setPlaying(false);
        }
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        nudgeSelected(-0.1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        nudgeSelected(0.1);
      } else if (event.key === "Delete" && selectedCueId) {
        event.preventDefault();
        deleteCue(selectedCueId);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [deleteCue, nudgeSelected, redo, selectedCueId, setPlaying, undo, videoRef]);
}
