import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight, ChevronDown, Disc3 } from "lucide-react";
import type { Track } from "./main";
import releases from "./releases.json";
import "./focus.css";

type Props = {
  track: Track;
  close: () => void;
  playing: boolean;
  artist: () => void;
};

export default function Focus({ track, close, playing, artist }: Props) {
  const [vinyl, switchMode] = useState(false);
  const closeRef = useRef(close);
  closeRef.current = close;
  const dismiss = useRef<HTMLButtonElement>(null);
  const [unavailable, fail] = useState("");
  const album = releases.find(
    (r) =>
      r.songs.includes(track.title) && r.artists.join(" & ") === track.artist,
  );
  const cover = track.cover_path
    ? "/" + track.cover_path
    : album?.cover.replace("100x100bb", "600x600bb");
  const art = cover && unavailable !== cover ? cover : "/star.svg";
  const hue =
    240 +
    ([...(track.title + track.artist)].reduce(
      (s, c) => s + c.charCodeAt(0),
      0,
    ) %
      88);

  useEffect(() => {
    const previous = document.activeElement;
    const behind = document.querySelectorAll<HTMLElement>(
      "#root > main, #root > aside",
    );
    behind.forEach((el) => (el.inert = true));
    dismiss.current?.focus({ preventScroll: true });
    function esc(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector("dialog[open]"))
        closeRef.current();
    }
    window.addEventListener("keydown", esc);
    return () => {
      behind.forEach((el) => (el.inert = false));
      window.removeEventListener("keydown", esc);
      if (previous instanceof HTMLElement)
        previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div
      className="focus-mode"
      role="region"
      aria-label="Полноэкранный плеер"
      style={{ "--fm-hue": hue } as CSSProperties}
    >
      <div
        key={art}
        className="fm-aurora"
        aria-hidden="true"
        style={{ backgroundImage: 'url("' + art + '")' }}
      />
      <div className="fm-top">
        <div>
          <img src="/star.svg" alt="" />
          Sonora
        </div>
        <button
          className="vinyl-toggle"
          aria-pressed={vinyl}
          onClick={() => switchMode(!vinyl)}
        >
          <Disc3 />
          {vinyl ? "Обложка" : "Винил"}
        </button>
        <button
          ref={dismiss}
          aria-label="Свернуть плеер"
          title="Свернуть плеер (Esc)"
          onClick={close}
        >
          <ChevronDown />
        </button>
      </div>
      <div className="fm-stage" key={track.id}>
        <div
          className={
            "fm-art" +
            (vinyl ? " record-mode" : "") +
            (playing ? " spinning" : "")
          }
        >
          <img
            alt={album ? "Обложка «" + album.title + "»" : ""}
            src={art}
            onError={() => fail(cover || "")}
            className={art === "/star.svg" ? "fm-fallback" : ""}
          />
        </div>
        <div className="fm-meta">
          <div className="fm-disc">
            <Disc3 size={18} />
            {album ? album.title + " · " + album.date.slice(0, 4) : track.genre}
          </div>
          <div
            className="fm-title"
            aria-live="polite"
            style={
              {
                "--fm-scale":
                  track.title.length > 38
                    ? "3.3vw"
                    : track.title.length > 19
                      ? "4vw"
                      : "5.4vw",
              } as CSSProperties
            }
          >
            {track.title}
          </div>
          <button className="fm-artist" onClick={artist}>
            {track.artist}
            <ArrowUpRight />
          </button>
          <div
            className={"fm-eq" + (playing ? " is-on" : "")}
            aria-hidden="true"
          >
            {Array.from({ length: 64 }, (_, i) => (
              <span
                key={i}
                style={{
                  height:
                    18 +
                    Math.abs(Math.sin(i * 0.22) * Math.cos(i * 1.72)) * 82 +
                    "%",
                  animationDelay: -(i % 13) * 0.11 + "s",
                  animationDuration: 0.46 + (i % 7) * 0.09 + "s",
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
