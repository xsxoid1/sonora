import { useState, useEffect } from "react";
type User = {
  online: boolean;
  blocked: boolean;
  sessions: number;
  id: number;
  name: string;
  email: string;
  role: string;
  last_seen: string;
  joined: string;
  likes: number;
  lists: number;
  plays: number;
};
type Entry = {
  id: number;
  created_at: string;
  user_id: number;
  method: string;
  path: string;
  status: number;
  elapsed_ms: number;
  error: string;
};
type Data = {
  analytics: {
    online: number;
    plays: number;
    seconds: number;
    days: { date: string; seconds: number; plays: number }[];
  };
  users: User[];
  events: Entry[];
  more: boolean;
};
const date = (v: string) => (v ? new Date(v).toLocaleString("ru-RU") : "—");
export default function Monitor() {
  const [tab, set] = useState(0),
    [uid, user] = useState(0),
    [page, move] = useState(0),
    [errors, filter] = useState(false);
  const [data, save] = useState<Data>(),
    [version, reload] = useState(0),
    [error, warn] = useState("");
  useEffect(() => {
    if (!tab) return;
    let active = true;
    warn("");
    fetch(
      "/api/admin/monitor?offset=" +
        page * 100 +
        "&errors=" +
        errors +
        "&user_id=" +
        uid,
    )
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => {
        if (active) save(d);
      })
      .catch(() => {
        if (active) warn("Журнал недоступен. Проверьте права и подключение.");
      });
    return () => {
      active = false;
    };
  }, [page, errors, uid, version, tab]);
  async function patch(u: User, fields: object) {
    if (!confirm("Изменить доступ для " + u.email + "?")) return;
    const r = await fetch("/api/admin/users/" + u.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    if (!r.ok) {
      warn((await r.json()).detail || "Ошибка изменения прав");
      return;
    }
    reload((x) => x + 1);
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data?.events, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "sonora-events-" + (page + 1) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return (
    <div className="audit">
      <div>
        {["Пользователи", "Журнал API", "Аналитика"].map((s, i) => (
          <button
            key={i}
            className={tab === i + 1 ? "active" : ""}
            onClick={() => set(tab === i + 1 ? 0 : i + 1)}
          >
            {s}
          </button>
        ))}
        {!!tab && <button onClick={() => reload(version + 1)}>Обновить</button>}
      </div>
      {!!tab && error && <p role="alert">{error}</p>}
      {tab === 1 && data && (
        <>
          <p>
            Последняя активность — время последнего запроса с аккаунта. Нажмите
            на имя для просмотра событий.
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "ID",
                    "Пользователь",
                    "Роль",
                    "Доступ",
                    "В сети / Сессии",
                    "Регистрация",
                    "Активность",
                    "Лайки",
                    "Плейлисты",
                    "Прослушивания",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.id}</td>
                    <td>
                      <button
                        onClick={() => {
                          user(u.id);
                          filter(false);
                          move(0);
                          set(2);
                        }}
                      >
                        {u.name}
                      </button>
                      {u.email}
                    </td>
                    <td>
                      <button
                        title="Сменить роль"
                        onClick={() =>
                          patch(u, {
                            role: u.role === "admin" ? "listener" : "admin",
                          })
                        }
                      >
                        {u.role === "admin" ? "Администратор" : "Слушатель"} ↔
                      </button>
                    </td>
                    <td>
                      <button onClick={() => patch(u, { blocked: !u.blocked })}>
                        {u.blocked ? "Разблокировать" : "Заблокировать"}
                      </button>
                    </td>
                    <td>
                      {u.online ? "🟢" : "—"} / {u.sessions}
                    </td>
                    <td>{date(u.joined)}</td>
                    <td>{date(u.last_seen)}</td>
                    <td>{u.likes}</td>
                    <td>{u.lists}</td>
                    <td>{u.plays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {tab === 3 && data && (
        <div className="analytics">
          <b>
            Онлайн {data.analytics.online} · За 7 дней {data.analytics.plays}{" "}
            прослушиваний · {Math.round(data.analytics.seconds / 60)} мин
          </b>
          <div className="chart" style={{ width: "100%" }}>
            {data.analytics.days.map((d) => (
              <div key={d.date} title={d.seconds + " с"}>
                {d.plays}
                <i
                  style={{
                    height:
                      5 +
                      (85 * d.plays) /
                        Math.max(
                          1,
                          ...data.analytics.days.map((x) => x.plays),
                        ) +
                      "px",
                  }}
                />
                {d.date.slice(5)}
              </div>
            ))}
          </div>
        </div>
      )}
      {tab === 2 && data && (
        <>
          <div>
            <select
              aria-label="Аккаунт"
              value={uid}
              onChange={(e) => {
                user(+e.target.value);
                move(0);
              }}
            >
              <option value={0}>Все запросы</option>
              {data.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.email}
                </option>
              ))}
            </select>
            <button
              className={errors ? "active" : ""}
              onClick={() => {
                filter(!errors);
                move(0);
              }}
            >
              Только ошибки
            </button>
            <button onClick={download}>Скачать страницу JSON</button>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Время",
                    "ID пользователя",
                    "Метод",
                    "Путь",
                    "Статус",
                    "мс",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.events.map((e) => (
                  <tr key={e.id}>
                    <td>{date(e.created_at)}</td>
                    <td>{e.user_id ?? "—"}</td>
                    <td>{e.method}</td>
                    <td>{e.path}</td>
                    <td
                      style={{ color: e.status >= 400 ? "#ff9898" : "#85dfbc" }}
                    >
                      {e.status} {e.error}
                    </td>
                    <td>{e.elapsed_ms}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.events.length && <p>Запросов нет</p>}
          <div>
            <button disabled={!page} onClick={() => move(page - 1)}>
              Назад
            </button>
            Страница {page + 1}
            <button disabled={!data.more} onClick={() => move(page + 1)}>
              Далее
            </button>
          </div>
        </>
      )}
    </div>
  );
}
