import {
  useEffect,
  useRef,
  useState,
  type RefObject,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  ListMusic,
  Maximize2,
  Shuffle,
  Repeat,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Timer,
  Mic2,
  Ellipsis,
  Search,

  X,
  ThumbsDown,
  ArrowUpToLine,
  AudioLines,
} from "lucide-react";
import type { Track } from "./main";
import { Cloud, type Player } from "./Cloud";
import Focus from "./Focus";
import "./player.css";

type DeckProps = {
  audioRef: RefObject<HTMLAudioElement | null>;
  tracks: Track[];
  queue: Track[];
  setQueue: (tracks: Track[]) => void;
  current?: Track;
  select: (t: Track) => void;
  playing: boolean;
  play: (v: boolean) => void;
  seconds: number;
  seek: (s: number) => void;
  volume: number;
  vol: (v: number) => void;
  repeat: boolean;
  loop: (v: boolean) => void;
  random: boolean;
  shuffle: (v: boolean) => void;
  control: RefObject<Player | null>;
  cloud: number;
  setDuration: (n: number) => void;
  online?: boolean;
  total: number;
  focus: boolean;
  expand: (v: boolean) => void;
  openArtist: (s: string) => void;
  progress: () => void;
  logPlayed: (heard: number, length: number) => void;
  start: (t: Track, list?: Track[]) => void;
  toggle: () => void;
  step: (dir: number, end?: boolean) => void;
  heart: (t: Track) => ReactNode;
  addButton: (t: Track) => ReactNode;
  volumeBox: RefObject<HTMLDivElement | null>;
  lastVolume: RefObject<number>;
  volumeOpen: boolean;
  showVolume: (v: boolean) => void;
  Cover: (p: { t: Track }) => ReactNode;
  menu: (t: Track, e: MouseEvent<HTMLButtonElement>) => void;
  dislike: (t: Track) => void;
  dislikes: number[];
  unavailable: (t: Track) => void;
};
const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const matches = (a: Track, b: Track) =>
  a.id === b.id || (a.artist === b.artist && a.title === b.title);
function parse(text: string) {
  const offset = Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0) / 1000;
  return text
    .split(/\r?\n/)
    .flatMap((line) => {
      const phrase = line.replace(/\[\d+:\d+(?:\.\d+)?\]/g, "").trim();
      return phrase
        ? [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)].map((m) => ({
            at: Math.max(0, +m[1] * 60 + +m[2] + offset),
            phrase,
          }))
        : [];
    })
    .sort((a, b) => a.at - b.at);
}
function Lyrics({
  id,
  seconds,
  jump,
}: {
  id: number;
  seconds: number;
  jump: (s: number) => void;
}) {
  const key = "sonora.lrc." + id;
  const [lines, set] = useState(() => parse(localStorage.getItem(key) || ""));
  const [error, warn] = useState("");
  const active = lines.findIndex((l) => l.at > seconds);
  const now = (active < 0 ? lines.length : active) - 1;
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = holder.current?.children[now] as HTMLElement | undefined;
    if (node && holder.current)
      holder.current.scrollTop =
        node.offsetTop - holder.current.clientHeight * 0.38;
  }, [now, lines]);
  return (
    <>
      <div className="sq-lyrics" ref={holder}>
        {!lines.length && (
          <p>
            Загрузите файл .lrc с временными метками. Текст сохранится для этого
            трека в браузере.
          </p>
        )}
        {lines.map((l, i) => (
          <button
            key={i}
            className={i === now ? "lit" : ""}
            onClick={() => jump(l.at)}
          >
            {l.phrase}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <label className="sq-file">
        Загрузить .lrc
        <input
          type="file"
          accept=".lrc"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              if (file.size > 300000) throw Error();
              const data = await file.text(),
                parsed = parse(data);
              if (!parsed.length) throw Error();
              localStorage.setItem(key, data);
              set(parsed);
              warn("");
            } catch {
              warn(
                "Не удалось сохранить текст. Проверьте формат LRC и размер до 300 КБ.",
              );
            }
          }}
        />
      </label>
    </>
  );
}

