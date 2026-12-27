import Deck from "./Player";
import { Wave, Week, Sky, Soni } from "./Atmosphere";
import Library, { PlaylistCard } from "./Library";
import Universe from "./Universe";
import {
  PanelLeft,
  PanelRight,
  ChartNoAxesColumn,
  Orbit,
  LibraryBig,
  Ellipsis,
} from "lucide-react";
import "./atmosphere.css";
import Focus from "./Focus";
import Profile from "./Profile";
import { Home, cover, artists } from "./Home";
import releases from "./releases.json";
import { Maximize2, Shield } from "lucide-react";
import "./v2.css";
import { Cloud, type Player } from "./Cloud";
import Albums from "./Albums";
import { DiscAlbum } from "lucide-react";
import { useMediaKeys } from "./useMediaKeys";
import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  House,
  Disc3,
  Heart,
  History,
  Search,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Shuffle,
  Repeat,
  AudioLines,
  ChevronRight,
  ListMusic,
  Music2,
  ListPlus,
  X,
  Plus,
  Trash2,
  Pencil,
  Check,
  UserRound,
} from "lucide-react";
import "@fontsource-variable/manrope";
import Admin from "./Admin";

export type Track = {
  id: number;
  title: string;
  artist: string;
  genre: string;
  audio_path: string;
  duration_sec: number;
  cover_path?: string;
};
type Account = { id: number; name: string; email: string; role: string };
type Playlist = {
  pinned?: boolean;
  id: number;
  title: string;
  track_ids: number[];
};
type Modal =
  | "Войти"
  | "Регистрация"
  | "Профиль"
  | "Новый плейлист"
  | "Переименовать"
  | "Добавить в плейлист"
  | "Удалить плейлист";
