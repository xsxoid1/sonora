import { useEffect, useRef } from "react";

type Controls = {
  cloudSeek?: (delta: number) => void;
  title?: string;
  artist?: string;
  toggle: () => void;
  step: (direction: number) => void;
  volume: number;
  setVolume: (v: number) => void;
};

// Keep keyboard and OS media controls connected to the current queue.
export function useMediaKeys(controls: Controls) {
  const current = useRef(controls);
  current.current = controls;
  useEffect(() => {
    localStorage.setItem("sonora.volume", String(controls.volume));
  }, [controls.volume]);
  useEffect(() => {
    if ("mediaSession" in navigator && controls.title) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: controls.title,
        artist: controls.artist,
        album: "Sonora",
        artwork: [{ src: "/star.svg", type: "image/svg+xml" }],
      });
    }
  }, [controls.title, controls.artist]);
  useEffect(() => {
    function skip(seconds: number) {
      if (current.current.cloudSeek) return current.current.cloudSeek(seconds);
      const audio = document.querySelector("audio");
      if (audio && isFinite(audio.duration))
        audio.currentTime = Math.max(
          0,
          Math.min(audio.duration, audio.currentTime + seconds),
        );
    }
    function key(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.defaultPrevented ||
        document.querySelector('[role="dialog"],dialog[open]')
      )
        return;
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input,textarea,select,button,[contenteditable]")
      )
        return;
      const { toggle, step, volume, setVolume } = current.current;
      switch (e.code) {
        case "Space":
          if (!e.repeat) toggle();
          break;
        case "ArrowLeft":
          e.shiftKey ? step(-1) : skip(-5);
          break;
        case "ArrowRight":
          e.shiftKey ? step(1) : skip(5);
          break;
        case "ArrowUp":
          setVolume(Math.min(1, volume + 0.05));
          break;
        case "ArrowDown":
          setVolume(Math.max(0, volume - 0.05));
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    const actions: MediaSessionAction[] = [
      "nexttrack",
      "previoustrack",
      "seekforward",
      "seekbackward",
    ];
    const callbacks = [
      () => current.current.step(1),
      () => current.current.step(-1),
      () => skip(5),
      () => skip(-5),
    ];
    const bind = (clear: boolean) =>
      actions.forEach((action, i) => {
        try {
          navigator.mediaSession?.setActionHandler(
            action,
            clear ? null : callbacks[i],
          );
        } catch {
          /* Unsupported by this browser */
        }
      });
    bind(false);
    return () => {
      window.removeEventListener("keydown", key);
      bind(true);
    };
  }, []);
}