export default function Deck(p: DeckProps) {
  const {
    audioRef,
    current: t,
    tracks,
    queue,
    setQueue,
    online,
    control,
    focus,
    expand,
    openArtist,
    start,
    step,
    playing,
    play,
    seek,
    volume,
    vol,
    seconds,
    total,
    Cover,
  } = p;
  const [open, display] = useState(() => window.innerWidth >= 1140);
  const [tab, view] = useState(0),
    [search, filter] = useState("");
  const [timer, schedule] = useState(0),
    [left, count] = useState(0),
    [timers, popup] = useState(false);
  const [limit, page] = useState(40);
  const [hint, tooltip] = useState<number>();
  const pending = useRef(Number(localStorage.getItem("sonora.position")) || 0);
  const saved = useRef(Number(localStorage.getItem("sonora.last")));
  const timeRef = useRef(0);
  const drag = useRef<number | undefined>(undefined);
  const latest = useRef(p);
  latest.current = p;
  function jump(s: number) {
    const pos = Math.max(0, Math.min(total || s, s));
    if (online && control.current) control.current.seekTo(pos * 1000);
    else if (!online && audioRef.current?.src)
      audioRef.current.currentTime = pos;
    else pending.current = pos;
    seek(pos);
  }
  function resume() {
    if (pending.current > 0 && saved.current === t?.id) {
      const position = pending.current;
      pending.current = 0;
      jump(position);
    }
  }
  useEffect(() => {
    if (!t) return;
    if (saved.current !== t.id) {
      pending.current = 0;
      saved.current = t.id;
      localStorage.setItem("sonora.last", String(t.id));
      localStorage.setItem("sonora.position", "0");
    } else if (!playing && pending.current > 0) seek(pending.current);
  }, [t?.id]);
  useEffect(() => {
    if (playing && t && Math.floor(seconds) !== timeRef.current) {
      timeRef.current = Math.floor(seconds);
      localStorage.setItem(
        "sonora.position",
        String(total && seconds >= total - 2 ? 0 : timeRef.current),
      );
    }
  }, [seconds, playing]);
  useEffect(() => {
    const toggle = () => {
      if (latest.current.focus) {
        expand(false);
        display(true);
      } else display((x) => !x);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        popup(false);
        if (window.innerWidth < 1140) display(false);
      }
    };
    window.addEventListener("sonora-queue", toggle);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("sonora-queue", toggle);
      window.removeEventListener("keydown", esc);
    };
  }, []);
  useEffect(() => {
    if (!timer) return;
    const tick = () => {
      count(Math.ceil((timer - Date.now()) / 1000));
      if (Date.now() >= timer) {
        latest.current.control.current?.pause();
        latest.current.audioRef.current?.pause();
        schedule(0);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [timer]);
  useEffect(() => {
    const mobile=window.matchMedia("(min-width: 1140px)");
    const change=()=>display(mobile.matches);
    mobile.addEventListener("change",change);
    return ()=>mobile.removeEventListener("change",change);
  },[]);
  useEffect(()=>{page(40)},[search,tab,t?.id])
  const index = t ? queue.findIndex((q) => matches(q, t)) : -1;
  const upcoming = queue.slice(index + 1);
  function update(items: Track[]) {
    if (t) setQueue([...queue.slice(0, Math.max(index, 0)), t, ...items]);
  }
  function move(i: number, j: number) {
    const next = [...upcoming];
    next.splice(j, 0, ...next.splice(i, 1));
    update(next);
  }
  function panel(n: number) {
    expand(false);
    view(n);
    display(true);
    filter("");
  }
  const Control = playing ? Pause : Play;
  const duration = total > 1 ? total : 0;
  const position = duration ? Math.min(1, seconds / duration) : 0;
  return (
    <>
      <audio
        onError={() => {
          if (t && !online) p.unavailable(t);
        }}
        ref={audioRef}
        loop={p.repeat}
        onLoadedMetadata={resume}
        onTimeUpdate={p.progress}
        onEnded={() => step(1, true)}
        onPause={() => !online && play(false)}
        onPlaying={() => !online && play(true)}
      />
      {t && (
        <>
          {open && !focus && (
            <div
              className="sonora-queue"
              role="complementary"
              aria-label="Очередь воспроизведения"
            >
              <div className="sq-top">
                {["Далее", "Текст", "Похожие"].map((n, i) => (
                  <button
                    key={n}
                    className={i === tab ? "sq-current" : ""}
                    onClick={() => panel(i)}
                  >
                    {n}
                  </button>
                ))}
                <button
                  aria-label="Закрыть очередь"
                  onClick={() => display(false)}
                >
                  <X />
                </button>
              </div>
              {tab !== 1 && (
                <label className="sq-search">
                  <Search />
                  <input
                    placeholder="Поиск по трекам"
                    type="search"
                    value={search}
                    onChange={(e) => filter(e.target.value)}
                  />
                </label>
              )}
              <div className="sq-label">Сейчас играет</div>
              <button className="sq-track highlighted" onClick={p.toggle}>
                <Cover t={t} />
                <div>
                  <b>{t.title}</b>
                  <small>{t.artist}</small>
                </div>
                {playing ? <AudioLines /> : <Play />}
              </button>
              {tab === 1 ? (
                <Lyrics key={t.id} id={t.id} seconds={seconds} jump={jump} />
              ) : (
                <>
                  <div className="sq-label">
                    {tab ? "Похожие" : "Далее"}
                    {!tab && (
                      <>
                        <button
                          aria-label="Перемешать очередь"
                          onClick={() => {
                            const next = [...upcoming];
                            for (let i = next.length - 1; i > 0; i--) {
                              const j = Math.floor(Math.random() * (i + 1));
                              [next[i], next[j]] = [next[j], next[i]];
                            }
                            update(next);
                          }}
                        >
                          <Shuffle />
                        </button>
                        <button onClick={() => update([])}>Очистить</button>
                      </>
                    )}
                  </div>
                  <div className="sq-scroll" onScroll={event=>{
const el=event.currentTarget
if(tab===0&&el.scrollHeight-el.scrollTop-el.clientHeight<220&&limit<upcoming.length)page(n=>n+40)
}}>
                    {(tab
                      ? tracks
                          .filter(
                            (q) =>
                              !matches(q, t) &&
                              !p.dislikes.includes(q.id) &&
                              (q.artist === t.artist || q.genre === t.genre),
                          )
                          .sort(
                            (a, b) =>
                              Number(b.artist === t.artist) -
                              Number(a.artist === t.artist),
                          )
                      : upcoming
                    )
                      .map((q, i) => ({ q, i }))
                      .filter(({ q }) =>
                        (q.title + " " + q.artist)
                          .toLowerCase()
                          .includes(search.toLowerCase().trim()),
                      )
                      .slice(0, tab ? 30 : limit)
                      .map(({ q, i }) => (
                        <div
                          className="sq-row"
                          key={q.id + "-" + i}
                          draggable={!tab}
                          onDragStart={() => {
                            drag.current = i;
                          }}
                          onDragEnd={() => {
                            drag.current = undefined;
                          }}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (!tab && drag.current !== undefined)
                              move(drag.current, i);
                          }}
                        >
                          <button
                            className="sq-track"
                            onContextMenu={(e) => p.menu(q, e)}
                            onClick={() =>
                              start(
                                q,
                                tab
                                  ? [
                                      q,
                                      ...upcoming.filter((a) => !matches(a, q)),
                                    ]
                                  : queue,
                              )
                            }
                          >
                            <Cover t={q} />
                            <div>
                              <b>{q.title}</b>
                              <small>{q.artist}</small>
                            </div>
                          </button>
                          <small>
                            {q.duration_sec > 1 ? clock(q.duration_sec) : "SC"}
                          </small>
                          <button
                            title="Слушать следующим"
                            aria-label={"Следующим " + q.title}
                            onClick={() =>
                              tab
                                ? update([
                                    q,
                                    ...upcoming.filter((a) => !matches(a, q)),
                                  ])
                                : move(i, 0)
                            }
                          >
                            <ArrowUpToLine />
                          </button>
                          {!tab && (
                            <button
                              title="Убрать из очереди"
                              aria-label={"Убрать " + q.title}
                              onClick={() =>
                                update(upcoming.filter((a, j) => j !== i))
                              }
                            >
                              <X />
                            </button>
                          )}
                        </div>
                      ))}
                  </div>
                </>
              )}
            </div>
          )}
          {focus && (
            <Focus
              track={t}
              close={() => expand(false)}
              playing={playing}
              artist={() => openArtist(t.artist)}
            />
          )}
          <footer className="deck">
            <div className="now">
              <button
                className="enlarge"
                aria-label="Развернуть плеер"
                onClick={() => expand(!focus)}
              >
                <Cover key={t.id} t={t} />
                <Maximize2 />
              </button>
              <div>
                <b>{t.title}</b>
                <button className="credit" onClick={() => openArtist(t.artist)}>
                  {t.artist}
                </button>
                {online && p.cloud > 0 && (
                  <Cloud
                    unavailable={() => p.unavailable(t)}
                    key={p.cloud}
                    control={control}
                    track={t}
                    volume={volume}
                    onPlay={(v) => {
                      play(v);
                      if (v) resume();
                    }}
                    onTime={seek}
                    onDuration={p.setDuration}
                    onHeard={p.logPlayed}
                    onFinish={() => {
                      play(false);
                      seek(0);
                      if (p.repeat) start(t);
                      else step(1, true);
                    }}
                    onNext={() => step(1)}
                  />
                )}
              </div>
              {p.heart(t)}
              <button
                className={p.dislikes.includes(t.id) ? "lit" : ""}
                aria-label="Не рекомендовать"
                onClick={() => p.dislike(t)}
              >
                <ThumbsDown />
              </button>
            </div>
            <div className="center">
              <div className="controls">
                <button
                  aria-label="Вразброс"
                  className={p.random ? "lit" : ""}
                  onClick={() => p.shuffle(!p.random)}
                >
                  <Shuffle />
                </button>
                <button aria-label="Назад" onClick={() => step(-1)}>
                  <SkipBack fill="currentColor" />
                </button>
                <button
                  className="toggle"
                  aria-label={playing ? "Пауза" : "Играть"}
                  onClick={p.toggle}
                >
                  <Control fill="currentColor" />
                </button>
                <button aria-label="Далее" onClick={() => step(1)}>
                  <SkipForward fill="currentColor" />
                </button>
                <button
                  aria-label="Повтор"
                  className={p.repeat ? "lit" : ""}
                  onClick={() => p.loop(!p.repeat)}
                >
                  <Repeat />
                </button>
              </div>
            </div>
            <div className="deck-seek">
              <input
                aria-label="Перемотка"
                type="range"
                min="0"
                max={duration}
                value={seconds}
                style={{
                  background:
                    "linear-gradient(to right,#c4a0ff " +
                    position * 100 +
                    "%,#ffffff21 " +
                    position * 100 +
                    "%)",
                }}
                onChange={(e) => jump(+e.target.value)}
                onMouseMove={(e) => {
                  const box = e.currentTarget.getBoundingClientRect();
                  tooltip(
                    Math.max(
                      0,
                      Math.min(1, (e.clientX - box.left) / box.width),
                    ),
                  );
                }}
                onMouseLeave={() => tooltip(undefined)}
              />
              {hint !== undefined && (
                <span
                  style={{
                    left: "clamp(35px," + 100 * hint + "%,calc(100% - 35px))",
                  }}
                >
                  {clock(duration * hint)}
                </span>
              )}
            </div>
            <div className="volume">
              <small>
                {clock(seconds)} / {duration ? clock(duration) : "–:––"}
              </small>
              <button
                title="Таймер сна"
                aria-label="Таймер сна"
                className={timer ? "lit" : ""}
                onClick={() => popup(!timers)}
              >
                <Timer />
              </button>
              {timers && (
                <div className="sleep-pop">
                  <b>Таймер сна</b>
                  {timer > 0 && (
                    <button
                      onClick={() => {
                        schedule(0);
                        popup(false);
                      }}
                    >
                      Отменить · {clock(left)}
                    </button>
                  )}
                  {[5, 15, 30, 45, 60].map((m) => (
                    <button
                      key={m}
                      onClick={() => {
                        schedule(Date.now() + m * 60000);
                        popup(false);
                      }}
                    >
                      {m} мин
                    </button>
                  ))}
                </div>
              )}
              <button aria-label="Текст" onClick={() => panel(1)}>
                <Mic2 />
              </button>
              <button
                aria-label="Очередь"
                className={open && !focus ? "lit" : ""}
                onClick={() => (open && !focus ? display(false) : panel(0))}
              >
                <ListMusic />
              </button>
              <div className="volume-control" ref={p.volumeBox}>
                <button
                  aria-label="Громкость"
                  onClick={() => p.showVolume(!p.volumeOpen)}
                  aria-expanded={p.volumeOpen}
                >
                  {volume ? <Volume2 /> : <VolumeX />}
                </button>
                {p.volumeOpen && (
                  <div className="volume-panel">
                    <button
                      aria-label={volume ? "Выключить звук" : "Включить звук"}
                      onClick={() => vol(volume ? 0 : p.lastVolume.current)}
                    >
                      {volume ? <Volume2 /> : <VolumeX />}
                    </button>
                    <input
                      aria-label="Громкость"
                      type="range"
                      min="0"
                      max="1"
                      step=".01"
                      value={volume}
                      onChange={(e) => vol(+e.target.value)}
                    />
                    <output>{Math.round(volume * 100)}%</output>
                  </div>
                )}
              </div>
              <button aria-label="Ещё" onClick={(e) => p.menu(t, e)}>
                <Ellipsis />
              </button>
            </div>
          </footer>
        </>
      )}
    </>
  );
}
