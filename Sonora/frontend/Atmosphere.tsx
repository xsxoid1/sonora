import { useEffect, useState, useRef } from "react";
import {
  Play,
  Pause,
  SlidersHorizontal,
  Heart,
  History,
  Repeat,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ArrowDownToLine,
} from "lucide-react";
import type { Track } from "./main";
import { artists, cover } from "./Home";

export function Soni() {
  return (
    <svg className="soni" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="chrome" x1="0" x2=".7" y1="0" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".35" stopColor="#bbadff" />
          <stop offset=".5" stopColor="#fff" />
          <stop offset=".73" stopColor="#8162cd" />
          <stop offset=".91" stopColor="#eeeaff" />
          <stop offset="1" stopColor="#9791ef" />
        </linearGradient>
      </defs>
      <g transform="rotate(13 50 50)">
        <path
          fill="url(#chrome)"
          stroke="#eeeaff"
          d="M43 10Q50 -3 57 10L69 32 92 36Q104 38 95 48L78 65 81 89Q82 100 71 94L50 83 29 94Q18 100 19 89L22 65 5 48Q-4 38 8 36L31 32Z"
        />
        <path
          className="eyes"
          stroke="#120e1c"
          strokeWidth="8"
          strokeLinecap="round"
          d="M41 43v14M57 43v14"
        />
      </g>
    </svg>
  );
}
export function Sky({ track }: { track?: Track }) {
  const tint = track && cover(track);
  return (
    <div aria-hidden className="ambient-sky">
      {tint && (
        <div
          className="tint"
          key={tint}
          style={{ backgroundImage: 'url("' + tint + '")' }}
        />
      )}
      <div className="horizon" />
      <div className="dust">
        {Array.from({ length: 42 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37) % 99) + "%",
              top: ((i * 61) % 92) + "%",
              animationDelay: -i * 0.39 + "s",
              fontSize: i % 5 ? 5 : 12,
            }}
          >
            ✦
          </i>
        ))}
      </div>
    </div>
  );
}
type Props = {
  user?: string;
  playing: boolean;
  wave: boolean;
  toggle: () => void;
  run: (query: string) => void;
  choose: (key: string, name: string) => void;
  tracks: Track[];
  likes: number[];
  history: number[];
  mixes: Record<string, number[]>;
};
export function Wave({
  user,
  playing,
  wave,
  toggle,
  run,
  choose,
  tracks,
  likes,
  history,
  mixes,
}: Props) {
  const [opts, set] = useState(false),
    [params, update] = useState<Record<string, string>>({});
  const row = useRef<HTMLDivElement>(null);
  const hour = new Date().getHours();
  const greeting =
    hour < 5
      ? "Доброй ночи"
      : hour < 12
        ? "Доброе утро"
        : hour < 18
          ? "Добрый день"
          : "Добрый вечер";
  const groups = [
    ["daily", "Плейлист дня", "Твой микс на сегодня"],
    ["discover", "Открытия", "Ещё не слушал"],
    ["repeat", "На повторе", "Хочется ещё раз"],
    ["night", "После полуночи", "Ночные прослушивания"],
    ["forgotten", "Ностальгия", "Из глубины избранного"],
    ["week", "Моя неделя", "Музыка за семь дней"],
  ];
  const cuts = [
    ["likes", "Любимое", Heart],
    ["history", "Недавнее", History],
    ["repeat", "На повторе", Repeat],
    ["week", "Моя неделя", CalendarDays],
  ] as const;
  const data: Record<string, number[]> = { ...mixes, likes, history };
  function art(k: string, i: number) {
    const pool = (data[k] || [])
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => !!t);
    const urls = [
      ...new Set(
        (pool.length ? pool : tracks.slice(i * 47))
          .map((t) => cover(t, 300))
          .filter(Boolean),
      ),
    ];
    return (
      <span className="mosaic">
        {urls.slice(0, urls.length >= 4 ? 4 : 1).map((url) => (
          <span key={url} style={{ backgroundImage: "url(" + url + ")" }} />
        ))}
      </span>
    );
  }
  function launch() {
    set(false);
    run(
      new URLSearchParams(
        Object.entries(params).filter(([, v]) => !!v),
      ).toString(),
    );
  }
  return (
    <>
      <div
        className={playing ? "wave3 lit-wave" : "wave3"}
        onPointerMove={(e) => {
          document
            .querySelector<HTMLElement>(".brandline")
            ?.style.setProperty(
              "--look",
              (e.clientX / innerWidth - 0.5) * 8 + "px",
            );
          e.currentTarget.style.setProperty(
            "--tilt",
            (e.nativeEvent.clientX / window.innerWidth - 0.5) * 25 + "deg",
          );
        }}
      >
        <div className="hello">
          {greeting}
          {user ? ", " + user : ""}
        </div>
        <div className="signal">
          <button onClick={wave ? toggle : launch}>
            {playing && wave ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
            Моя волна
          </button>
          <button aria-label="Подобрать волну" onClick={() => set(!opts)}>
            <SlidersHorizontal />
          </button>
        </div>
        <svg className="ripple" viewBox="0 0 800 90" preserveAspectRatio="none">
          {[0, 1, 2].map((n) => (
            <path
              key={n}
              d={`M-120 40 Q130 ${n * 45 - 25} 360 42 T850 38 T1290 43`}
            />
          ))}
        </svg>
      </div>
      {opts && (
        <div className="wave-options">
          {Object.entries({
            mood: [
              "Любое настроение",
              "calm:Спокойное",
              "energy:Энергичное",
              "sad:Меланхоличное",
            ],
            mode: ["Смешанная", "new:Новое", "known:Знакомое"],
            artist: ["Все артисты", ...artists],
            source: [
              "Все источники",
              "local:На устройстве",
              "cloud:SoundCloud",
            ],
          }).map(([k, arr]) => (
            <select
              aria-label={arr[0]}
              key={k}
              value={params[k] || ""}
              onChange={(e) => update({ ...params, [k]: e.target.value })}
            >
              {arr.map((v, j) => (
                <option key={v} value={j ? v.split(":")[0] : ""}>
                  {v.split(":").pop()}
                </option>
              ))}
            </select>
          ))}
          <button onClick={launch}>Запустить</button>
        </div>
      )}
      <div className="shortcuts">
        {cuts.map(([k, label, Icon], i) => (
          <button key={k} onClick={() => choose(k, label)}>
            {k === "likes" || !data[k]?.length ? (
              <span className={"pill-icon tone" + i}>
                <Icon />
              </span>
            ) : (
              art(k, i)
            )}
            {label}
          </button>
        ))}
      </div>
      <h2 className="premieres">
        Собрано для тебя
        <button
          aria-label="Назад по подборкам"
          onClick={() => row.current?.scrollBy({ left: -400 })}
        >
          <ChevronLeft />
        </button>
        <button
          aria-label="Вперёд по подборкам"
          onClick={() => row.current?.scrollBy({ left: 400 })}
        >
          <ChevronRight />
        </button>
      </h2>
      <div className="mixes" ref={row}>
        {groups.map(([k, name, subtitle], i) => (
          <button key={k} onClick={() => choose(k, name)}>
            {art(k, i)}
            <b>{name}</b>
            <small>{subtitle}</small>
          </button>
        ))}
      </div>
    </>
  );
}
type WeekData = {
  seconds: number;
  previous_seconds: number;
  plays: number;
  previous_plays: number;
  artists: { name: string; plays: number }[];
  tracks: { id: number; plays: number }[];
  days: { date: string; seconds: number; plays: number }[];
  hours: number[];
  albums: { title: string }[];
  likes: number;
};
const clock = (s: number) =>
  Math.floor(s / 3600) +
  " ч " +
  Math.floor((s % 3600) / 60) +
  " мин " +
  Math.floor(s % 60) +
  " с";
