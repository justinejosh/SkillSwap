import { NoticeTitle } from "@/app/components/PersonalName";
import { useOpenNotificationChat } from "./ChatWorkspaceContext";
import { useChatEntryState } from "@/app/lib/chatNavigation";
import { Bell, MessageSquare, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useVerifiedUser } from "./AuthGuard";
import { api } from "@/app/lib/api";

export type Notice = { id: string; kind: string; at: string; title: string; description: string; href: string; swapId?: string; read?: boolean; floatingChat?: boolean };
type NoticeAction = "read" | "unread" | "dismiss";
export type ChatSummary = { swapId: string; partner: { id: string; name: string; avatarUrl: string | null }; preview: string | null; at: string | null; unread: number };
const Notices = createContext({ events: [] as Notice[], unread: 0, conversations: [] as ChatSummary[], chatUnread: 0,
  sound: false, loading: true, loadingChats: true, chatError: false,
  manage: async (_action: NoticeAction, _ids: string[]) => {}, toggleSound: () => {}, error: false, refreshNotices: () => {}, registerOpenChat: (_swapId: string) => () => {}, setChatSummariesEnabled: (_enabled: boolean) => {}, toast: null as Notice | null, dismissToast: () => {} });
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
  const currentLocation = useRef(location);
  currentLocation.current = location;
  const [events, setEvents] = useState<Notice[]>([]);
  const [chat, setChat] = useState<{ conversations: ChatSummary[]; unread: number }>({ conversations: [], unread: 0 });
  const [seenThrough, setSeenThrough] = useState(() => Number(saved(key + ":read")) || 0);
  const [sound, setSound] = useState(() => saved(key + ":sound") === "true");
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingChats, setLoadingChats] = useState(true);
  const [chatError, setChatError] = useState(false);
  const [toast, setToast] = useState<Notice | null>(null);
  const observed = useRef<Set<string> | null>(null);
  const openChats = useRef(new Map<string, number>());
  const registerOpenChat = useCallback((id: string) => {
    if (!id) return () => {};
    openChats.current.set(id, (openChats.current.get(id) ?? 0) + 1);
    return () => {
      const remaining = (openChats.current.get(id) ?? 1) - 1;
      if (remaining) openChats.current.set(id, remaining);
      else openChats.current.delete(id);
    };
  }, []);
  const pollNow = useRef<() => void>(() => {});
  const refreshNotices = useCallback(() => pollNow.current(), []);
  const chatSummariesEnabled = useRef(false);
  const setChatSummariesEnabled = useCallback((enabled: boolean) => {
    if (chatSummariesEnabled.current === enabled) return;
    chatSummariesEnabled.current = enabled;
    if (enabled) refreshNotices();
  }, [refreshNotices]);
  const audio = useRef<AudioContext | null>(null);
  const audioAttempt = useRef(false);
  const feedRevision = useRef(0);
  const token = localStorage.getItem("knoxite_token");
  const activeToken = useRef(token);
  activeToken.current = token;

  const unlock = useCallback(() => {
    if (saved(key + ":sound") !== "true" || audioAttempt.current || audio.current?.state === "running") return;
    try {
      const context = audio.current ?? new AudioContext();
      audio.current = context;
      audioAttempt.current = true;
      void context.resume().catch(() => {}).finally(() => { audioAttempt.current = false; });
    } catch { audioAttempt.current = false; }
  }, [key]);

  useEffect(() => {
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      void audio.current?.close().catch(() => {});
      audio.current = null;
    };
  }, [unlock]);

  function toggleSound() {
    const next = !sound;
    save(key + ":sound", String(next));
    setSound(next);
    if (next) unlock();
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
    let queued = false;
    const isCurrent = () => !controller.signal.aborted && !!token
      && activeToken.current === token && localStorage.getItem("knoxite_token") === token;
    async function poll() {
      if (!isCurrent() || running || document.visibilityState === "hidden") return;
      running = true;
      const revision = feedRevision.current;
      try {
        const summary = (currentLocation.current.pathname === "/dashboard" || chatSummariesEnabled.current) ? api<{ conversations: ChatSummary[]; unread: number }>("/chat/summaries", { signal: controller.signal })
          .then(result => {
            if (!isCurrent() || revision !== feedRevision.current) return;
            if (!Array.isArray(result.conversations)) { setChatError(true); return; }
            setChat(result); setChatError(false);
          })
          .catch(() => { if (isCurrent()) setChatError(true); })
          .finally(() => { if (isCurrent()) setLoadingChats(false); }) : null;
        const feed = await api<{ events: Notice[] }>("/notifications", { signal: controller.signal });
        await summary;
        if (!isCurrent() || !Array.isArray(feed.events)) return;
        if (revision !== feedRevision.current) return;
        setEvents(feed.events);
        setError(false);
        const previous = observed.current;
        observed.current = new Set(feed.events.map(event => event.id));
        if (!previous || !document.hasFocus()) return;
        const recentToasts = () => (saved(key + ":recent-toasts") || "").split(",");
        const offered = feed.events.find(event => !event.read && !previous.has(event.id)
          && Date.now() - Date.parse(event.at) < 60_000
          && !(event.kind === "message" && event.swapId && openChats.current.has(event.swapId))
          && !recentToasts().includes(event.id));
        if (!offered || currentLocation.current.pathname === "/notification") return;
        const deliver = () => {
          const recent = recentToasts();
          if (!isCurrent() || recent.includes(offered.id)) return;
          save(key + ":recent-toasts", [offered.id, ...recent].slice(0, 100).join(","));
          setToast(offered);
          const context = audio.current;
          if (saved(key + ":sound") !== "true" || !context || context.state !== "running"
            || !["message", "incoming", "accepted", "active", "review", "completed", "cancelled", "moderation"].includes(offered.kind)) return;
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
      } finally {
        if (isCurrent()) setLoading(false);
        running = false;
        if (queued) { queued = false; void poll(); }
      }
    }
    pollNow.current = () => { if (running) queued = true; else void poll(); };
    void poll();
    const timer = window.setInterval(poll, 10000);
    window.addEventListener("focus", poll);
    return () => { controller.abort(); pollNow.current = () => {}; window.clearInterval(timer); window.removeEventListener("focus", poll); };
  }, [key, token]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => { setToast(null); }, [location.key, token]);

  const activity = events.map(event => ({ ...event, read: event.read ?? Date.parse(event.at) <= seenThrough }));
  const unread = activity.filter(event => !event.read).length;
  async function manage(action: NoticeAction, ids: string[]) {
    if (!ids.length) return;
    await api("/notifications/state", { method: "PATCH", body: JSON.stringify({ ids, action }) });
    if (activeToken.current !== token || localStorage.getItem("knoxite_token") !== token) return;
    feedRevision.current++;
    const selected = new Set(ids);
    setEvents(current => action === "dismiss" ? current.filter(event => !selected.has(event.id)) :
      current.map(event => selected.has(event.id) ? { ...event, read: action === "read" } : event));
    setToast(current => current && selected.has(current.id) ? null : current);
    refreshNotices();
  }
  return <Notices.Provider value={{ events: activity, unread, conversations: chat.conversations, chatUnread: chat.unread,
    sound, toggleSound, manage, error, loading, loadingChats, chatError, refreshNotices, registerOpenChat, setChatSummariesEnabled,
    toast, dismissToast: () => setToast(null) }}>
    {children}
  </Notices.Provider>;
}

