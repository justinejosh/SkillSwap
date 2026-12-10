import { PersonalName } from "@/app/components/PersonalName";
import { chatHistoryIndex } from "@/app/lib/chatNavigation";
import { useChatWorkspace } from "@/app/components/ChatWorkspaceContext";
import { useVerifiedUser } from "@/app/components/AuthGuard";
import { ChatBubble } from "@/app/components/ChatBubble";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { ChatMessageText } from "@/app/components/ChatMessageText";
import { exchangeStatusLabel } from "@/app/components/ExchangeSummary";
import { ExchangeGuide } from "@/app/components/ExchangeGuide";
import { useStudentNotices } from "@/app/components/StudentNotifications";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { authenticatedFetch } from "@/app/lib/api";
import { Fragment, useState, useEffect, useLayoutEffect, useMemo, useRef, type MouseEvent } from "react";
import { chatDay, chatDayLabel, chatTime, chatTimestamp, timeUntilNextChatDay } from "@/app/lib/chatDates";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { Button } from "@/app/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import { PersonAvatar } from "@/app/components/ui/avatar";
import { ScrollArea } from "@/app/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/app/components/ui/popover";
import {
  AlertTriangle,
  ArrowLeft,
  Send,
  FileCheck,
  MessageSquare,
  LoaderCircle,
  LockKeyhole,
} from "lucide-react";
import { API_BASE_URL } from "@/config";

const primaryButtonClass =
  "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

const secondaryButtonClass =
  "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

const MESSAGE_LIMIT = 4000;

type Conversation = {
  id: string;
  swapId: string;
  status: string;
  closed: boolean;
  user: string;
  avatarUrl?: string | null;
  swapInfo: string;
  fullSwapInfo: string;
};

type Message = {
  id: string; senderId: string; content: string; createdAt: string;
  deliveredAt?: string | null; seenAt?: string | null;
};

const FILLER_WORDS = new Set([
  "microsoft",
  "fundamental",
  "fundamentals",
  "programming",
  "introduction",
  "intro",
  "basic",
  "basics",
  "advanced",
  "course",
  "for",
  "of",
  "the",
  "and",
]);

const shortSkillLabel = (name?: string) => {
  if (!name?.trim()) return "Skill";
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => !FILLER_WORDS.has(w.toLowerCase()));

  const base = words.length > 0 ? words : name.trim().split(/\s+/);
  const label = base.slice(0, 2).join(" ");
  return label.length > 14 ? `${label.slice(0, 13)}…` : label;
};

function MessageTimestamp({ timestamp, own }: { timestamp: string; own: boolean }) {
  const date = new Date(timestamp);
  const fullTimestamp = chatTimestamp(date);
  return <Popover>
    <PopoverTrigger type="button" aria-label={fullTimestamp} title={fullTimestamp}
      className="min-h-6 rounded-sm px-0.5 text-[11px] font-medium leading-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
      <time dateTime={timestamp}>{chatTime.format(date)}</time>
    </PopoverTrigger>
    <PopoverContent aria-label="Message timestamp" side="top" align={own ? "end" : "start"}
      onOpenAutoFocus={event => event.preventDefault()}
      className="w-fit max-w-[calc(100vw-2rem)] border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      {fullTimestamp}
    </PopoverContent>
  </Popover>;
}

