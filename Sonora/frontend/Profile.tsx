import { useState, useRef, useEffect } from "react";
import {
  Camera,
  Settings2,
  Heart,
  Headphones,
  ListMusic,
  Play,
  Trash2,
} from "lucide-react";
import type { Track } from "./main";
import "./profile.css";

type Props = {
  user: { id: number; name: string; email: string; role: string };
  edit: () => void;
  tracks: Track[];
  start: (t: Track, list: Track[]) => void;
};
type Stats = {
  likes: number;
  plays: number;
  lists: number;
  artists: { name: string; plays: number }[];
  tracks: { id: number; plays: number }[];
};

export default function Profile(props: Props) {
  return <Personal key={props.user.id} {...props} />;
}

function Personal({ user, edit, tracks, start }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const key = "sonora.avatar." + user.id;
  const [avatar, update] = useState(() => localStorage.getItem(key));
  const [message, warn] = useState("");
  const [stats, show] = useState<Stats>();
  const [error, setError] = useState(false);
  const [stamp, reload] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    fetch("/api/me/stats")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (active) show(data);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [stamp]);
  async function change(file?: File) {
    try {
      let url = null;
      if (file) {
        if (
          file.size > 5 * 1024 * 1024 ||
          !["image/png", "image/jpeg", "image/webp"].includes(file.type)
        ) {
          warn("Выберите JPEG, PNG или WebP до 5 МБ");
          return;
        }
        const photo = await createImageBitmap(file);
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 320;
        const size = Math.min(photo.width, photo.height);
        canvas
          .getContext("2d")!
          .drawImage(
            photo,
            (photo.width - size) / 2,
            (photo.height - size) / 2,
            size,
            size,
            0,
            0,
            320,
            320,
          );
        photo.close();
        url = canvas.toDataURL("image/webp", 0.88);
        localStorage.setItem(key, url);
      } else localStorage.removeItem(key);
      update(url);
      window.dispatchEvent(new Event("sonora-avatar"));
      warn(file ? "Фото сохранено в этом браузере" : "Фото удалено");
    } catch {
      warn("Не удалось сохранить фото. Попробуйте другой файл.");
    }
  }
  const top =
    stats?.tracks.flatMap((row) => {
      const t = tracks.find((t) => t.id === row.id);
      return t ? [{ t, count: row.plays }] : [];
    }) ?? [];
  return (
    <div className="personal">
      <div className="identity">
        <button
          className="portrait"
          aria-label="Загрузить фото"
          title="Фото сохраняется только в этом браузере"
          onClick={() => input.current?.click()}
        >
          {avatar ? <img src={avatar} alt="" /> : user.name[0].toUpperCase()}
          <Camera />
        </button>
        <input
          hidden
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void change(f);
            e.target.value = "";
          }}
        />
        <div className="identity-text">
          <small>{user.role === "admin" ? "Администратор" : "Слушатель"}</small>
          <h1>{user.name}</h1>
          <small>{user.email}</small>
          <div className="personal-tools">
            <button onClick={edit}>
              <Settings2 />
              Настройки профиля
            </button>
            {avatar && (
              <button
                aria-label="Удалить фото"
                title="Удалить фото"
                onClick={() => change()}
              >
                <Trash2 />
              </button>
            )}
          </div>
          {message && <small role="status">{message}</small>}
        </div>
      </div>
      <h2>
        Моя статистика
        <button onClick={() => reload((v) => v + 1)}>Обновить</button>
      </h2>
      {error ? (
        <p role="alert">Статистика недоступна. Попробуйте обновить.</p>
      ) : !stats ? (
        <p>Загружаем статистику…</p>
      ) : (
        <>
          <div className="counters">
            <div>
              <Headphones />
              <b>{stats.plays}</b>Прослушивания
            </div>
            <div>
              <Heart />
              <b>{stats.likes}</b>В избранном
            </div>
            <div>
              <ListMusic />
              <b>{stats.lists}</b>Плейлисты
            </div>
          </div>
          {!stats.plays ? (
            <p>
              Прослушайте хотя бы половину песни, чтобы здесь появились ваши
              любимые треки и исполнители.
            </p>
          ) : (
            <div className="rankings">
              <div>
                <h2>Часто слушаю</h2>
                {top.map(({ t, count }) => (
                  <button
                    key={t.id}
                    onClick={() =>
                      start(
                        t,
                        top.map((x) => x.t),
                      )
                    }
                  >
                    <Play />
                    <div>
                      <b>{t.title}</b>
                      <small>{t.artist}</small>
                    </div>
                    <span>{count}</span>
                  </button>
                ))}
              </div>
              <div>
                <h2>Топ исполнителей</h2>
                {stats.artists.map((a, i) => (
                  <div className="artist-score" key={i}>
                    <b>{a.name}</b>
                    <span>{a.plays}</span>
                    <div>
                      <div
                        style={{
                          width: (100 * a.plays) / stats.artists[0].plays + "%",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
