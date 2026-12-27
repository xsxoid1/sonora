import { useEffect, useRef, useState, type MutableRefObject } from "react";
import type { Track } from "./main";
type Player = {
  bind: (name: string, fn: (arg: any) => void) => void;
  unbind: (name: string) => void;
  play: () => void;
  pause: () => void;
  setVolume: (v: number) => void;
  seekTo: (ms: number) => void;
  getCurrentSound: (
    fn: (track: { title: string; duration: number }) => void,
  ) => void;
};
type SDK = {
  Widget: ((node: HTMLIFrameElement) => Player) & {
    Events: Record<string, string>;
  };
};
declare global {
  interface Window {
    SC?: SDK;
  }
}
function sdk(): Promise<SDK> {
  if (window.SC) return Promise.resolve(window.SC);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://w.soundcloud.com/player/api.js";
    script.onload = () => (window.SC ? resolve(window.SC) : reject());
    script.onerror = reject;
    document.head.appendChild(script);
  });
}
function key(text: string) {
  return text
    .toLowerCase()
    .split(/[(\[]\s*(prod|feat|ft\.|bonus)/)[0]
    .replaceAll("ё", "е")
    .replace(/[^\p{L}\p{N}]/gu, "");
}
type Props = {
  track: Track;
  control: MutableRefObject<Player | null>;
  volume: number;
  onPlay: (v: boolean) => void;
  onTime: (v: number) => void;
  onDuration: (v: number) => void;
  onFinish: () => void;
  unavailable?: () => void;
  onNext: () => void;
  onHeard: (heard: number, length: number) => void;
};
export function Cloud(props: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [message, set] = useState("Подключаем SoundCloud…");
  const [expanded, expand] = useState(false);
  const [valid, approve] = useState(false);

  useEffect(() => {
    props.control.current?.setVolume(props.volume * 100);
  }, [props.volume]);
  useEffect(() => {
    let stopped = false;
    const { track, control } = props;
    const timer = setTimeout(() => {
      if (!stopped && !control.current)
        set("SoundCloud не отвечает. Проверьте подключение.");
    }, 15000);
    sdk()
      .then((api) => {
        if (stopped || !frame.current) return;
        const w = api.Widget(frame.current);
        const e = api.Widget.Events;
        function fail() {
          if (!stopped) {
            clearTimeout(timer);
            latest.current.onPlay(false);
            latest.current.unavailable?.();
            set("Запись недоступна в SoundCloud");
          }
        }
        w.bind(e.ERROR, fail);
        w.bind(e.READY, () =>
          w.getCurrentSound((song) => {
            if (stopped) return;
            if (!song?.title) return fail();
            clearTimeout(timer);
            const actual = key(song.title),
              expected = key(track.title);
            if (
              ![
                expected,
                key(track.artist) + expected,
                ...track.artist.split(" & ").map((n) => key(n) + expected),
              ].includes(actual)
            ) {
              latest.current.unavailable?.();
              set("Название не совпало. Запись пропущена.");
              return;
            }
            approve(true);
            control.current = w;
            latest.current.onDuration(Math.round(song.duration / 1000));
            w.setVolume(latest.current.volume * 100);
            w.bind(e.PLAY, () => {
              if (!stopped) {
                set("");
                latest.current.onPlay(true);
              }
            });
            w.bind(e.PAUSE, () => {
              if (!stopped) latest.current.onPlay(false);
            });
            const heard = new Set<number>();
            w.bind(e.PLAY_PROGRESS, (x) => {
              if (!stopped) {
                latest.current.onTime(x.currentPosition / 1000);
                heard.add(Math.floor(x.currentPosition / 1000));
                latest.current.onHeard(heard.size, song.duration / 1000);
              }
            });
            w.bind(e.FINISH, () => {
              if (!stopped) latest.current.onFinish();
            });
            set("Если звук не начался, нажмите ▶");
            w.play();
          }),
        );
      })
      .catch((e) => {
        console.error(e);
        if (!stopped) set("Не удалось подключиться к SoundCloud");
      });
    return () => {
      stopped = true;
      clearTimeout(timer);
      control.current = null;
    };
  }, []);
  return (
    <>
      <button
        className="sc-source"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
        title={message || "Показать плеер SoundCloud"}
      >
        SoundCloud {expanded ? "▾" : "▴"}
        {!valid && " · " + message}
      </button>
      <div className="sc-box" hidden={!expanded}>
        {message && <small role="status">{message}</small>}
        <iframe
          ref={frame}
          style={{ display: valid ? "block" : "none" }}
          title="SoundCloud"
          allow="autoplay"
          src={
            "https://w.soundcloud.com/player/?auto_play=false&show_comments=false&show_related=false&url=" +
            encodeURIComponent(props.track.audio_path)
          }
        />
        <button onClick={() => latest.current.onNext()}>Далее →</button>
      </div>
    </>
  );
}
export type { Player };