const pages = [
  "Главная",
  "Поиск",
  "Избранное",
  "История",
  "Очередь",
  "Плейлисты",
  "Управление каталогом",
  "Альбомы",
  "Профиль",
  "Медиатека",
  "Моя неделя",
  "Вселенная",
  "Подборка",
];
const icons = [
  House,
  Search,
  Heart,
  History,
  ListMusic,
  Music2,
  Disc3,
  DiscAlbum,
  UserRound,
  LibraryBig,
  ChartNoAxesColumn,
  Orbit,
];
const time = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
function Cover({ t }: { t: Track }) {
  const url = cover(t);
  return (
    <span
      className="cover"
      style={{
        backgroundImage: url
          ? "url(" + url + "),linear-gradient(135deg,#40295e,#171221)"
          : "url(/star.svg),linear-gradient(135deg,#40295e,#171221)",
        backgroundSize: url ? "cover" : "60%,cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    />
  );
}
class LoginExpired extends Error {}
async function api<T = void>(
  path: string,
  method = "GET",
  body?: object,
): Promise<T> {
  const res = await fetch("/api" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/auth"))
      throw new LoginExpired();
    throw new Error(
      typeof data?.detail === "string"
        ? data.detail
        : "Проверьте данные и повторите попытку",
    );
  }
  return data;
}
function App() {
  const [tracks, setTracks] = useState<Track[]>([]),
    [queue, setQueue] = useState<Track[]>([]);
  const [page, setPage] = useState(0),
    [q, search] = useState(""),
    [genre, filter] = useState("");
  const [likes, like] = useState<number[]>([]),
    [history, remember] = useState<number[]>([]);
  const [current, select] = useState<Track>(),
    [playing, play] = useState(false),
    [seconds, seek] = useState(0);
  const [volume, vol] = useState(() =>
      Math.max(
        0,
        Math.min(1, Number(localStorage.getItem("sonora.volume") ?? 0.65) || 0),
      ),
    ),
    [repeat, loop] = useState(false),
    [random, shuffle] = useState(false);
  const [error, warn] = useState(""),
    [user, setUser] = useState<Account | null>(null);
  const [lists, setLists] = useState<Playlist[]>([]),
    [opened, openList] = useState<number>();
  const selected = lists.find((l) => l.id === opened);
  const [modal, show] = useState<Modal>(),
    [target, pick] = useState<Track>();
  const dialog = useRef<HTMLDialogElement>(null);
  const ref = useRef<HTMLAudioElement>(null),
    elapsed = useRef(0),
    session = useRef(0);
  const [busy, working] = useState(false);
  const control = useRef<Player | null>(null);
  const [cloud, setCloud] = useState(0);
  const [duration, setDuration] = useState(0);
  const online = current?.audio_path.startsWith("https://");
  const total = online ? duration : current?.duration_sec || 0;
  const [focus, expand] = useState(false);
  const [dest, link] = useState({ artist: "", album: "" });
  const [toast, notify] = useState<{ text: string } | null>(null);
  const [avatar, avatarSet] = useState("");
  useEffect(() => {
    function update() {
      avatarSet(
        user ? localStorage.getItem("sonora.avatar." + user.id) || "" : "",
      );
    }
    update();
    window.addEventListener("sonora-avatar", update);
    return () => window.removeEventListener("sonora-avatar", update);
  }, [user]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => notify(null), 2400);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  function openArtist(name: string) {
    go(7);
    link({
      artist: name.split(" & ").find((n) => artists.includes(n)) || "",
      album: "",
    });
  }
  function openAlbum(url: string) {
    go(7);
    link({ artist: "", album: url });
  }
  const [volumeOpen, showVolume] = useState(false);
  const volumeBox = useRef<HTMLDivElement>(null);
  const lastVolume = useRef(0.65);
  useEffect(() => {
    if (volume) lastVolume.current = volume;
  }, [volume]);
  useEffect(() => {
    if (!volumeOpen) return;
    function outside(e: Event) {
      if (!volumeBox.current?.contains(e.target as Node)) showVolume(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        showVolume(false);
        volumeBox.current?.querySelector("button")?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("keydown", escape, true);
    };
  }, [volumeOpen]);

  const [mini, collapse] = useState(false),
    [wave, isWave] = useState(false),
    [dislikes, negative] = useState<number[]>([]);
  const [mixes, fill] = useState<Record<string, number[]>>({}),
    [mix, setMix] = useState({ name: "", ids: [] as number[] });
  const [popup, context] = useState<{ t: Track; x: number; y: number } | null>(
    null,
  );
  const [lost, missing] = useState<number[]>([]);
  function unavailable(t: Track) {
    missing((old) => (old.includes(t.id) ? old : [...old, t.id]));
    notify({ text: "Запись недоступна · " + t.title });
  }
  function menu(t: Track, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    context({
      t,
      x: Math.max(4, Math.min(innerWidth - 262, e.clientX)),
      y: Math.max(4, Math.min(innerHeight - 455, e.clientY)),
    });
  }
  useEffect(() => {
    if (!popup) return;
    const hide = () => context(null);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };
    document.addEventListener("click", hide);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", hide);
      document.removeEventListener("keydown", key);
    };
  }, [popup]);
  function insert(t: Track, next: boolean) {
    if (!current) return start(t, [t]);
    const rest = queue.filter((x) => x.id !== t.id);
    if (current.id === t.id) return notify({ text: "Этот трек уже выбран" });
    rest.splice(
      next ? rest.findIndex((x) => x.id === current.id) + 1 : rest.length,
      0,
      t,
    );
    setQueue(rest);
    notify({ text: next ? "Трек будет следующим" : "Добавлено в очередь" });
  }
  function dislike(t: Track) {
    if (!user) return ask("Войти");
    const on = dislikes.includes(t.id);
    api("/me/dislikes/" + t.id, on ? "DELETE" : "PUT")
      .then(() => {
        negative((old) =>
          on ? old.filter((i) => i !== t.id) : [...old, t.id],
        );
        notify({
          text: on ? "Возвращено в рекомендации" : "Исключено из волны",
        });
      })
      .catch(fail);
  }
  function choose(k: string, name: string) {
    if (k === "likes") return go(2);
    if (k === "history") return go(3);
    if (k === "week") return go(10);
    if (!user && !["daily", "discover"].includes(k)) return ask("Войти");
    const ids =
      mixes[k] ||
      (!user
        ? tracks
            .filter(
              (_, i) =>
                i % 17 === (k === "daily" ? new Date().getDate() % 17 : 4),
            )
            .slice(0, 16)
            .map((t) => t.id)
        : []);
    setMix({ name, ids });
    go(12);
  }
  useEffect(() => {
    fill({});
    negative([]);
    if (!user) return;
    let alive = true;
    api<number[]>("/me/dislikes")
      .then((v) => {
        if (alive) negative(v);
      })
      .catch(fail);
    const timer = setInterval(() => {
      if (!document.hidden)
        api<Account | null>("/me")
          .then((a) => {
            if (alive && !a) {
              void identify(null);
              go(0);
            }
          })
          .catch(fail);
    }, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [user?.id]);
  useEffect(() => {
    if (!user || page !== 0) return;
    let live = true;
    api<Record<string, number[]>>("/me/mixes")
      .then((v) => {
        if (live) fill(v);
      })
      .catch(fail);
    return () => {
      live = false;
    };
  }, [user?.id, page, history, likes, dislikes]);
  useEffect(() => {
    if (!user || !playing || !current) return;
    let from = performance.now();
    function flush() {
      const seconds = Math.min(
        60,
        Math.floor((performance.now() - from) / 1000),
      );
      if (seconds < 1) return;
      from += seconds * 1000;
      void fetch("/api/me/listen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ track_id: current?.id, seconds }),
        keepalive: true,
      }).catch(() => {});
    }
    const timer = setInterval(flush, 15000);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      clearInterval(timer);
      flush();
    };
  }, [current?.id, playing, user?.id]);
  function close() {
    show(undefined);
    pick(undefined);
    warn("");
  }
  function ask(mode: Modal) {
    warn("");
    show(mode);
  }
  useEffect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);
  function fail(e: unknown) {
    if (e instanceof LoginExpired) {
      void identify(null);
      go(0);
      ask("Войти");
      return;
    }
    warn(
      e instanceof Error && !(e instanceof TypeError)
        ? e.message
        : "Не удалось связаться с сервером",
    );
  }
  async function identify(account: Account | null) {
    const version = ++session.current;
    setUser(account);
    like([]);
    remember([]);
    setLists([]);
    openList(undefined);
    elapsed.current = 0;
    if (account) {
      const [liked, recent, playlists] = await Promise.all([
        api<number[]>("/me/likes"),
        api<number[]>("/me/history"),
        api<Playlist[]>("/playlists"),
      ]);
      if (session.current === version) {
        like(liked);
        remember([...new Set(recent)]);
        setLists(playlists);
      }
    }
  }
  async function loadTracks() {
    const all = await api<Track[]>("/tracks");
    all.sort((a, b) =>
      a.audio_path.startsWith("audio/") && b.audio_path.startsWith("audio/")
        ? a.id - b.id
        : b.id - a.id,
    );
    all.sort(
      (a, b) =>
        Number(a.audio_path.startsWith("https:")) -
        Number(b.audio_path.startsWith("https:")),
    );
    setTracks(all);
    const replacement = all.find((t) => t.id === current?.id);
    if (!replacement) {
      setCloud(0);
      play(false);
      audio().pause();
      audio().removeAttribute("src");
      audio().load();
      seek(0);
    }
    select(
      replacement ||
        all.find(
          (t) =>
            t.id === Number(new URLSearchParams(location.search).get("track")),
        ) ||
        all.find((t) => t.id === Number(localStorage.getItem("sonora.last"))) ||
        all[0],
    );
    setQueue(all);
  }
  useEffect(() => {
    loadTracks().catch(fail);
    api<Account | null>("/me").then(identify).catch(fail);
  }, []);
  useEffect(() => {
    ref.current!.volume = volume;
  }, [volume]);
  const audio = () => ref.current!;
  function go(p: number, id?: number) {
    expand(false);
    link({ artist: "", album: "" });
    if ([2, 3, 5, 8, 9, 10, 11].includes(p) && !user) {
      ask("Войти");
      return;
    }
    close();
    setPage(p);
    if (p === 1)
      setTimeout(
        () => document.querySelector<HTMLInputElement>("header input")?.focus(),
        50,
      );
    openList(id);
    filter("");
    search("");
    window.scrollTo(0, 0);
  }
  function start(t: Track, list = queue) {
    if (!t) return;
    if (list !== queue) isWave(false);
    missing((old) => old.filter((i) => i !== t.id));
    elapsed.current = 0;
    if (t.audio_path.startsWith("https:"))
      t =
        tracks.find(
          (x) =>
            !x.audio_path.startsWith("https:") &&
            x.artist === t.artist &&
            x.title === t.title,
        ) ?? t;
    setQueue(list);
    select(t);
    seek(0);
    warn("");
    control.current?.pause();
    play(false);
    if (t.audio_path.startsWith("https:")) {
      audio().pause();
      audio().removeAttribute("src");
      audio().load();
      setDuration(t.duration_sec === 1 ? 0 : t.duration_sec);
      setCloud((n) => n + 1);
      return;
    }
    setCloud(0);
    audio().src = "/api/tracks/" + t.id + "/audio";
    audio()
      .play()
      .catch((e) => {
        if (e.name !== "AbortError") warn("Не удалось воспроизвести трек");
      });
  }
  function toggle() {
    if (!current) return;
    if (online) {
      if (!control.current) start(current);
      else if (playing) control.current.pause();
      else control.current.play();
      return;
    }
    if (playing) audio().pause();
    else if (audio().getAttribute("src"))
      audio()
        .play()
        .catch(() => warn("Аудио недоступно"));
    else start(current);
  }
  function step(dir: number, end = false) {
    const index = queue.findIndex(
      (t) =>
        t.id === current?.id ||
        (t.artist === current?.artist && t.title === current?.title),
    );
    const next =
      random && queue.length > 1 && dir > 0
        ? index + 1 + Math.floor(Math.random() * (queue.length - 1))
        : index + dir;
    if (end && !random && next >= queue.length) {
      audio().currentTime = 0;
      elapsed.current = 0;
      return;
    }
    start(queue[(next + queue.length) % queue.length]);
  }
  useMediaKeys({
    title: current?.title,
    artist: current?.artist,
    toggle,
    step,
    volume,
    setVolume: vol,
    cloudSeek: online
      ? (delta) =>
          control.current?.seekTo(
            Math.max(0, Math.min(total, seconds + delta)) * 1000,
          )
      : undefined,
  });
  function progress() {
    if (online) return;
    const el = audio();
    seek(el.currentTime);
    if (!user || !current || elapsed.current < 0 || !el.played.length) return;
    let heard = 0;
    for (let i = 0; i < el.played.length; i++)
      heard += el.played.end(i) - el.played.start(i);
    logPlayed(heard, current.duration_sec);
  }
  function logPlayed(heard: number, length: number) {
    if (
      user &&
      current &&
      elapsed.current >= 0 &&
      length > 0 &&
      heard >= length / 2
    ) {
      elapsed.current = -1;
      const version = session.current;
      api("/me/history", "POST", { track_id: current.id })
        .then(() => {
          if (session.current === version)
            remember((h) =>
              [current.id, ...h.filter((id) => id !== current.id)].slice(0, 20),
            );
        })
        .catch(fail);
    }
  }
  function heart(t: Track, label = false) {
    const on = likes.includes(t.id);
    return (
      <button
        aria-label={on ? "Убрать из избранного" : "В избранное"}
        className={on ? "lit" : ""}
        onClick={() => {
          if (!user) return ask("Войти");
          const version = session.current;
          api("/me/likes/" + t.id, on ? "DELETE" : "PUT")
            .then(() => {
              if (session.current === version)
                notify({
                  text: on
                    ? "Убрано из избранного"
                    : "В избранном · " + t.title,
                });
              if (session.current === version)
                like((ids) => [
                  ...(on ? [] : [t.id]),
                  ...ids.filter((id) => id !== t.id),
                ]);
            })
            .catch(fail);
        }}
      >
        <Heart fill={on ? "currentColor" : "none"} />
        {label && (on ? "Убрать из избранного" : "В избранное")}
      </button>
    );
  }
  function addButton(t: Track) {
    return (
      <button
        title="Добавить в плейлист"
        aria-label="Добавить в плейлист"
        onClick={() => {
          if (!user) return ask("Войти");
          pick(t);
          ask("Добавить в плейлист");
        }}
      >
        <ListPlus />
      </button>
    );
  }
  async function mutate(task: () => Promise<void>) {
    if (busy) return;
    working(true);
    warn("");
    try {
      await task();
    } catch (e) {
      fail(e);
    } finally {
      working(false);
    }
  }
  async function membership(l: Playlist, t: Track, remove = false) {
    const next = await api<Playlist>(
      "/playlists/" + l.id + "/tracks/" + t.id,
      remove ? "DELETE" : "PUT",
    );
    setLists((old) =>
      [...old.filter((a) => a.id !== l.id), next].sort((a, b) => b.id - a.id),
    );
    notify({
      text: remove
        ? "Трек убран из плейлиста"
        : "Добавлено в «" + l.title + "»",
    });
    close();
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    void mutate(async () => {
      if (modal === "Войти" || modal === "Регистрация") {
        const account = await api<Account>(
          modal === "Войти" ? "/auth/login" : "/auth/register",
          "POST",
          data,
        );
        close();
        await identify(account);
        notify({ text: "Привет, " + account.name + "!" });
      } else if (modal === "Профиль") {
        setUser(await api<Account>("/me", "PATCH", data));
        close();
      } else if (modal === "Удалить плейлист" && selected) {
        await api("/playlists/" + selected.id, "DELETE");
        setLists((old) => old.filter((l) => l.id !== selected.id));
        go(5);
      } else {
        const edit = modal === "Переименовать" && selected;
        const item = await api<Playlist>(
          edit ? "/playlists/" + edit.id : "/playlists",
          edit ? "PATCH" : "POST",
          data,
        );
        setLists((old) => [item, ...old.filter((l) => l.id !== item.id)]);
        if (target) {
          ask("Добавить в плейлист");
          await membership(item, target);
        } else {
          go(5, item.id);
          notify({ text: edit ? "Плейлист переименован" : "Плейлист создан" });
        }
      }
    });
  }
  function byIds(ids: number[]) {
    return ids.flatMap((id) => tracks.filter((t) => t.id === id));
  }
  const base =
    page === 12
      ? byIds(mix.ids)
      : selected
        ? byIds(selected.track_ids)
        : page === 4
          ? queue
          : page === 3
            ? byIds(history)
            : page === 2
              ? byIds(likes)
              : tracks;
  const list = base.filter(
    (t) =>
      (!genre || t.genre === genre) &&
      (t.title + " " + t.artist).toLowerCase().includes(q.trim().toLowerCase()),
  );
  const home = !page && !q;
  const Control = playing ? Pause : Play;
  const library = page === 5 && !selected && !q;
  const login = modal === "Войти",
    register = modal === "Регистрация",
    profile = modal === "Профиль";
  return (
    <>
      <Sky track={playing ? current : undefined} />
      {popup && (
        <div
          className="track-menu"
          style={{ left: popup.x, top: popup.y }}
          onClick={() => context(null)}
        >
          <b>{popup.t.title}</b>
          {heart(popup.t, true)}
          <button
            onClick={() => {
              if (!user) return ask("Войти");
              pick(popup.t);
              ask("Добавить в плейлист");
            }}
          >
            Добавить в плейлист
          </button>
          <button onClick={() => insert(popup.t, false)}>
            Добавить в очередь
          </button>
          <button onClick={() => insert(popup.t, true)}>
            Воспроизвести следующим
          </button>
          <button onClick={() => openArtist(popup.t.artist)}>
            К исполнителю
          </button>
          {releases
            .filter(
              (a) =>
                a.artists.join(" & ") === popup.t.artist &&
                a.songs.includes(popup.t.title),
            )
            .slice(0, 1)
            .map((a) => (
              <button key={a.url} onClick={() => openAlbum(a.url)}>
                К альбому · {a.title}
              </button>
            ))}
          <button onClick={() => dislike(popup.t)}>
            {dislikes.includes(popup.t.id)
              ? "Вернуть в волну"
              : "Не рекомендовать"}
          </button>
          <button
            onClick={() =>
              navigator.clipboard
                .writeText(
                  location.origin + location.pathname + "?track=" + popup.t.id,
                )
                .then(() =>
                  notify({ text: "Ссылка для этого сервера скопирована" }),
                )
                .catch(fail)
            }
          >
            Скопировать ссылку
          </button>
          <button
            onClick={() =>
              alert(
                [
                  popup.t.title,
                  popup.t.artist,
                  popup.t.genre,
                  popup.t.audio_path.startsWith("https:")
                    ? "SoundCloud"
                    : "Локальный MP3",
                  popup.t.duration_sec > 1 ? time(popup.t.duration_sec) : "",
                ].join("\n"),
              )
            }
          >
            Информация о треке
          </button>
        </div>
      )}
      {toast && (
        <div className="notice" role="status" key={toast.text}>
          <Soni />
          {toast.text}
        </div>
      )}
      <aside
        className={(mini ? "compact" : "") + (playing ? " is-playing" : "")}
      >
        <div className="brandline">
          <button className="brand" onClick={() => go(0)}>
            <Soni />
            <b>Sonora</b>
          </button>
          <button
            className="fold"
            aria-label={mini ? "Развернуть меню" : "Свернуть меню"}
            onClick={() => collapse(!mini)}
          >
            <PanelLeft />
          </button>
        </div>
        <nav>
          {[0, 1, 9, 7, 2, 8, 10, 3, 11].map((i) => {
            const Icon = icons[i];
            return (
              <button
                key={i}
                title={pages[i]}
                onClick={() => go(i)}
                className={i === page ? "active" : ""}
              >
                <Icon />
                <b>{pages[i]}</b>
              </button>
            );
          })}
        </nav>
        {user?.role === "admin" && (
          <button onClick={() => go(6)}>
            <Shield />
            Управление
          </button>
        )}
        <div className="side-lists">
          <button onClick={() => (user ? ask("Новый плейлист") : ask("Войти"))}>
            ПЛЕЙЛИСТЫ <Plus />
          </button>
          {[...lists]
            .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
            .map((l) => (
              <button key={l.id} onClick={() => go(5, l.id)}>
                <Music2 />
                <b>{l.title}</b>
              </button>
            ))}
          {!lists.length && (
            <button onClick={() => go(5)}>
              <ListMusic />
              Мои плейлисты
            </button>
          )}
        </div>
        <button
          className="guest"
          aria-label={user ? "Профиль" : "Войти"}
          onClick={() => (user ? go(8) : ask("Войти"))}
        >
          <span>
            {avatar ? (
              <img src={avatar} alt="" />
            ) : user ? (
              user.name[0].toUpperCase()
            ) : (
              <UserRound />
            )}
          </span>
          <b>{user?.name || "Войти"}</b>
        </button>
      </aside>
      <main>
        <header>
          {page !== 6 && page !== 8 && (
            <label>
              <Search />
              <input
                placeholder="Поиск треков и исполнителей"
                type="search"
                value={q}
                onChange={(e) => {
                  if ([9, 10, 11].includes(page)) go(1);
                  search(e.target.value);
                }}
              />
            </label>
          )}
          <button
            className="side-toggle"
            title="Очередь"
            aria-label="Панель воспроизведения"
            onClick={() => window.dispatchEvent(new Event("sonora-queue"))}
          >
            <PanelRight />
          </button>{" "}
        </header>
        {error && !modal && <p role="alert">{error}</p>}
        <div key={page} className="screen">
          {page === 9 && user ? (
            <Library
              user={user}
              tracks={tracks}
              lists={lists}
              likes={likes}
              start={start}
              openArtist={openArtist}
              openAlbum={openAlbum}
              openList={(id) => go(5, id)}
              create={() => ask("Новый плейлист")}
              onLists={setLists}
            />
          ) : page === 10 && user ? (
            <Week tracks={tracks} start={start} />
          ) : page === 11 && user ? (
            <Universe tracks={tracks} openArtist={openArtist} />
          ) : page === 8 && user ? (
            <Profile
              user={user}
              edit={() => ask("Профиль")}
              tracks={tracks}
              start={start}
            />
          ) : page === 7 ? (
            <Albums
              menu={menu}
              userId={user?.id}
              login={() => ask("Войти")}
              key={dest.artist + dest.album}
              historyIds={history}
              initialAlbum={dest.album}
              initialArtist={dest.artist}
              query={q}
              clear={() => search("")}
              tracks={tracks}
              start={start}
              admin={user?.role === "admin"}
              refresh={loadTracks}
            />
          ) : page === 6 && user?.role === "admin" ? (
            <Admin refresh={loadTracks} />
          ) : library ? (
            <>
              <h2>Плейлисты</h2>
              <div className="shelf">
                <button onClick={() => ask("Новый плейлист")}>
                  <Plus />
                  Новый плейлист
                </button>
                {lists.map((l) => (
                  <button key={l.id} onClick={() => go(5, l.id)}>
                    <Music2 />
                    <b>{l.title}</b>
                    <small>{l.track_ids.length}</small>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              {selected && (
                <PlaylistCard
                  list={selected}
                  tracks={tracks}
                  onLists={setLists}
                  lists={lists}
                />
              )}
              {selected && (
                <div className="actions">
                  <button onClick={() => go(5)}>Все плейлисты</button>
                  <button
                    aria-label="Переименовать"
                    onClick={() => ask("Переименовать")}
                  >
                    <Pencil />
                  </button>
                  <button
                    aria-label="Удалить плейлист"
                    onClick={() => ask("Удалить плейлист")}
                  >
                    <Trash2 />
                  </button>
                </div>
              )}
              {home && (
                <>
                  <Wave
                    user={user?.name}
                    playing={playing}
                    wave={wave}
                    toggle={toggle}
                    choose={choose}
                    history={history}
                    likes={likes}
                    tracks={tracks}
                    mixes={mixes}
                    run={(query) =>
                      api<number[]>("/wave?" + query)
                        .then((ids) => {
                          const mix = byIds(ids).filter(
                            (t) => !lost.includes(t.id),
                          );
                          if (!mix.length)
                            return notify({
                              text: "Нет треков для этих условий",
                            });
                          start(mix[0], mix);
                          isWave(true);
                        })
                        .catch(fail)
                    }
                  />
                  <Home
                    album={openAlbum}
                    artist={openArtist}
                    recent={byIds(history)}
                    start={start}
                  />
                </>
              )}
              {!!q && (page === 0 || page === 1) && (
                <Albums
                  menu={menu}
                  userId={user?.id}
                  login={() => ask("Войти")}
                  query={q}
                  clear={() => search("")}
                  tracks={tracks}
                  start={start}
                  admin={user?.role === "admin"}
                  refresh={loadTracks}
                />
              )}
              {(!(page === 1 || !page) || tracks.length > 0) && (
                <>
                  <h2>
                    {home
                      ? "Треки для тебя"
                      : q
                        ? "Результаты поиска"
                        : page === 12
                          ? mix.name
                          : selected?.title || pages[page]}
                    {!home && <small>{list.length}</small>}
                  </h2>
                  {!home && (
                    <div className="chips">
                      {["", ...new Set(tracks.map((t) => t.genre))].map((g) => (
                        <button
                          className={genre === g ? "active" : ""}
                          key={g}
                          onClick={() => filter(g)}
                        >
                          {g || "Все"}
                        </button>
                      ))}
                    </div>
                  )}
                  {!list.length && (
                    <p>
                      {q || genre ? (
                        <>
                          <Soni /> Ничего не найдено
                        </>
                      ) : page === 2 ? (
                        "Нажмите на сердце рядом с треком"
                      ) : page === 3 ? (
                        "Прослушайте хотя бы половину трека, чтобы он появился в истории"
                      ) : selected ? (
                        "Добавьте треки из каталога с помощью кнопки со знаком плюс"
                      ) : (
                        "Нет треков"
                      )}
                    </p>
                  )}
                  {(home ? tracks.slice(0, 12) : list).map((t, i) => (
                    <article key={t.id} onContextMenu={(e) => menu(t, e)}>
                      <small>
                        {playing && t.id === current?.id ? (
                          <span className="meter">
                            <i />
                            <i />
                            <i />
                          </span>
                        ) : (
                          i + 1
                        )}
                      </small>
                      <button
                        className="track"
                        onClick={() =>
                          start(t, home ? tracks.slice(0, 12) : list)
                        }
                      >
                        <Cover t={t} />
                        <div>
                          <b className={current === t ? "lit" : ""}>
                            {t.title}
                          </b>
                          <small>{t.artist}</small>
                        </div>
                      </button>
                      <span>
                        {lost.includes(t.id) ? "Недоступен" : t.genre}
                      </span>
                      <button
                        aria-label="Действия с треком"
                        onClick={(e) => menu(t, e)}
                      >
                        <Ellipsis />
                      </button>
                      {selected ? (
                        <button
                          aria-label="Убрать из плейлиста"
                          onClick={() =>
                            mutate(() => membership(selected, t, true))
                          }
                        >
                          <X />
                        </button>
                      ) : (
                        addButton(t)
                      )}
                      {heart(t)}
                      <small>
                        {t.duration_sec === 1 &&
                        t.audio_path.startsWith("https:")
                          ? "SC"
                          : time(t.duration_sec)}
                      </small>
                    </article>
                  ))}
                </>
              )}
            </>
          )}
        </div>
      </main>
      {modal && (
        <dialog ref={dialog} onCancel={close} className="sheet">
          <button aria-label="Закрыть" className="dismiss" onClick={close}>
            <X />
          </button>
          <h2>{modal}</h2>
          {error && <p role="alert">{error}</p>}
          {modal === "Добавить в плейлист" && target ? (
            <>
              <p>
                {target.title} · {target.artist}
              </p>
              <div className="shelf">
                <button onClick={() => ask("Новый плейлист")}>
                  <Plus />
                  Новый плейлист
                </button>
                {lists.map((l) => (
                  <button
                    key={l.id}
                    disabled={busy || l.track_ids.includes(target.id)}
                    onClick={() => mutate(() => membership(l, target))}
                  >
                    <b>{l.title}</b>
                    {l.track_ids.includes(target.id) && <Check />}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <form key={modal} onSubmit={submit}>
              {profile && <small>{user?.email}</small>}
              {(profile || register) && (
                <input
                  name="name"
                  placeholder="Имя"
                  aria-label="Имя"
                  autoComplete="nickname"
                  required
                  maxLength={50}
                  defaultValue={user?.name}
                />
              )}
              {login || register ? (
                <>
                  <input
                    name="email"
                    placeholder="Электронная почта"
                    type="email"
                    aria-label="Электронная почта"
                    required
                    autoComplete="email"
                  />
                  <input
                    name="password"
                    placeholder="Пароль · от 8 символов"
                    aria-label="Пароль"
                    type="password"
                    autoComplete={login ? "current-password" : "new-password"}
                    required
                    minLength={8}
                    maxLength={128}
                  />
                </>
              ) : profile ? null : modal === "Удалить плейлист" ? (
                <p>Удалить «{selected?.title}»? Треки останутся в каталоге.</p>
              ) : (
                <input
                  name="title"
                  placeholder="Название плейлиста"
                  aria-label="Название плейлиста"
                  required
                  maxLength={80}
                  defaultValue={
                    modal === "Переименовать" ? selected?.title : ""
                  }
                />
              )}
              <button disabled={busy} className="primary">
                {login
                  ? "Войти"
                  : register
                    ? "Зарегистрироваться"
                    : modal === "Новый плейлист"
                      ? "Создать"
                      : modal === "Удалить плейлист"
                        ? "Удалить"
                        : "Сохранить"}
              </button>
              {(login || register) && (
                <button
                  type="button"
                  onClick={() => ask(login ? "Регистрация" : "Войти")}
                >
                  {login ? "Создать аккаунт" : "Уже есть аккаунт"}
                </button>
              )}
              {profile && (
                <>
                  <small>
                    В избранном {likes.length} · Плейлистов {lists.length}
                  </small>
                  {user?.role === "admin" && (
                    <button type="button" onClick={() => go(6)}>
                      Управление каталогом
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      mutate(async () => {
                        await api("/auth/logout", "POST");
                        await identify(null);
                        go(0);
                        setQueue(tracks);
                      })
                    }
                  >
                    Выйти
                  </button>
                </>
              )}
            </form>
          )}
        </dialog>
      )}
      <Deck
        {...{
          audioRef: ref,
          tracks,
          queue,
          setQueue,
          current,
          select,
          playing,
          play,
          seconds,
          seek,
          volume,
          vol,
          repeat,
          loop,
          random,
          shuffle,
          control,
          cloud,
          setDuration,
          online,
          total,
          focus,
          expand,
          openArtist,
          progress,
          logPlayed,
          start,
          toggle,
          step,
          heart,
          addButton,
          volumeBox,
          lastVolume,
          volumeOpen,
          showVolume,
          Cover,
          menu,
          dislikes,
          dislike,
          unavailable,
        }}
      />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
