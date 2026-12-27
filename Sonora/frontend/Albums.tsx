import { CollectionAction } from "./Collection";
import { useState, useEffect } from "react";
import releases from "./releases.json";
import {
  ArrowLeft,
  ArrowUpDown,
  Play,
  Disc3,
  AudioLines,
  Shuffle,
  Plus,
} from "lucide-react";
import "./releases.css";
import type { Track } from "./main";

type Release = (typeof releases)[number];
const artists = [
  "ROCKET",
  "PHARAOH",
  "CODE10",
  "3goth2002",
  "9mice",
  "Kai Angel",
  "kizaru",
];
const picture = (a: Release) => ({
  backgroundImage:
    'url("' +
    a.cover.replace("100x100bb", "500x500bb") +
    '"), url(/star.svg), linear-gradient(135deg,#472976,#171124)',
});
const date = (a: Release) => a.date.slice(0, 4);
function word(n: number, forms: string[]) {
  return forms[
    n % 100 > 10 && n % 100 < 15
      ? 2
      : n % 10 === 1
        ? 0
        : n % 10 >= 2 && n % 10 <= 4
          ? 1
          : 2
  ];
}
function playable(t: Track | undefined): t is Track {
  return !!t;
}

export default function Albums({
  menu,query,
  clear,
  tracks,
  start,
  admin,
  refresh,
  initialArtist = "",
  initialAlbum,
  historyIds = [],
  userId,
  login,
}: {
  menu:(t:Track,e:React.MouseEvent)=>void; query: string;
  clear: () => void;
  tracks: Track[];
  start: (t: Track, list: Track[]) => void;
  admin: boolean;
  refresh: () => Promise<void>;
  initialArtist?: string;
  initialAlbum?: string;
  historyIds?: number[];
  userId?: number;
  login?: () => void;
}) {
  const [artist, setArtist] = useState(initialArtist);
  const [album, open] = useState(releases.find((a) => a.url === initialAlbum));
  const [old, sort] = useState(false);
  const [status, message] = useState("");
  const [busy, working] = useState(false);
  const [rank, setRank] = useState<number[]>([]);
  useEffect(() => {
    if (!artist) return;
    const controller = new AbortController();
    fetch("/api/popular", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setRank(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [artist, tracks]);
  async function upload(file: File, title: string, artist: string) {
    const form = new FormData();
    form.set("audio", file);
    form.set("title", title);
    form.set("artist", artist);
    form.set("genre", "Хип-хоп");
    working(true);
    message("Загрузка…");
    try {
      const res = await fetch("/api/admin/tracks", {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        message((await res.json()).detail || "Ошибка загрузки");
        return;
      }
      await refresh();
      message("Сохранено на этом компьютере");
    } catch {
      message("Сервер недоступен");
    } finally {
      working(false);
    }
  }
  function visit(name = "", target?: Release) {
    clear();
    setArtist(name);
    open(target);
    message("");
    window.scrollTo(0, 0);
  }
  const q = query.trim().toLowerCase();
  const list = releases.filter(
    (a) =>
      (q || !artist || a.artists.includes(artist)) &&
      [a.title, ...a.artists, ...a.songs].join(" ").toLowerCase().includes(q),
  );
  const current = q ? undefined : album;
  const profile = q ? "" : artist;
  const hero = current || (profile && list[0]) || undefined;
  const byTitle = new Map<string, Track>();
  for (const t of tracks) {
    const key = t.artist + "|" + t.title;
    if (!byTitle.has(key) || !t.audio_path.startsWith("https:"))
      byTitle.set(key, t);
  }
  const lookup = (a: Release) =>
    a.songs.map((s) => byTitle.get(a.artists.join(" & ") + "|" + s));
  const songs = current ? lookup(current) : [];
  const discography = list.flatMap((a) =>
    lookup(a)
      .filter(playable)
      .map((track) => ({ a, track })),
  );
  const playableTracks = current
    ? songs.filter(playable)
    : discography.map((x) => x.track);
  const sorted = old ? [...list].reverse() : list;
  const highlights = (ids: number[]) =>
    ids
      .flatMap((id) => discography.filter((x) => x.track.id === id))
      .slice(0, 5);
  const hits = highlights(rank);
  const recent = highlights(historyIds);
  const featured = hits.length
    ? hits
    : recent.length
      ? recent
      : discography
          .filter((x, i, rows) => rows.findIndex((y) => y.a === x.a) === i)
          .slice(0, 5);
  function shuffle() {
    const mixed = [...playableTracks];
    for (let i = mixed.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
    }
    if (mixed.length) start(mixed[0], mixed);
  }
  return (
    <div className="releases" key={current?.url || profile || "catalog"}>
      {hero ? (
        <>
          <button
            className="relBack"
            onClick={() => visit(current ? profile : "")}
          >
            <ArrowLeft />
            {current && profile ? profile : "Все релизы"}
          </button>
          <div className={"relHero" + (current ? " record" : "")}>
            <div className="relAura" style={picture(hero)} />
            <div className="relArt" aria-hidden="true">
              {!current &&
                list
                  .slice(1, 3)
                  .reverse()
                  .map((a) => <div key={a.url} style={picture(a)} />)}
              <div style={picture(hero)} />
            </div>
            <div className="relInfo">
              <strong>
                <Disc3 />
                {current
                  ? current.count === 1
                    ? "СИНГЛ"
                    : current.title.endsWith(" - EP")
                      ? "МИНИ-АЛЬБОМ"
                      : "АЛЬБОМ"
                  : "ИСПОЛНИТЕЛЬ"}
              </strong>
              <h1>{current?.title || profile}</h1>
              <div className="relMeta">
                {current ? (
                  <>
                    {current.artists.map((n) => (
                      <button key={n} onClick={() => visit(n)}>
                        {n}
                      </button>
                    ))}{" "}
                    · {date(current)} · {current.count}{" "}
                    {word(current.count, ["трек", "трека", "треков"])}
                  </>
                ) : (
                  <>
                    {list.length}{" "}
                    {word(list.length, ["релиз", "релиза", "релизов"])} ·{" "}
                    {discography.length}{" "}
                    {word(discography.length, [
                      "трек доступен",
                      "трека доступно",
                      "треков доступно",
                    ])}
                  </>
                )}
              </div>
              <div className="relActions">
                {!!playableTracks.length && (
                  <>
                    <button
                      onClick={() => start(playableTracks[0], playableTracks)}
                    >
                      <Play fill="currentColor" />
                      Слушать
                    </button>
                    <button
                      aria-label="Перемешать треки"
                      title="Перемешать"
                      onClick={shuffle}
                    >
                      <Shuffle />
                    </button>
                  </>
                )}
                <CollectionAction
                  userId={userId}
                  artist={profile}
                  album={current?.url}
                  login={login}
                />
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <h2>
            Релизы <small>{list.length}</small>
          </h2>
          <div className="chips">
            <button className="active" onClick={() => visit()}>
              Все
            </button>
            {artists.map((n) => (
              <button key={n} onClick={() => visit(n)}>
                {n}
              </button>
            ))}
          </div>
        </>
      )}
      {current ? (
        <>
          <h2>
            Трек-лист{" "}
            <small>
              {playableTracks.length} из {current.count} доступно
            </small>
          </h2>
          {status && <p role="status">{status}</p>}
          <ol>
            {current.songs.map((s, i) => {
              const t = songs[i];
              const cloud = t?.audio_path.startsWith("https:");
              return (
                <li key={i}>
                  <div className="songline" onContextMenu={e=>t&&menu(t,e)}>
                    {t ? (
                      <button onClick={() => start(t, playableTracks)}>
                        <Play fill="currentColor" />
                        {s}
                      </button>
                    ) : (
                      <span>{s}</span>
                    )}
                    {t && (
                      <small>
                        {cloud
                          ? t.audio_path.startsWith("https://api.")
                            ? "SC · проверка"
                            : "SoundCloud"
                          : "MP3"}
                      </small>
                    )}
                    {t&&<button aria-label="Действия с треком" onClick={e=>menu(t,e)}>•••</button>}{admin && (!t || cloud) ? (
                      <label title="Загрузить MP3 до 20 МБ">
                        <Plus />
                        MP3
                        <input
                          aria-label={"Загрузить " + s}
                          type="file"
                          accept=".mp3"
                          disabled={busy}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f)
                              void upload(f, s, current.artists.join(" & "));
                            e.target.value = "";
                          }}
                        />
                      </label>
                    ) : !t ? (
                      <small>Нет файла</small>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        <>
          {profile && featured.length > 0 && (
            <>
              <h2>
                {hits.length
                  ? "Популярное в Sonora"
                  : recent.length
                    ? "Вы слушали"
                    : "Знакомство с артистом"}
              </h2>
              {featured.map(({ track, a }, i) => (
                <button
                  className="relHit"
                  key={a.url + track.id}
                  onClick={() =>
                    start(
                      track,
                      featured.map((x) => x.track),
                    )
                  }
                >
                  <small>{i + 1}</small>
                  <span style={picture(a)} />
                  <div>
                    <b>{track.title}</b>
                    <small>{a.title}</small>
                  </div>
                  <AudioLines />
                </button>
              ))}
            </>
          )}
          {list.length ? (
            <>
              <div className="relOrder">
                {profile ? <h2>Дискография</h2> : <span />}
                <button onClick={() => sort(!old)}>
                  <ArrowUpDown />
                  {old ? "Сначала старые" : "Сначала новые"}
                </button>
              </div>
              <div className="albums">
                {sorted.map((a) => (
                  <button key={a.url} onClick={() => visit(profile, a)}>
                    <span style={picture(a)}>
                      <Disc3 />
                    </span>
                    <b>{a.title}</b>
                    <small>
                      {a.artists.join(" & ")} · {date(a)}
                    </small>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p>Ничего не найдено</p>
          )}
        </>
      )}
    </div>
  );
}
