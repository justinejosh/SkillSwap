import { Bell, MessageSquare, X } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useVerifiedUser } from "./AuthGuard";
import { api } from "@/app/lib/api";

type Notice = { id: string; kind: string; at: string; title: string; description: string; href: string; swapId?: string };
const Notices = createContext({ events: [] as Notice[], unread: 0, sound: false, markRead: () => {}, toggleSound: () => {}, error: false, setOpenChat: (_swapId: string) => {} });
export const useStudentNotices = () => useContext(Notices);

function saved(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function save(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* Optional preference storage. */ } }

export function StudentNotifications({ children }: { children: ReactNode }) {
  const user = useVerifiedUser();
  return user?.role === "USER"
    ? <StudentFeed key={user.id} userId={user.id}>{children}</StudentFeed>
    : children;
}

function StudentFeed({ userId, children }: { userId: string; children: ReactNode }) {
  const key = "knoxite-notifications:" + userId;
  const location = useLocation();
  const [events, setEvents] = useState<Notice[]>([]);
  const [seenThrough, setSeenThrough] = useState(() => Number(saved(key + ":read")) || 0);
  const [sound, setSound] = useState(() => saved(key + ":sound") === "true");
  const [error, setError] = useState(false);
  const [toast, setToast] = useState<Notice | null>(null);
  const observed = useRef<Set<string> | null>(null);
  const openChat = useRef("");
  const audio = useRef<AudioContext | null>(null);
  const token = localStorage.getItem("knoxite_token");
  const activeToken = useRef(token);
  activeToken.current = token;

  useEffect(() => {
    const unlock = () => {
      if (saved(key + ":sound") !== "true" || audio.current) return;
      try {
        const context = new AudioContext();
        audio.current = context;
        void context.resume().catch(() => {});
      } catch { /* Audio is optional. */ }
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      void audio.current?.close().catch(() => {});
      audio.current = null;
    };
  }, [key]);

  function toggleSound() {
    const next = !sound;
    save(key + ":sound", String(next));
    setSound(next);
    if (next && !audio.current) {
      try {
        audio.current = new AudioContext();
        void audio.current.resume().catch(() => {});
      } catch { /* Visual notifications stay available. */ }
    }
  }

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === key + ":read") setSeenThrough(Number(event.newValue) || 0);
      if (event.key === key + ":sound") setSound(event.newValue === "true");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    const isCurrent = () => !controller.signal.aborted && !!token
      && activeToken.current === token && localStorage.getItem("knoxite_token") === token;
    async function poll() {
      if (!isCurrent() || running || document.visibilityState === "hidden") return;
      running = true;
      try {
        const feed = await api<{ events: Notice[] }>("/notifications", { signal: controller.signal });
        if (!isCurrent() || !Array.isArray(feed.events)) return;
        setEvents(feed.events);
        setError(false);
        const previous = observed.current;
        observed.current = new Set(feed.events.map(event => event.id));
        if (!previous || !document.hasFocus()) return;
        const recentToasts = () => (saved(key + ":recent-toasts") || "").split(",");
        const offered = feed.events.find(event => !previous.has(event.id)
          && Date.now() - Date.parse(event.at) < 60_000
          && !(event.kind === "message" && location.pathname === "/chat" && event.swapId === openChat.current)
          && !recentToasts().includes(event.id));
        if (!offered || location.pathname === "/notification") return;
        const deliver = () => {
          const recent = recentToasts();
          if (!isCurrent() || recent.includes(offered.id)) return;
          save(key + ":recent-toasts", [offered.id, ...recent].slice(0, 100).join(","));
          setToast(offered);
          const context = audio.current;
          if (saved(key + ":sound") !== "true" || !context || context.state !== "running"
            || !["message", "incoming", "accepted", "active", "review", "completed", "cancelled"].includes(offered.kind)) return;
          const oscillator = context.createOscillator();
          const volume = context.createGain();
          oscillator.frequency.value = 660;
          volume.gain.setValueAtTime(0.04, context.currentTime);
          volume.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.14);
          oscillator.connect(volume).connect(context.destination);
          oscillator.start();
          oscillator.stop(context.currentTime + 0.15);
        };
        if (navigator.locks) await navigator.locks.request(key + ":toast", deliver);
        else deliver();
      } catch {
        if (isCurrent()) setError(true);
      } finally { running = false; }
    }
    void poll();
    const timer = window.setInterval(poll, 10000);
    window.addEventListener("focus", poll);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", poll); };
  }, [key, token, location.pathname, location.search]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => { setToast(null); }, [location.key, token]);

  const unread = events.filter(event => Date.parse(event.at) > seenThrough).length;
  const markRead = () => {
    const latest = Math.max(seenThrough, ...events.map(event => Date.parse(event.at)));
    setSeenThrough(latest);
    save(key + ":read", String(latest));
  };
  const Icon = toast?.kind === "message" ? MessageSquare : Bell;
  return <Notices.Provider value={{ events, unread, sound, toggleSound, markRead, error, setOpenChat: id => { openChat.current = id; } }}>
    {children}
    {toast && <aside className="fixed z-40 right-3 top-[calc(5rem+env(safe-area-inset-top))] w-[min(22rem,calc(100%-1.5rem))] rounded-xl border border-blue-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-white" aria-label="New notification">
      <div className="flex items-start gap-2">
        <Icon className="mt-1 size-4 shrink-0 text-blue-600 dark:text-blue-300" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div role="status"><p className="text-sm font-semibold">{toast.title}</p><p className="text-xs">{toast.description}</p></div>
          <Link to={toast.href} onClick={() => setToast(null)} className="mt-1 inline-block rounded text-sm text-blue-700 underline dark:text-blue-300">Open notification</Link>
        </div>
        <button type="button" aria-label="Dismiss notification" className="grid size-9 shrink-0 place-items-center rounded focus-visible:outline-2" onClick={() => setToast(null)}><X className="size-4" /></button>
      </div>
    </aside>}
  </Notices.Provider>;
}