export default function ChatPage({ floating }: { floating?: { swapId: string; partnerId: string; heading: (partner?: { name: string; avatarUrl?: string | null }) => React.ReactNode } } = {}) {
  const workspace = useChatWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [tab, setTab] = useState<"active" | "past">("active");
  const [search, setSearch] = useState("");
  const [calendarNow, setCalendarNow] = useState(() => new Date());
  const [autoSelect, setAutoSelect] = useState(() => window.innerWidth >= 768);
  const [threadProblem, setThreadProblem] = useState<{ id: string; unavailable: boolean }>();
  const urlPartnerId = floating?.partnerId ?? searchParams.get("partnerId");
  const urlSwapId = floating?.swapId ?? searchParams.get("swapId");
  const direct = urlPartnerId !== null || urlSwapId !== null;
  const target = direct && urlSwapId
    ? conversations.find(item => item.swapId === urlSwapId && (!urlPartnerId || item.id === urlPartnerId) && (!floating || !item.closed))
    : undefined;
  const activeTab = target ? (target.closed ? "past" : "active") : tab;
  const visibleConversations = conversations.filter(item =>
    item.closed === (activeTab === "past") &&
    `${item.user} ${item.fullSwapInfo}`.toLowerCase().includes(search.trim().toLowerCase()));
  const selectedPartner = direct ? target : autoSelect ? conversations.find(item => !item.closed) : undefined;
  const unavailable = !!selectedPartner && threadProblem?.id === selectedPartner.swapId && threadProblem?.unavailable;
  const [threads, setThreads] = useState<Record<string, Message[]>>({});
  const fallbackDrafts = useState<Record<string, string>>({});
  const [drafts, setDrafts] = workspace ? [workspace.drafts, workspace.setDrafts] : fallbackDrafts;
  const [sendErrors, setSendErrors] = useState<Record<string, string>>({});
  const fallbackSending = useState<string[]>([]);
  const [sending, setSending] = workspace ? [workspace.sending, workspace.setSending] : fallbackSending;
  const [quickNotices, setQuickNotices] = useState<Record<string, string>>({});
  const [online, setOnline] = useState(() => navigator.onLine);
  const [newMessages, setNewMessages] = useState(false);
  const fallbackInFlight = useRef(new Set<string>());
  const inFlight = workspace?.inFlight ?? fallbackInFlight.current;
  const fallbackAttempts = useRef(new Map<string, string>());
  const attempts = workspace?.attempts ?? fallbackAttempts.current;
  const lastQuickDelivery = useRef<{ key: string; time: number } | null>(null);
  const threadId: string = selectedPartner?.swapId || "";
  const sessionToken = localStorage.getItem("knoxite_token");
  const activeThread = useRef(threadId);
  activeThread.current = threadId;
  const messages = unavailable ? undefined : threads[threadId];
  const messageInput = drafts[threadId] || "";
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const positions = useRef(new Map<string, { top: number; nearBottom: boolean; lastId?: string; firstId?: string; height: number }>());
  const forceLatest = useRef(new Set<string>());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [messageAttempt, setMessageAttempt] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [atLatest, setAtLatest] = useState(false);
  const receiptsPending = useRef(new Map<string, Promise<void>>());
  const receipts = useRef(new Map<string, { delivered?: string; seen?: string }>());

  const currentUserId = useVerifiedUser()?.id ?? null;
  const confirmed = selectedPartner?.status === "CONFIRMED";
  const suggestions = useMemo(() => quickSuggestions(messages ?? [], currentUserId, confirmed), [messages, currentUserId, confirmed]);
  const { registerOpenChat, refreshNotices } = useStudentNotices();
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  useEffect(() => registerOpenChat(threadId), [threadId, registerOpenChat]);

  useEffect(() => {
    let timeout: number;
    function refreshCalendar() {
      window.clearTimeout(timeout);
      const now = new Date();
      setCalendarNow(now);
      timeout = window.setTimeout(refreshCalendar, timeUntilNextChatDay(now));
    }
    function onVisibilityChange() {
      if (document.visibilityState === "visible") refreshCalendar();
    }
    refreshCalendar();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const historyIndex = chatHistoryIndex();
  const origin = location.state?.chatOrigin;
  const originIndex = origin?.index;
  const listIndex = location.state?.conversationListIndex;
  const hasConversationList = direct && historyIndex !== undefined && listIndex === historyIndex - 1;
  // Only step back over the recorded Chat entry and its optional mobile thread entry.
  const hasOrigin = historyIndex !== undefined && Number.isSafeInteger(originIndex) && originIndex >= 0 &&
    typeof origin?.href === "string" && /^\/(?!\/|chat(?:[/?#]|$))/.test(origin.href) &&
    (historyIndex === originIndex + 1 || (hasConversationList && listIndex === originIndex + 1));
  const fromAgreement = hasOrigin && location.state?.agreementChatSwap != null;
  function leaveChat() {
    if (hasOrigin && historyIndex !== undefined) navigate(originIndex - historyIndex);
    else navigate("/dashboard", { replace: true });
  }

  function handleBackClick() {
    if (!fromAgreement && window.innerWidth < 768 && (selectedPartner || direct)) {
      if (hasConversationList) {
        setAutoSelect(false);
        navigate(-1);
      } else {
        showList(activeTab, { preserveSearch: true });
      }
    } else leaveChat();
  }

  function showList(next: "active" | "past", { preserveSearch = false } = {}) {
    setTab(next);
    setAutoSelect(false);
    if (!preserveSearch) setSearch("");
    if (direct) {
      const params = new URLSearchParams(searchParams);
      params.delete("partnerId");
      params.delete("swapId");
      setSearchParams(params, { replace: true, state: { ...location.state, conversationListIndex: undefined } });
    }
  }

  function selectConversation(conversation: Conversation) {
    const params = new URLSearchParams(searchParams);
    params.set("partnerId", conversation.id);
    params.set("swapId", conversation.swapId);
    const fromMobileList = window.innerWidth < 768 && !direct && historyIndex !== undefined;
    setSearchParams(params, {
      replace: !fromMobileList,
      flushSync: true,
      state: { ...location.state, conversationListIndex: fromMobileList ? historyIndex : listIndex },
    });
  }

  useEffect(() => {
    const controller = new AbortController();
    let reading = false;
    setLoading(true);
    setLoadError("");
    async function fetchConversations(background = false) {
      if (reading || controller.signal.aborted || (background && document.visibilityState === "hidden")) return;
      reading = true;
      try {
        const res = await authenticatedFetch(`${API_BASE_URL}/swaps`, { signal: controller.signal });
        if (!res.ok) {
          const problem = await res.json().catch(() => null);
          throw new Error(problem?.error || "Unable to load conversations. Please try again.");
        }
        const data = await res.json();
        if (controller.signal.aborted) return;
        setConversations(data.flatMap((swap: any) => {
          if (!["PENDING_AGREEMENT", "CONFIRMED", "COMPLETED", "CANCELLED"].includes(swap.status) ||
              swap.integrityVerified === false || (floating && swap.integrityVerified !== true)) return [];
          const partner = swap.requesterId === currentUserId ? swap.receiver :
            swap.receiverId === currentUserId ? swap.requester : undefined;
          if (!partner?.id) return [];
          const offered = swap.offeredSkill?.name || "";
          const wanted = swap.wantedSkill?.name || "";
          return [{
            id: partner.id, swapId: swap.id, status: swap.status,
            closed: ["COMPLETED", "CANCELLED"].includes(swap.status),
            user: partner.name, avatarUrl: partner.avatarUrl,
            swapInfo: `${shortSkillLabel(offered)} ↔ ${shortSkillLabel(wanted)}`,
            fullSwapInfo: offered && wanted ? `${offered} ↔ ${wanted}` : "",
          }];
        }));
        setLoadError("");
      } catch (err) {
        if (!controller.signal.aborted && !background)
          setLoadError(err instanceof Error ? err.message : "Unable to load conversations.");
      } finally {
        reading = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void fetchConversations();
    const timer = window.setInterval(() => void fetchConversations(true), 10000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [currentUserId, loadAttempt, !!floating]);

  useEffect(() => {
    if (!selectedPartner) return;
    const controller = new AbortController();
    let reading = false;
    const fetchMessages = async () => {
      if (reading || inFlight.has(threadId) || (floating && document.visibilityState === "hidden")) return;
      reading = true;
      try {
        const res = await authenticatedFetch(
          `${API_BASE_URL}/chat/conversation/${encodeURIComponent(selectedPartner.id)}?swapId=${encodeURIComponent(threadId)}`,
          { signal: controller.signal },
        );
        if (!res.ok) {
          if (!controller.signal.aborted) setThreadProblem({ id: threadId, unavailable: [403, 404, 422].includes(res.status) });
          return;
        }
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error("Invalid conversation response.");
        if (!controller.signal.aborted) {
          setThreadProblem(problem => problem?.id === threadId ? undefined : problem);
          // Merge by server ID so a read started just before sending cannot remove the delivered message.
          setThreads(prev => {
            const byId = new Map((prev[threadId] || []).map(message => [message.id, message]));
            for (const message of data as Message[]) {
              const prior = byId.get(message.id);
              byId.set(message.id, {
                ...message,
                deliveredAt: prior?.deliveredAt || message.deliveredAt,
                seenAt: prior?.seenAt || message.seenAt,
              });
            }
            return { ...prev, [threadId]: [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)) };
          });
        }
      } catch (err) {
        if (!controller.signal.aborted) setThreadProblem({ id: threadId, unavailable: false });
      } finally {
        reading = false;
      }
    };
    void fetchMessages();
    const interval = window.setInterval(fetchMessages, 3000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [selectedPartner?.id, threadId, messageAttempt]);

  const partnerId: string | undefined = selectedPartner?.id;
  const latestIncoming = messages?.findLast(message => message.senderId === partnerId && message.deliveredAt !== undefined);
  const messageId = latestIncoming?.id;
  const deliveredAt = latestIncoming?.deliveredAt;
  const seenAt = latestIncoming?.seenAt;
  const anchorTime = latestIncoming?.createdAt;
  useEffect(() => {
    if (!threadId || !partnerId || !messageId) return;
    const endpoint = `${API_BASE_URL}/chat/conversation/${encodeURIComponent(partnerId)}/receipt`;
    const token = localStorage.getItem("knoxite_token");
    let watching = true;
    let waiting = false;

    function acknowledge() {
      if (!watching || localStorage.getItem("knoxite_token") !== token) return;
      const viewport = scrollRef.current;
      const bounds = floating && viewport?.getBoundingClientRect();
      const visible = !bounds || viewport?.contains(document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2));
      const seen = visible && !!viewport?.clientHeight && viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 64 &&
        document.visibilityState === "visible" && document.hasFocus();
      const known = receipts.current.get(threadId);
      const coincident = messages?.filter(message => message.id !== messageId &&
        message.senderId === partnerId && message.createdAt === anchorTime).slice(-100) ?? [];
      const coincidentIds = coincident.map(message => message.id);
      const seenKey = JSON.stringify([messageId, ...coincidentIds]);
      if (seen ? known?.seen === seenKey || (!!seenAt && coincident.every(message => !!message.seenAt))
        : known?.delivered === messageId || !!deliveredAt) return;
      const pending = receiptsPending.current.get(threadId);
      if (pending) {
        if (!waiting) {
          waiting = true;
          void pending.then(() => { waiting = false; acknowledge(); });
        }
        return;
      }

      const write = authenticatedFetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          swapId: threadId, throughMessageId: messageId, seen,
          ...(seen && { coincidentMessageIds: coincidentIds }),
        }),
      }).then(response => {
        if (!response.ok || localStorage.getItem("knoxite_token") !== token) return;
        receipts.current.set(threadId, { delivered: messageId, seen: seen ? seenKey : known?.seen });
        if (seen) refreshNotices();
      }).catch(() => { /* Try again at the next message refresh or focus change. */ })
        .finally(() => { receiptsPending.current.delete(threadId); });
      receiptsPending.current.set(threadId, write);
    }

    acknowledge();
    window.addEventListener("focus", acknowledge);
    document.addEventListener("visibilitychange", acknowledge);
    return () => {
      watching = false;
      window.removeEventListener("focus", acknowledge);
      document.removeEventListener("visibilitychange", acknowledge);
    };
  }, [atLatest, messageId, deliveredAt, seenAt, anchorTime, messages, partnerId, threadId, refreshNotices]);

  function rememberScroll() {
    const viewport = scrollRef.current;
    if (!viewport || !messages) return;
    const nearBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 64;
    setAtLatest(nearBottom);
    positions.current.set(threadId, {
      top: viewport.scrollTop, nearBottom, height: viewport.scrollHeight,
      firstId: messages[0]?.id, lastId: messages.at(-1)?.id,
    });
    if (nearBottom) setNewMessages(false);
  }

  function jumpToLatest() {
    const viewport = scrollRef.current;
    if (!viewport) return;
    viewport.scrollTop = viewport.scrollHeight;
    rememberScroll();
    setNewMessages(false);
  }

  useLayoutEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport || !messages) { setNewMessages(false); return; }
    const previous = positions.current.get(threadId);
    if (forceLatest.current.delete(threadId) || !previous || previous.nearBottom) {
      jumpToLatest();
    } else {
      const prepended = previous.firstId && messages[0]?.id !== previous.firstId
        && messages.at(-1)?.id === previous.lastId;
      viewport.scrollTop = previous.top + (prepended ? viewport.scrollHeight - previous.height : 0);
      setNewMessages(previous.lastId !== messages.at(-1)?.id);
      positions.current.set(threadId, { ...previous, top: viewport.scrollTop, height: viewport.scrollHeight, firstId: messages[0]?.id });
    }
  }, [threadId, messages]);

  useLayoutEffect(() => {
    const input = composerRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight + 2}px`;
    if (positions.current.get(threadId)?.nearBottom && scrollRef.current)
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messageInput, threadId]);

  const sendError = sendErrors[threadId];
  const invalidMessage = !!sendError && sendError.startsWith("Please revise your message");

  const sendMessage = async (content: string, quick = false) => {
    if (!currentUserId || !content.trim() || content.length > MESSAGE_LIMIT || !selectedPartner || selectedPartner.closed ||
        unavailable || !navigator.onLine || !sessionToken || sessionToken !== localStorage.getItem("knoxite_token") ||
        threadId !== activeThread.current || inFlight.has(threadId)) return;

    const partnerId = selectedPartner.id;
    const senderId = currentUserId;
    const sameAccount = () => localStorage.getItem("knoxite_token") === sessionToken;
    const attemptKey = JSON.stringify([threadId, quick, content]);
    const lastQuick = lastQuickDelivery.current;
    if (quick && lastQuick?.key === attemptKey) {
      const elapsed = Date.now() - lastQuick.time;
      if (elapsed >= 0 && elapsed < 500) return;
    }
    inFlight.add(threadId);
    const submissionId = attempts.get(attemptKey) ?? crypto.randomUUID();
    attempts.set(attemptKey, submissionId);
    setSending(prev => [...prev, threadId]);
    setSendErrors(prev => ({ ...prev, [threadId]: "" }));
    if (quick) setQuickNotices(prev => ({ ...prev, [threadId]: "Sending quick message…" }));
    const acknowledge = (result: Message) => {
      attempts.delete(attemptKey);
      forceLatest.current.add(threadId);
      setThreads(prev => ({ ...prev, [threadId]: [...(prev[threadId] || []).filter(message => message.id !== result.id), result] }));
      if (quick) {
        lastQuickDelivery.current = { key: attemptKey, time: Date.now() };
        setQuickNotices(prev => ({ ...prev, [threadId]: "Quick message sent." }));
      } else setDrafts(prev => prev[threadId] === content ? { ...prev, [threadId]: "" } : prev);
    };
    const reconcile = async () => {
      if (!sameAccount()) return false;
      try {
        const read = await authenticatedFetch(`${API_BASE_URL}/chat/conversation/${encodeURIComponent(partnerId)}?swapId=${encodeURIComponent(threadId)}`, { signal: AbortSignal.timeout(10000) });
        const rows: Message[] = read.ok ? await read.json() : [];
        const delivered = Array.isArray(rows) && rows.find(message => message.id === submissionId && message.senderId === senderId && message.content === content);
        if (delivered && sameAccount()) { acknowledge(delivered); return true; }
      } catch { /* The next explicit retry uses the same submission ID. */ }
      return false;
    };
    try {
      const res = await authenticatedFetch(`${API_BASE_URL}/chat/send`, {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json", "bypass-tunnel-reminder": "true" },
        body: JSON.stringify({ receiverId: partnerId, content, swapId: threadId, submissionId }),
      });
      if (!sameAccount()) return;
      if (res.status >= 500) throw new Error("The server did not confirm delivery.");
      const result = await res.json();
      if (!res.ok) {
        attempts.delete(attemptKey);
        if (quick) setQuickNotices(prev => ({ ...prev, [threadId]: "" }));
        setSendErrors(prev => ({ ...prev, [threadId]: result.error || "Unable to send your message. Try again." }));
        return;
      }
      if (!result.id) throw new Error("The server returned an incomplete acknowledgement.");
      if (sameAccount()) acknowledge(result);
    } catch {
      if (await reconcile() || !sameAccount()) return;
      if (quick) setQuickNotices(prev => ({ ...prev, [threadId]: "" }));
      setSendErrors(prev => ({ ...prev, [threadId]: "Delivery unconfirmed. Retry the same message to check or send it safely." }));
    } finally {
      inFlight.delete(threadId);
      setSending(prev => prev.filter(id => id !== threadId));
    }
  };
  function handleSendMessage(event: React.SyntheticEvent) {
    event.preventDefault();
    void sendMessage(messageInput);
  }

  const header = (
    <div className="knoxite-chat-header flex-none pt-4 px-4 sm:px-6 z-30">
      <header className="knoxite-student-header max-w-7xl mx-auto">
        <div className="flex items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleBackClick}
            className="knoxite-student-back text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 transition-colors shrink-0"
            aria-label="Return"
            title="Return"
          >
            <ArrowLeft className="size-5" />
          </Button>

          <div className="h-5 w-[1px] bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

          <Link to="/dashboard" aria-label="Knoxite dashboard" className="flex min-h-11 items-center gap-2.5 rounded-md">
            <KnoxiteLogo className="size-9" />
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Chat
              </span>
            </div>
          </Link>
        </div>
      </header>
    </div>
  );

  const conversation = (
    <Card
      className={`knoxite-chat-conversation ${
        !floating && !selectedPartner ? "hidden md:flex" : "flex"
      } col-span-12 md:col-span-8 bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 flex-col gap-0 overflow-hidden min-w-0 min-h-0 h-full rounded-3xl shadow-xs`}
    >
      {selectedPartner ? (
        unavailable ? <div role="status" className="space-y-3 p-5 text-sm">
          <p className="font-semibold">Conversation unavailable</p>
          <p>This exchange conversation could not be opened.</p>
          {!floating && <Button variant="outline" onClick={() => showList(activeTab)}>Back to conversations</Button>}
        </div> : <>
          {!floating && <CardHeader className="knoxite-chat-partner block min-w-0 border-b border-slate-100 dark:border-slate-800 flex-none px-3 py-2.5 [.border-b]:pb-2.5 sm:px-5 bg-white dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="knoxite-chat-partner-identity flex flex-1 basis-44 items-center gap-2 min-w-0">
                <PersonAvatar className="knoxite-chat-partner-avatar size-10 shrink-0 ring-1 ring-slate-200 dark:ring-slate-700" name={selectedPartner.user} src={selectedPartner.avatarUrl} />
                <div className="min-w-0">
                  <CardTitle className="text-sm md:text-base text-slate-900 dark:text-white font-bold leading-tight [overflow-wrap:anywhere]">
                    <PersonalName>{selectedPartner.user}</PersonalName>
                  </CardTitle>
                  <p className="text-[10px] md:text-xs text-blue-600 dark:text-blue-400 font-semibold [overflow-wrap:anywhere]">
                    {selectedPartner.fullSwapInfo || selectedPartner.swapInfo}
                  </p>
                </div>
              </div>

              {selectedPartner.closed ? <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold dark:bg-slate-800">
                {exchangeStatusLabel(selectedPartner.status)}
              </span> : <Button
                variant="outline"
                size="sm"
                aria-label="View Agreement"
                title="View Agreement"
                onClick={() => {
                  if (fromAgreement && location.state.agreementChatSwap === selectedPartner.swapId) leaveChat();
                  else navigate(
                    `/swap-agreement/${selectedPartner.swapId}?from=chat&partnerId=${encodeURIComponent(selectedPartner.id)}`,
                    { state: { savedAgreement: selectedPartner.status === "CONFIRMED", chatAgreementIndex: historyIndex } },
                  );
                }}
                className={`knoxite-chat-agreement-link text-[10px] md:text-xs gap-1.5 rounded-xl min-h-9 px-2 min-[390px]:px-3.5 shrink-0 font-bold ${secondaryButtonClass}`}
              >
                <FileCheck className="size-3.5" aria-hidden="true" />
                <span className="knoxite-chat-agreement-label sr-only min-[390px]:not-sr-only">View Agreement</span>
              </Button>}
            </div>
          </CardHeader>}

          {!floating && selectedPartner.status === "CONFIRMED" && <div className="knoxite-chat-guide min-h-0 max-h-[17%] shrink overflow-y-auto px-3 pt-2 [&>aside]:p-2 [&>aside]:text-xs [&>aside]:leading-4">
            <ExchangeGuide userId={currentUserId} candidates={[{ id: "chat:" + threadId, text: "Plan sessions here. After each session, confirm in Swap Tracking. Your partner confirms independently.", href: "/swap-details/" + encodeURIComponent(threadId), action: "View Swap Tracking" }]} />
          </div>}
          <CardContent className="knoxite-chat-history flex-1 overflow-hidden p-0 flex flex-col min-h-0 bg-slate-50/40 dark:bg-slate-950/40">
            <div key={threadId} ref={scrollRef} role="region" aria-label="Conversation messages" tabIndex={0} onScroll={rememberScroll} className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain [overflow-anchor:none]">
              <div className="p-4 sm:p-5 space-y-2.5">
                {selectedPartner.closed && <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-950/50 dark:text-blue-100">This exchange has ended. Previous messages are available to read.</p>}
                {threadProblem?.id === threadId && !threadProblem.unavailable
                  ? <div className="space-y-2">
                    <p role="status" className="text-sm">Unable to update messages.</p>
                    <Button type="button" variant="outline" onClick={() => setMessageAttempt(attempt => attempt + 1)}>Retry messages</Button>
                  </div>
                  : !messages ? <p role="status" className="text-sm">Loading messages...</p>
                    : !messages.length && <p className="text-sm">No messages in this exchange.</p>}
                {(messages || []).map((m, index) => {
                  const isOwn = m.senderId === currentUserId;
                  const day = chatDay(m.createdAt);
                  const firstOfDay = index === 0 || chatDay(messages![index - 1].createdAt) !== day;
                  const receipt = m.seenAt ? "Seen" : m.deliveredAt ? "Delivered" : "Sent";
                  return (
                    <Fragment key={m.id}>
                    {firstOfDay && <p className="py-1 text-center text-xs text-slate-600 dark:text-slate-300">{chatDayLabel(m.createdAt, calendarNow)}</p>}
                    <ChatBubble own={isOwn} meta={<>
                      <MessageTimestamp timestamp={m.createdAt} own={isOwn} />
                      {isOwn && <> · {receipt}</>}
                    </>}>
                      <ChatMessageText content={m.content} />
                    </ChatBubble>
                    </Fragment>
                  );
                })}
              </div>
            </div>
            {newMessages && <Button type="button" variant="ghost" className="knoxite-chat-jump self-center shrink-0" onClick={jumpToLatest}>Jump to latest messages</Button>}
          </CardContent>

          <div className="knoxite-chat-composer border-t border-slate-200/80 dark:border-slate-800 p-3 md:p-4 bg-white dark:bg-slate-900 flex-none">
            {selectedPartner.closed ? <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-medium"><LockKeyhole className="size-4" aria-hidden="true" />Conversation closed</p>
              <Button variant="outline" className={secondaryButtonClass}
                onClick={() => navigate(`/swap-details/${encodeURIComponent(threadId)}`)}>View Exchange</Button>
            </div> : <form onSubmit={handleSendMessage} className="space-y-1">
              <QuickMessageChips key={threadId}
                suggestions={suggestions}
                disabled={!online || !messages || sending.includes(threadId)}
                onSend={content => void sendMessage(content, true)} />
              {quickNotices[threadId] && <p role="status" className="text-xs">{quickNotices[threadId]}</p>}
              {!online && <p role="status" className="text-xs">You’re offline. Reconnect to send messages.</p>}
              {sendError && <div id="chat-send-error" role="alert"
                className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-100">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">{sendError.startsWith("Delivery unconfirmed") ? "Delivery unconfirmed" : "Message not sent"}</p>
                  <p>{sendError}</p>
                </div>
              </div>}
              <div className="knoxite-chat-input-row flex gap-2">
                <div className="flex-1 min-w-0">
                  <textarea
                    ref={composerRef}
                    rows={1}
                    enterKeyHint="enter"
                    aria-label="Message"
                    aria-invalid={invalidMessage || undefined}
                    aria-describedby={[sendError && "chat-send-error", messageInput.length >= MESSAGE_LIMIT - 200 && "chat-length"].filter(Boolean).join(" ") || undefined}
                    value={messageInput}
                    onChange={e => setDrafts(prev => ({ ...prev, [threadId]: e.target.value }))}
                    onKeyDown={event => {
                      if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing
                        && event.keyCode !== 229 && !window.matchMedia("(pointer: coarse)").matches)
                        void handleSendMessage(event);
                    }}
                    placeholder="Type a message..."
                    className="block w-full min-h-11 max-h-28 resize-none overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-base sm:text-sm leading-6 text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white aria-invalid:border-rose-500 aria-invalid:focus-visible:outline-rose-600 dark:aria-invalid:border-rose-500"
                  />
                  {messageInput.length >= MESSAGE_LIMIT - 200 && <p id="chat-length" className="text-xs text-slate-600 dark:text-slate-300">{messageInput.length} / {MESSAGE_LIMIT} characters</p>}
                </div>
                <Button
                  type="submit"
                  aria-label="Send message"
                  onMouseDown={keepChatComposerFocus}
                  title={sending.includes(threadId) ? "Sending…" : "Send message"}
                  disabled={!online || sending.includes(threadId) || !messageInput.trim() || messageInput.length > MESSAGE_LIMIT}
                  size="icon"
                  className={`${primaryButtonClass} shrink-0 rounded-xl h-11 w-11 shadow-sm shadow-blue-600/20`}
                >
                  {sending.includes(threadId) ? <LoaderCircle className="size-4 motion-safe:animate-spin" /> : <Send className="size-4" />}
                </Button>
              </div>
            </form>}
          </div>
        </>
      ) : (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center text-slate-400 dark:text-slate-500 p-4 text-center text-xs">
          Select an exchange to view its conversation.
        </div>
      )}
    </Card>
  );

  if (floating) return <div className="knoxite-chat-viewport knoxite-floating-content flex flex-col"
    data-chat-composing={selectedPartner && !unavailable ? "true" : undefined}>
    <header className="knoxite-floating-heading flex min-w-0 items-center gap-1 border-b px-2 py-1.5">
      {floating.heading(selectedPartner ? { name: selectedPartner.user, avatarUrl: selectedPartner.avatarUrl } : undefined)}
    </header>
    {selectedPartner ? <div className="min-h-0 flex-1">{conversation}</div> :
      <div className="space-y-2 p-4 text-sm">
        <p role="status">{loading ? "Loading conversation…" : loadError || "This ongoing exchange conversation is unavailable."}</p>
        {loadError && <Button variant="outline" onClick={() => setLoadAttempt(n => n + 1)}>Try again</Button>}
      </div>}
  </div>;

  if (loading && conversations.length === 0) {
    return (
      <div className="min-h-dvh knoxite-surface flex flex-col">
        {header}
        <main className="mx-auto w-full max-w-7xl p-4 sm:p-6">
          <LoadingContent
            layout={direct ? "conversation" : "messages"}
            label="Loading conversations..."
          />
        </main>
      </div>
    );
  }

  return (
    <div className="knoxite-chat-viewport knoxite-surface text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden font-sans relative transition-colors duration-200"
      data-chat-composing={selectedPartner && !selectedPartner.closed && !unavailable ? "true" : undefined}>
      {header}

      <div className="knoxite-chat-body flex-1 max-w-7xl w-full mx-auto px-4 py-[var(--chat-vertical-gutter)] md:px-6 overflow-hidden min-h-0 relative z-10">
        <div className="grid grid-cols-12 grid-rows-[minmax(0,1fr)] gap-4 h-full min-h-0">
          <Card
            className={`knoxite-chat-sidebar ${
              selectedPartner ? "hidden md:flex" : "flex"
            } col-span-12 md:col-span-4 bg-white/95 dark:bg-slate-900/95 border-slate-200/90 dark:border-slate-800 flex-col gap-0 overflow-hidden min-w-0 min-h-0 h-full rounded-3xl shadow-xs`}
          >
            <CardHeader className="flex-none gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <CardTitle className="text-sm font-bold">Conversations</CardTitle>
              <input type="search" aria-label="Search conversations" placeholder="Search conversations" value={search}
                onChange={event => setSearch(event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base md:text-sm dark:border-slate-700 dark:bg-slate-800" />
              <div role="group" aria-label="Conversation view" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                <Button type="button" variant="ghost" aria-pressed={activeTab === "active"} onClick={() => showList("active")}
                  className={activeTab === "active" ? primaryButtonClass : ""}>Active</Button>
                <Button type="button" variant="ghost" aria-pressed={activeTab === "past"} onClick={() => showList("past")}
                  className={activeTab === "past" ? primaryButtonClass : ""}>Past Exchanges</Button>
              </div>
            </CardHeader>
            <CardContent className="flex-1 overflow-hidden p-0">
              <ScrollArea className="h-full">
                <div className="space-y-1.5 p-3">
                  {(loadError || (direct && !target)) ? (
                    <div role="status" className="space-y-3 p-3 text-sm">
                      <h2 className="font-semibold">{loadError ? "Unable to load conversations" : "Conversation unavailable"}</h2>
                      <p role={loadError ? "alert" : undefined}>{loadError || "This exchange conversation could not be found or opened."}</p>
                      <Button variant="outline" onClick={() => loadError ? setLoadAttempt(n => n + 1) : showList("active")}>
                        {loadError ? "Try again" : "Back to conversations"}
                      </Button>
                    </div>
                  ) : !visibleConversations.length ? (
                    <div className="space-y-3 p-3 text-center text-sm">
                      <MessageSquare className="mx-auto size-6 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                      <h2 className="font-semibold">{search ? "No conversations match your search" : activeTab === "past" ? "No past conversations" : "No active conversations"}</h2>
                      {!search && activeTab === "active" && <>
                        <p>Start or accept a skill swap to chat with your partner.</p>
                        <Button className={primaryButtonClass} onClick={() => navigate("/knox-hub")}>Explore KnoxHub</Button>
                      </>}
                      <Button variant="ghost" onClick={() => navigate("/dashboard")}>Back to Dashboard</Button>
                    </div>
                  ) : visibleConversations.map((conv) => {
                    const isSelected = selectedPartner?.swapId === conv.swapId;
                    return (
                      <button
                        type="button"
                        key={conv.swapId}
                        aria-current={isSelected ? "true" : undefined}
                        onClick={() => selectConversation(conv)}
                        className={`block w-full p-3 text-left rounded-2xl cursor-pointer transition-all border overflow-hidden ${
                          isSelected
                            ? "bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-600/20"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/70 border-transparent text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PersonAvatar className="size-10 ring-1 ring-slate-200/50 dark:ring-slate-700 shrink-0" name={conv.user} src={conv.avatarUrl} />
                          <div className="flex-1 min-w-0 pr-1">
                            <h3
                              className={`font-bold text-sm truncate ${
                                isSelected
                                  ? "text-white"
                                  : "text-slate-900 dark:text-white"
                              }`}
                            >
                              <PersonalName>{conv.user}</PersonalName>
                            </h3>
                            <p
                              className={`mt-0.5 text-xs font-medium [overflow-wrap:anywhere] ${
                                isSelected
                                  ? "text-blue-100"
                                  : "text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {conv.fullSwapInfo || conv.swapInfo}
                            </p>
                            {conv.closed && <span className="text-xs">{exchangeStatusLabel(conv.status)}</span>}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>

          {conversation}
        </div>
      </div>
    </div>
  );
}

const quickTopics = [
  {
    starters: ["Hi! When are you available for our skill swap?", "What day are you free for the skill exchange?"],
    followUp: "I can share a few times that work for me.",
    reply: "I’ll check my schedule and send a few options.",
  },
  {
    starters: ["Do you prefer face-to-face or online sessions?"],
    followUp: "Either format works for me. Let me know what you prefer.",
    reply: "I’m flexible. Let’s choose a format that works for both of us.",
  },
  {
    starters: ["What should I prepare for our session?"],
    followUp: "I can bring an example we can work through together.",
    reply: "Let’s start with a simple example and practice together.",
  },
  {
    starters: ["Can we review our session plan?"],
    followUp: "I can outline what I’d like to learn.",
    reply: "Yes. Let’s agree on what we’ll cover first.",
  },
  {
    starters: ["I'm ready to start. Are you available?"],
    followUp: "Let me know when you’re ready to begin.",
    reply: "Thanks for checking. I’ll let you know when I’m ready.",
  },
  {
    starters: ["Could we reschedule our session?"],
    followUp: "I can suggest another time.",
    reply: "Sure. Send me a few times that work for you.",
  },
];

function quickSuggestions(messages: Message[], viewerId: string | null, confirmed: boolean) {
  const normalize = (text: string) => text.trim().toLowerCase().replace(/[’]/g, "'").replace(/[.!?]+$/g, "");
  const seen = new Set(messages.map(message => normalize(message.content)));
  const latest = messages.at(-1);
  const currentTopic = latest && quickTopics.find(topic => topic.starters.some(text => normalize(text) === normalize(latest.content)));
  const topics = confirmed ? [...quickTopics.slice(2), ...quickTopics.slice(0, 2)] : quickTopics.slice(0, 4);
  const unusedStarters = topics.filter(topic => !topic.starters.some(text => seen.has(normalize(text))))
    .flatMap(topic => topic.starters);
  const contextual = currentTopic ? [latest?.senderId === viewerId ? currentTopic.followUp : currentTopic.reply] : [];
  return [...contextual, ...unusedStarters, ...(messages.length ? [
    "I’ll share an update here when I can.",
    "Thanks! We can keep planning here.",
  ] : [])].filter(text => !seen.has(normalize(text)));
}

function keepChatComposerFocus(event: MouseEvent<HTMLButtonElement>) {
  const focused = document.activeElement;
  if (focused instanceof HTMLTextAreaElement && event.currentTarget.form?.contains(focused)) {
    event.preventDefault();
  }
}

function QuickMessageChips({ suggestions, disabled, onSend }: {
  suggestions: string[];
  disabled: boolean;
  onSend: (message: string) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const hasSuggestions = suggestions.length > 0;
  useEffect(() => {
    const node = rail.current;
    if (!node) return;
    function scrollWithWheel(event: WheelEvent) {
      if (!node || event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY) return;
      const max = node.scrollWidth - node.clientWidth;
      if (event.deltaY < 0 ? node.scrollLeft <= 0 : node.scrollLeft >= max - 1) return;
      event.preventDefault();
      node.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientWidth : 1);
    }
    node.addEventListener("wheel", scrollWithWheel, { passive: false });
    return () => node.removeEventListener("wheel", scrollWithWheel);
  }, [hasSuggestions]);

  if (!hasSuggestions) return null;
  return <div ref={rail} role="group" aria-label="Quick messages. Activate a suggestion to send it." className="knoxite-chat-quick-messages flex min-w-0 gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:thin] [scroll-padding-inline:0.25rem]">
    {suggestions.map(message => <Button key={message} type="button" variant="outline" disabled={disabled}
      className="h-auto min-h-10 w-max max-w-[min(10.5rem,72%)] shrink-0 rounded-full border-slate-200 bg-slate-50 px-3 py-1 text-left text-xs leading-snug whitespace-normal text-slate-700 focus-visible:ring-inset dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
      onMouseDown={keepChatComposerFocus}
      onClick={() => onSend(message)}>{message}</Button>)}
  </div>;
}
