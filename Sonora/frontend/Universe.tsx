import { useEffect, useState } from "react";
import { ArrowUpRight, Orbit } from "lucide-react";
import type { Track } from "./main";
import { artists } from "./Home";
import "./library.css";
export default function Universe({
  tracks,
  openArtist,
}: {
  tracks: Track[];
  openArtist: (n: string) => void;
}) {
  const [counts, set] = useState<Record<string, number>>({});
  const [active, select] = useState("");
  const [failed, error] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/me/library")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!alive) return;
        const c: Record<string, number> = {};
        for (const [name, value] of Object.entries(
          data.plays as Record<string, number>,
        ))
          for (const n of name.split(" & ")) c[n] = (c[n] || 0) + value;
        set(c);
      })
      .catch(() => {
        if (alive) error(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  const names = [...new Set([...Object.keys(counts), ...artists])]
    .sort((a, b) => (counts[b] || 0) - (counts[a] || 0))
    .slice(0, 7);
  const current = names.includes(active) ? active : names[0];
  const coords = [
    [50, 43],
    [20, 25],
    [78, 18],
    [82, 61],
    [19, 65],
    [46, 81],
    [50, 10],
  ];
  const max = Math.max(1, counts[names[0]] || 0);
  return (
    <div className="universe">
      <h2>
        <Orbit />
        Sonora Universe
      </h2>
      <p>
        {failed
          ? "Статистика недоступна"
          : counts[names[0]]
            ? "Чем чаще звучит артист, тем ярче его звезда. Выберите звезду для подробностей."
            : "Пока звёзды одинаковы. Прослушайте больше половины трека, чтобы его артист засиял ярче."}
      </p>
      <div className="sky">
        <svg
          className="constellation"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <ellipse cx="50" cy="45" rx="40" ry="33" />
          {coords.slice(1).map(([x, y]) => (
            <line key={x + "-" + y} x1={50} y1={43} x2={x} y2={y} />
          ))}
        </svg>
        {Array.from({ length: 90 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 73) % 99) + "%",
              top: ((i * i * 31 + 17 * i) % 97) + "%",
              animationDelay: -i * 0.27 + "s",
            }}
          />
        ))}
        {names.map((n, i) => {
          const size = Math.sqrt((counts[n] || 0) / max);
          return (
            <button
              key={n}
              onClick={() => select(n)}
              className="planet"
              aria-pressed={current === n}
              style={{ left: coords[i][0] + "%", top: coords[i][1] + "%" }}
            >
              <span
                style={{
                  fontSize: 25 + size * 41 + "px",
                  animationDelay: -i * 0.47 + "s",
                  opacity: 0.54 + size * 0.46,
                }}
              >
                ✦
              </span>
              <b>{n}</b>
            </button>
          );
        })}
      </div>
      <div className="sky-data">
        <div>
          <b>{current}</b>
          <small>Прослушиваний · {counts[current] || 0}</small>
        </div>
        {artists.includes(current) ? (
          <button onClick={() => openArtist(current)}>
            К артисту
            <ArrowUpRight />
          </button>
        ) : (
          <small>
            Треков · {tracks.filter((t) => t.artist === current).length}
          </small>
        )}
      </div>
    </div>
  );
}