export function StudentNotificationToast() {
  const { toast, dismissToast, manage } = useStudentNotices();
  const chatEntryState = useChatEntryState();
  const openNotificationChat = useOpenNotificationChat();
  if (!toast) return null;
  const Icon = toast.kind === "message" ? MessageSquare : Bell;
  return <aside className="fixed z-40 right-3 top-[calc(5rem+env(safe-area-inset-top))] w-[min(22rem,calc(100%-1.5rem))] rounded-xl border border-blue-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-white" aria-label="New notification">
    <div className="flex items-start gap-2">
      <Icon className="mt-1 size-4 shrink-0 text-blue-600 dark:text-blue-300" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div role="status"><p className="text-sm font-semibold"><NoticeTitle kind={toast.kind} title={toast.title} /></p><p className="text-xs">{toast.description}</p></div>
        <Link to={toast.href} state={toast.kind === "message" || toast.floatingChat ? chatEntryState : undefined} onClick={event => {
          openNotificationChat(toast, event);
          if (toast.kind !== "message") void manage("read", [toast.id]).catch(() => {});
          dismissToast();
        }} className="mt-1 inline-block rounded text-sm text-blue-700 underline dark:text-blue-300">Open notification</Link>
      </div>
      <button type="button" aria-label="Dismiss notification" className="grid size-9 shrink-0 place-items-center rounded focus-visible:outline-2" onClick={dismissToast}><X className="size-4" /></button>
    </div>
  </aside>;
}
