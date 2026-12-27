import { useRef } from "react";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import releases from "./releases.json";
import type { Track } from "./main";

const key = (artist: string, title: string) => artist + "|" + title;
const art = new Map(
  releases.flatMap((a) =>
    a.songs.map((s) => [key(a.artists.join(" & "), s), a.cover] as const),
  ),
);
export function cover(t: Track, size = 200) {
  return t.cover_path
    ? "/" + t.cover_path
    : art
        .get(key(t.artist, t.title))
        ?.replace("100x100bb", size + "x" + size + "bb");
}
export const artists = [
  "ROCKET",
  "PHARAOH",
  "CODE10",
  "9mice",
  "Kai Angel",
  "kizaru",
  "3goth2002",
];
export function Home({
  album,
  artist,
  recent,
  start,
}: {
  album: (url: string) => void;
  artist: (name: string) => void;
  recent: Track[];
  start: (t: Track, list: Track[]) => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  function slide(n: number) {
    const el = row.current!;
    el.scrollBy({
      left: n * el.clientWidth * 0.9,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  const featured = [7, 1, 3, 10, 14, 12, 8, 5, 11, 9, 13, 15, 4, 0, 2, 6];
  return (
    <>
      {recent.length > 0 && (
        <>
          <h2>Продолжить слушать</h2>
          <div className="last-songs">
            {recent.slice(0, 4).map((t) => (
              <button key={t.id} onClick={() => start(t, recent)}>
                <img alt="" src={cover(t) || "/star.svg"} />
                <div>
                  <b>{t.title}</b>
                  <small>{t.artist}</small>
                </div>
                <Play size={16} />
              </button>
            ))}
          </div>
        </>
      )}
      <h2 className="premieres">
        В центре внимания{" "}
        <button onClick={() => slide(-1)} aria-label="Предыдущие альбомы">
          <ChevronLeft />
        </button>
        <button onClick={() => slide(1)} aria-label="Следующие альбомы">
          <ChevronRight />
        </button>
      </h2>
      <div ref={row} className="spotlight">
        {featured.map((n) => {
          const a = releases[n];
          return (
            <div key={a.url}>
              <button onClick={() => album(a.url)}>
                <span className="sleeve">
                  <img
                    loading="lazy"
                    src={a.cover.replace("100x100bb", "400x400bb")}
                    alt=""
                  />
                  <span>
                    <ChevronRight />
                  </span>
                </span>
                <b>{a.title}</b>
              </button>
              <button className="credit" onClick={() => artist(a.artists[0])}>
                {a.artists.join(" & ")}
              </button>
            </div>
          );
        })}
      </div>
      <h2>Исполнители</h2>
      <div className="artist-strip">
        {artists.map((n) => (
          <button key={n} onClick={() => artist(n)}>
            <span
              style={{
                backgroundImage:
                  "url(" +
                  releases
                    .find((a) => a.artists.includes(n))
                    ?.cover.replace("100x100bb", "200x200bb") +
                  "),linear-gradient(135deg,#732db0,#161323)",
              }}
            />
            {n}
          </button>
        ))}
      </div>
    </>
  );
}