export function Week({
  tracks,
  start,
}: {
  tracks: Track[];
  start: (t: Track, list: Track[]) => void;
}) {
  const [data, set] = useState<WeekData>(),
    [error, fail] = useState(false);
  useEffect(() => {
    fetch("/api/me/week")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(set)
      .catch(() => fail(true));
  }, []);
  if (!data)
    return (
      <p>{error ? "Не удалось загрузить статистику" : "Собираем неделю…"}</p>
    );
  const top = data.tracks
    .flatMap((x) => tracks.filter((t) => t.id === x.id))
    .slice(0, 10);
  const best = data.artists[0]?.name || "—";
  const max = Math.max(1, ...data.days.map((x) => x.seconds));
  function download() {
    const c = document.createElement("canvas");
    c.width = 1080;
    c.height = 1200;
    const ctx = c.getContext("2d")!,
      g = ctx.createLinearGradient(0, 0, 800, 1200);
    g.addColorStop(0, "#120c28");
    g.addColorStop(0.6, "#7235cb");
    g.addColorStop(1, "#e785be");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1080, 1200);
    ctx.fillStyle = "#fff";
    [
      "★ Sonora   /   Моя неделя",
      new Date().toLocaleDateString("ru"),
      clock(data!.seconds),
      data!.plays + " прослушиваний",
      "Артист недели",
      best,
      "Альбом недели",
      data!.albums[0]?.title || "—",
    ].forEach((v, i) => {
      ctx.font = "bold " + ([2, 5, 7].includes(i) ? 76 : 44) + "px Arial";
      ctx.fillText(v, 70, 120 + i * 135, 940);
    });
    const a = document.createElement("a");
    a.href = c.toDataURL();
    a.download = "Sonora-week.png";
    a.click();
  }
  return (
    <div className="weekly">
      <h2>
        Моя неделя
        <button onClick={download}>
          <ArrowDownToLine />
          Скачать PNG
        </button>
      </h2>
      <div className="weekHero">
        <small>ВРЕМЯ С МУЗЫКОЙ</small>
        <h1>{clock(data.seconds)}</h1>
        {data.plays} прослушиваний · {data.likes} лайков
        <p>
          Неделей раньше — {clock(data.previous_seconds)}, прослушиваний{" "}
          {data.previous_plays}
        </p>
        <div className="chart">
          {data.days.map((d) => (
            <div key={d.date} title={clock(d.seconds)}>
              <i style={{ height: 4 + (86 * d.seconds) / max + "px" }} />
              {d.date.slice(5)}
            </div>
          ))}
        </div>
      </div>
      <h2>Артист недели · {best}</h2>
      <p>
        Любимый альбом — {data.albums[0]?.title || "—"} · Пик активности —{" "}
        {Math.max(...data.hours) > 0
          ? data.hours.indexOf(Math.max(...data.hours)) + ":00"
          : "—"}
      </p>
      <h2>Топ треков</h2>
      {!top.length && (
        <p>Прослушай половину трека, чтобы он попал в статистику.</p>
      )}
      {top.map((t, i) => (
        <article key={t.id}>
          {i + 1}
          <button className="track" onClick={() => start(t, top)}>
            {t.title} · {t.artist}
          </button>
          {data.tracks.find((x) => x.id === t.id)?.plays}
        </article>
      ))}
    </div>
  );
}
