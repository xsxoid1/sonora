import Monitor from "./Monitor";
import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, Upload } from "lucide-react";
import "./admin.css";

type Row = {
  id: number;
  title: string;
  artist: string;
  genre: string;
  visible: boolean;
};
type Data = { users: number; tracks: Row[] };
const endpoint = "/api/admin/tracks";

async function request(path = "", options?: RequestInit) {
  const res = await fetch(endpoint + path, options);
  const data = await res.json();
  if (!res.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Проверьте поля и выбранные файлы",
    );
  return data;
}

export default function Admin({ refresh }: { refresh: () => void }) {
  const [{ tracks, users }, setData] = useState<Data>({ tracks: [], users: 0 });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    request()
      .then(setData)
      .catch((e) => setNotice(e.message));
  }, []);
  const total = tracks.filter((t) => t.visible).length;

  async function save(options: RequestInit, message: string, path = "") {
    setBusy(true);
    setNotice("");
    try {
      await request(path, options);
      setNotice(message);
      setData(await request());
      refresh();
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Ошибка сервера");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (!(data.get("cover") as File)?.size) data.delete("cover");
    if (await save({ method: "POST", body: data }, "Трек опубликован")) {
      form.reset();
      setHidden(false);
      setQuery("");
    }
  }

  const rows = tracks.filter(
    (t) =>
      (!hidden || !t.visible) &&
      [t.title, t.artist, t.genre]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="studio">
      <h2>Управление каталогом</h2>
      <div className="stats">
        <div>
          Опубликовано<b>{total}</b>
        </div>
        <div>
          Скрыто<b>{tracks.length - total}</b>
        </div>
        <div>
          Пользователи<b>{users}</b>
        </div>
      </div>
      <Monitor/><details>
        <summary>Добавить трек</summary>
        <form onSubmit={publish}>
          <label>
            Название
            <input name="title" required maxLength={120} />
          </label>
          <label>
            Исполнитель
            <input name="artist" required maxLength={120} />
          </label>
          <label>
            Жанр
            <input list="genres" name="genre" required maxLength={120} />
          </label>
          <datalist id="genres">
            {[...new Set(tracks.map((t) => t.genre))].map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <label>
            MP3 до 20 МБ
            <input name="audio" type="file" accept=".mp3" required />
          </label>
          <label>
            Обложка до 5 МБ (необязательно)
            <input name="cover" type="file" accept=".jpg,.jpeg,.png,.webp" />
          </label>
          <button disabled={busy}>
            <Upload />
            Опубликовать
          </button>
        </form>
      </details>
      <div role="status">{notice}</div>
      <div className="tools">
        <input
          aria-label="Поиск по каталогу"
          type="search"
          placeholder="Трек, исполнитель или жанр"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          className={hidden ? "active" : ""}
          onClick={() => setHidden(!hidden)}
          aria-pressed={hidden}
        >
          Только скрытые
        </button>
      </div>
      {!rows.length && <p>Нет подходящих записей</p>}
      {rows.map((t) => (
        <div className="entry" key={t.id}>
          <div>
            <b>{t.title}</b>
            <small>
              {t.artist} · {t.genre}
              {!t.visible && " · Скрыт"}
            </small>
          </div>
          <button
            disabled={busy}
            onClick={() =>
              save(
                {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ visible: !t.visible }),
                },
                t.visible ? "Трек скрыт" : "Трек снова в каталоге",
                "/" + t.id,
              )
            }
          >
            {t.visible ? (
              <>
                <EyeOff /> Скрыть
              </>
            ) : (
              <>
                <Eye /> Вернуть
              </>
            )}
          </button>
        </div>
      ))}
    </div>
  );
}

