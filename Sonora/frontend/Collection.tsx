import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, UserPlus } from "lucide-react";
type Collection = { albums: string[]; artists: string[] };
export function useCollection(userId?: number) {
  const [library, set] = useState<Collection>({ artists: [], albums: [] });
  const [error, warn] = useState("");
  useEffect(() => {
    set({ artists: [], albums: [] });
    if (!userId) return;
    const c = new AbortController();
    fetch("/api/me/library", { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!c.signal.aborted) set(data);
      })
      .catch(() => {
        if (!c.signal.aborted) warn("Не удалось загрузить медиатеку");
      });
    return () => c.abort();
  }, [userId]);
  return { library, set, error, warn };
}

export function CollectionAction({
  userId,
  artist,
  album,
  login,
}: {
  userId?: number;
  artist: string;
  album?: string;
  login?: () => void;
}) {
  const { library, set, error, warn } = useCollection(userId);
  const kind = album ? "albums" : "artists",
    value = album || artist;
  const saved = library[kind].includes(value);
  const [busy, working] = useState(false);
  const [count, total] = useState<number>();
  const pending = useRef(false);
  useEffect(() => {
    if (album) return;
    const c = new AbortController();
    fetch("/api/artists/followers", { signal: c.signal })
      .then((r) => r.json())
      .then((data) => {
        if (!c.signal.aborted) total(data[artist] || 0);
      })
      .catch(() => {});
    return () => c.abort();
  }, [artist, album]);
  async function change() {
    if (!userId) return login?.();
    if (pending.current) return;
    pending.current = true;
    working(true);
    warn("");
    try {
      const r = await fetch("/api/me/" + kind, {
        method: saved ? "DELETE" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value }),
      });
      if (!r.ok) throw Error();
      set((old) => ({
        ...old,
        [kind]: [
          ...(saved ? [] : [value]),
          ...old[kind].filter((x) => x !== value),
        ],
      }));
      if (!album)
        total((n) => (n == null ? n : Math.max(0, n + (saved ? -1 : 1))));
    } catch {
      warn("Изменения не сохранены. Попробуйте ещё раз.");
    } finally {
      pending.current = false;
      working(false);
    }
  }
  return (
    <>
      <button
        disabled={busy}
        className="save-release"
        aria-pressed={saved}
        onClick={change}
      >
        {saved ? <Check /> : album ? <Bookmark /> : <UserPlus />}
        {album
          ? saved
            ? "В медиатеке"
            : "Сохранить"
          : saved
            ? "Вы подписаны"
            : "Подписаться"}
        {!album && count !== undefined ? " · " + count : ""}
      </button>
      {error && <small role="alert">{error}</small>}
    </>
  );
}
