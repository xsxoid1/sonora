import { useRef, useState, type FormEvent } from "react";
import {
  List,
  LayoutGrid,
  Pin,
  PinOff,
  Pencil,
  Plus,
  Search,
  X,
  Play,
} from "lucide-react";
import type { Track } from "./main";
import { cover } from "./Home";
import { useCollection } from "./Collection";
import releases from "./releases.json";
import "./library.css";

type Playlist = {
  id: number;
  title: string;
  track_ids: number[];
  pinned?: boolean;
  description?: string;
  cover_path?: string | null;
};
type Lists = {
  lists: Playlist[];
  onLists?: (next: Playlist[]) => void;
  tracks: Track[];
};
type Props = Lists & {
  user: { id: number };
  likes: number[];
  start: (t: Track, list: Track[]) => void;
  openArtist: (name: string) => void;
  openAlbum: (url: string) => void;
  openList: (id: number) => void;
  create: () => void;
};
const kinds = ["Всё", "Треки", "Альбомы", "Артисты", "Плейлисты"];
function duration(songs: Track[]) {
  const length = songs.reduce(
    (s, t) => s + (t.duration_sec > 1 ? t.duration_sec : 0),
    0,
  );
  const incomplete = songs.some((t) => t.duration_sec <= 1);
  return !length
    ? ""
    : (incomplete ? "от " : "") +
        Math.floor(length / 60) +
        ":" +
        String(length % 60).padStart(2, "0");
}
function Thumb({ images }: { images: string[] }) {
  return (
    <span className={"sleeve-thumb" + (images.length >= 4 ? " collage" : "")}>
      {(images.length
        ? images.slice(0, images.length >= 4 ? 4 : 1)
        : ["/star.svg"]
      ).map((s, i) => (
        <i
          key={i}
          style={{ backgroundImage: 'url("' + s + '"),url(/star.svg)' }}
        />
      ))}
    </span>
  );
}
function playlistArt(p: Playlist, tracks: Track[]) {
  return p.cover_path
    ? ["/" + p.cover_path.replace(/^\//, "")]
    : p.track_ids
        .slice(0, 4)
        .map((id) => tracks.find((t) => t.id === id))
        .map((t) => (t && cover(t)) || "/star.svg");
}
function PlaylistTools({ list, lists, onLists }: Lists & { list: Playlist }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, working] = useState(false),
    [error, warn] = useState("");
  const url = "/api/playlists/" + list.id;
  const sync = (p: Playlist) =>
    onLists?.(lists.map((l) => (l.id === p.id ? p : l)));
  async function save(fields: object, file?: File) {
    working(true);
    warn("");
    try {
      const r = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: list.title, ...fields }),
      });
      if (!r.ok) throw Error();
      sync(await r.json());
      if (file?.size) {
        const body = new FormData();
        body.append("cover", file);
        const result = await fetch(url + "/cover", { method: "POST", body });
        if (!result.ok) throw Error("cover");
        sync(await result.json());
      }
      ref.current?.close();
    } catch (e) {
      warn(
        e instanceof Error && e.message === "cover"
          ? "Описание сохранено, но обложка не загружена. Проверьте формат и размер."
          : "Не удалось сохранить плейлист.",
      );
    } finally {
      working(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    void save(
      { description: data.get("description") },
      data.get("cover") as File,
    );
  }
  const pin = (list.pinned ? "Открепить " : "Закрепить ") + list.title;
  return (
    <div className="playlist-tools">
      <button
        className={list.pinned ? "lit" : ""}
        disabled={busy}
        title={pin}
        aria-label={pin}
        onClick={() => save({ pinned: !list.pinned })}
      >
        {list.pinned ? <PinOff /> : <Pin />}
      </button>
      <button
        aria-label={"Оформить " + list.title}
        title="Описание и обложка"
        onClick={() => {
          ref.current?.showModal();
          warn("");
        }}
      >
        <Pencil />
      </button>
      {error && !ref.current?.open && <small role="alert">{error}</small>}
      <dialog ref={ref} className="sheet">
        <button
          className="dismiss"
          aria-label="Закрыть"
          onClick={() => ref.current?.close()}
        >
          <X />
        </button>
        <h2>{list.title}</h2>
        <form onSubmit={submit}>
          <textarea
            name="description"
            rows={4}
            maxLength={500}
            defaultValue={list.description}
            aria-label="Описание"
            placeholder="Описание плейлиста"
          />
          <small>Новая обложка · JPEG, PNG или WebP до 5 МБ</small>
          <input
            name="cover"
            aria-label="Обложка"
            type="file"
            accept="image/jpeg,image/png,image/webp"
          />
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            Сохранить
          </button>
        </form>
      </dialog>
    </div>
  );
}
export function PlaylistCard(props: Lists & { list: Playlist }) {
  const { list, tracks } = props;
  const songs = list.track_ids.flatMap((id) =>
    tracks.filter((t) => t.id === id),
  );
  return (
    <div className="playlist-banner">
      <Thumb images={playlistArt(list, tracks)} />
      <div>
        <h2>{list.title}</h2>
        <small>
          {["Плейлист", songs.length + " комп.", duration(songs)]
            .filter(Boolean)
            .join(" · ")}
        </small>
        {list.description && <p>{list.description}</p>}
        <PlaylistTools {...props} />
      </div>
    </div>
  );
}
type Item = {
  key: string;
  kind: number;
  title: string;
  info: string;
  images: string[];
  action: () => void;
  playlist?: Playlist;
  track?: Track;
};
export default function Library(props: Props) {
  const {
    tracks,
    user,
    lists,
    likes,
    start,
    create,
    openArtist,
    openAlbum,
    openList,
  } = props;
  const { library, error } = useCollection(user.id);
  const [q, search] = useState(""),
    [view, choose] = useState(0),
    [sort, order] = useState("new"),
    [grid, toggle] = useState(true);
  const items: Item[] = [];
  for (const l of [...lists].sort((a, b) => b.id - a.id)) {
    const songs = l.track_ids.flatMap((id) =>
      tracks.filter((t) => t.id === id),
    );
    items.push({
      key: "p" + l.id,
      kind: 4,
      title: l.title,
      info: ["Плейлист", l.track_ids.length + " комп.", duration(songs)]
        .filter(Boolean)
        .join(" · "),
      images: playlistArt(l, tracks),
      action: () => openList(l.id),
      playlist: l,
    });
  }
  for (const name of library.artists) {
    const album = releases.find((a) => a.artists.includes(name));
    items.push({
      key: "a" + name,
      kind: 3,
      title: name,
      info: "Исполнитель",
      images: album ? [album.cover] : [],
      action: () => openArtist(name),
    });
  }
  for (const url of library.albums) {
    const album = releases.find((a) => a.url === url);
    if (album)
      items.push({
        key: url,
        kind: 2,
        title: album.title,
        info: album.artists.join(" & ") + " · " + album.date.slice(0, 4),
        images: [album.cover.replace("100x100bb", "400x400bb")],
        action: () => openAlbum(url),
      });
  }
  for (const id of likes) {
    const t = tracks.find((t) => t.id === id);
    if (t)
      items.push({
        kind: 1,
        key: "t" + t.id,
        title: t.title,
        info: t.artist,
        track: t,
        images: [cover(t) || "/star.svg"],
        action: () => start(t, queue),
      });
  }
  const filtered = items.filter(
    (i) =>
      (!view || view === i.kind) &&
      [i.title, i.info, i.playlist?.description]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  if (sort === "old") filtered.reverse();
  filtered.sort(
    (a, b) =>
      Number(!!b.playlist?.pinned) - Number(!!a.playlist?.pinned) ||
      (sort === "az" ? a.title.localeCompare(b.title, "ru") : 0),
  );
  const queue = filtered.flatMap((i) => (i.track ? [i.track] : []));
  return (
    <div className="vault">
      <div className="v-title">
        <h2>Медиатека</h2>
        <button onClick={create}>
          <Plus />
          Новый плейлист
        </button>
      </div>
      <div className="chips">
        {kinds.map((kind, i) => (
          <button
            key={i}
            className={view === i ? "active" : ""}
            onClick={() => choose(i)}
          >
            {kind}
          </button>
        ))}
      </div>
      <div className="v-tools">
        <label>
          <Search />
          <input
            placeholder="Найти в медиатеке"
            value={q}
            type="search"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Сортировка"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option value="new">Сначала новые</option>
          <option value="old">Сначала старые</option>
          <option value="az">По алфавиту</option>
        </select>
        <button
          onClick={() => toggle(!grid)}
          aria-label={grid ? "Список" : "Сетка"}
        >
          {grid ? <List /> : <LayoutGrid />}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!filtered.length && (
        <p>
          {q
            ? "По запросу ничего не найдено"
            : "Сохраняйте альбомы, подписывайтесь на артистов и ставьте сердечки любимым трекам."}
        </p>
      )}
      <div className={grid ? "v-grid" : "v-list"}>
        {filtered.map((i) => (
          <div key={i.key} className={"vault-item kind" + i.kind}>
            <button onClick={i.action} className="v-target">
              <Thumb images={i.images} />
              <div>
                <b>
                  {i.playlist?.pinned && <Pin size={14} />} {i.title}
                </b>
                <small>{i.info}</small>
              </div>
              {!grid && i.track && <Play />}
            </button>
            {i.playlist && <PlaylistTools {...props} list={i.playlist} />}
          </div>
        ))}
      </div>
    </div>
  );
}
