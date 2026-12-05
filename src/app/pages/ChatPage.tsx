import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { ChatMessageText } from "@/app/components/ChatMessageText";
import { ExchangeGuide } from "@/app/components/ExchangeGuide";
import { useStudentNotices } from "@/app/components/StudentNotifications";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { authenticatedFetch } from "@/app/lib/api";
import { Fragment, useState, useEffect, useLayoutEffect, useRef } from "react";
import { chatDay, chatDayLabel, chatTime } from "@/app/lib/chatDates";
import { useNavigate, useSearchParams } from "react-router";
import { Button } from "@/app/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/app/components/ui/avatar";
import { ScrollArea } from "@/app/components/ui/scroll-area";
import {
  ArrowLeft,
  Send,
  FileCheck,
  MessageSquare,
  LoaderCircle,
} from "lucide-react";
import { API_BASE_URL } from "@/config";

const primaryButtonClass =
  "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

const secondaryButtonClass =
  "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

const MESSAGE_LIMIT = 4000;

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

export default function ChatPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedPartner, setSelectedPartner] = useState<any>(null);
  const [threads, setThreads] = useState<Record<string, Message[]>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sendErrors, setSendErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<string[]>([]);
  const [newMessages, setNewMessages] = useState(false);
  const [visibleHeight, setVisibleHeight] = useState<number>();
  const inFlight = useRef(new Set<string>());
  const attempts = useRef(new Map<string, { id: string; content: string }>());
  const threadId: string = selectedPartner?.swapId || "";
  const messages = threads[threadId];
  const messageInput = drafts[threadId] || "";
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const positions = useRef(new Map<string, { top: number; nearBottom: boolean; lastId?: string; firstId?: string; height: number }>());
  const forceLatest = useRef(new Set<string>());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [atLatest, setAtLatest] = useState(false);
  const receipts = useRef(new Map<string, { delivered?: string; seen?: string }>());

  const currentUser = JSON.parse(localStorage.getItem("knoxite_user") || "{}");
  const urlPartnerId = searchParams.get("partnerId");
  const urlSwapId = searchParams.get("swapId");
  const { setOpenChat } = useStudentNotices();
  useEffect(() => {
    setOpenChat(threadId);
    return () => setOpenChat("");
  }, [threadId, setOpenChat]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => setVisibleHeight(viewport.scale === 1 ? viewport.height : undefined);
    viewport.addEventListener("resize", resize);
    resize();
    return () => viewport.removeEventListener("resize", resize);
  }, []);

  const handleBackClick = () => {
    if (window.innerWidth < 768 && selectedPartner) {
      setSelectedPartner(null);
    } else {
      navigate("/dashboard");
    }
  };

  useEffect(() => {
    let live = true;
    setLoading(true);
    setLoadError("");
    const fetchConversations = async () => {
      try {
        const token = localStorage.getItem("knoxite_token");
        const res = await authenticatedFetch(`${API_BASE_URL}/swaps`, {
          headers: {
            Authorization: `Bearer ${token}`,
            "bypass-tunnel-reminder": "true",
          },
        });

        if (!res.ok) {
          const problem = await res.json().catch(() => null);
          throw new Error(
            problem?.error ||
              "Unable to load conversations. Please try again.",
          );
        }
        if (live) {
          const data = await res.json();
          if (!live) return;
          const activeStatuses = ["ACCEPTED", "CONFIRMED", "PENDING_AGREEMENT"];
          const activeSwaps = data.filter((s: any) =>
            activeStatuses.includes(s.status),
          );

          const formatted = activeSwaps.map((s: any) => {
            const partner =
              s.requesterId === currentUser.id ? s.receiver : s.requester;
            const offeredName = s.offeredSkill?.name || "";
            const wantedName = s.wantedSkill?.name || "";
            return {
              id: partner.id,
              swapId: s.id,
              active: s.status === "CONFIRMED" && s.integrityVerified === true,
              user: partner.name,
              swapInfo: `${shortSkillLabel(offeredName)} ↔ ${shortSkillLabel(wantedName)}`,
              fullSwapInfo: `${offeredName} ↔ ${wantedName}`,
              avatarFallback: partner.name.charAt(0),
              avatarUrl: partner.avatarUrl,
            };
          });

          setConversations(formatted);

          const isDesktop = window.innerWidth >= 768;

          if (urlPartnerId) {
            const target = formatted.find(
              (c: any) =>
                c.id === urlPartnerId && (!urlSwapId || c.swapId === urlSwapId),
            );
            if (target) {
              setSelectedPartner(target);
            } else if (isDesktop && formatted.length > 0) {
              setSelectedPartner(formatted[0]);
            }
          } else if (isDesktop && formatted.length > 0 && !selectedPartner) {
            setSelectedPartner(formatted[0]);
          }
        }
      } catch (err) {
        if (live)
          setLoadError(
            err instanceof Error
              ? err.message
              : "Unable to load conversations. Please try again.",
          );
      } finally {
        if (live) setLoading(false);
      }
    };
    fetchConversations();
    return () => {
      live = false;
    };
  }, [urlPartnerId, urlSwapId, loadAttempt]);

  useEffect(() => {
    if (!selectedPartner) return;
    const controller = new AbortController();
    let reading = false;
    const fetchMessages = async () => {
      if (reading || inFlight.current.has(threadId)) return;
      reading = true;
      try {
        const res = await authenticatedFetch(
          `${API_BASE_URL}/chat/conversation/${selectedPartner.id}?swapId=${threadId}`,
          { signal: controller.signal },
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!controller.signal.aborted && Array.isArray(data)) {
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
        if (!controller.signal.aborted) console.error("Fetch messages failed", err);
      } finally {
        reading = false;
      }
    };
    void fetchMessages();
    const interval = window.setInterval(fetchMessages, 3000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [selectedPartner?.id, threadId]);

  const partnerId: string | undefined = selectedPartner?.id;
  useEffect(() => {
    // Older backends omit the receipt fields. Their messages still render as Sent.
    const latest = messages?.findLast(message => message.senderId === partnerId && message.deliveredAt !== undefined);
    if (!threadId || !partnerId || !latest) return;
    const { id: messageId, deliveredAt, seenAt } = latest;
    const endpoint = `${API_BASE_URL}/chat/conversation/${encodeURIComponent(partnerId)}/receipt`;
    const controller = new AbortController();
    let sendingReceipt = false;
    async function acknowledge() {
      const viewport = scrollRef.current;
      const seen = !!viewport?.clientHeight && viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 64 &&
        document.visibilityState === "visible" && document.hasFocus();
      const known = receipts.current.get(threadId);
      if (sendingReceipt || controller.signal.aborted ||
          (seen ? known?.seen === messageId || !!seenAt : known?.delivered === messageId || !!deliveredAt)) return;
      sendingReceipt = true;
      try {
        const response = await authenticatedFetch(endpoint, {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
          body: JSON.stringify({ swapId: threadId, throughMessageId: messageId, seen }),
        });
        if (response.ok && !controller.signal.aborted) receipts.current.set(threadId, {
          delivered: messageId, seen: seen ? messageId : known?.seen,
        });
      } catch { /* The next conversation refresh can retry an acknowledgement. */ }
      finally { sendingReceipt = false; }
    }
    void acknowledge();
    window.addEventListener("focus", acknowledge);
    document.addEventListener("visibilitychange", acknowledge);
    return () => {
      controller.abort();
      window.removeEventListener("focus", acknowledge);
      document.removeEventListener("visibilitychange", acknowledge);
    };
  }, [atLatest, messages, partnerId, threadId]);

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

  const handleSendMessage = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!messageInput.trim() || messageInput.length > MESSAGE_LIMIT || !selectedPartner || inFlight.current.has(threadId)) return;

    inFlight.current.add(threadId);
    const priorAttempt = attempts.current.get(threadId);
    const submissionId = priorAttempt?.content === messageInput ? priorAttempt.id : crypto.randomUUID();
    attempts.current.set(threadId, { id: submissionId, content: messageInput });
    setSending(prev => [...prev, threadId]);
    setSendErrors(prev => ({ ...prev, [threadId]: "" }));
    try {
      const res = await authenticatedFetch(`${API_BASE_URL}/chat/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "bypass-tunnel-reminder": "true" },
        body: JSON.stringify({ receiverId: selectedPartner.id, content: messageInput, swapId: threadId, submissionId }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Unable to send your message. Try again.");
      attempts.current.delete(threadId);
      forceLatest.current.add(threadId);
      setThreads(prev => ({ ...prev, [threadId]: [...(prev[threadId] || []).filter(message => message.id !== result.id), result] }));
      setDrafts(prev => prev[threadId] === messageInput ? { ...prev, [threadId]: "" } : prev);
    } catch (err) {
      setSendErrors(prev => ({ ...prev, [threadId]: err instanceof Error ? err.message : "Unable to send your message. Try again." }));
    } finally {
      inFlight.current.delete(threadId);
      setSending(prev => prev.filter(id => id !== threadId));
    }
  };

  const header = (
    <div className="flex-none pt-4 px-4 sm:px-6 z-30">
      <header className="knoxite-student-header max-w-7xl mx-auto">
        <div className="flex items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleBackClick}
            className="knoxite-student-back text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 transition-colors shrink-0"
            title="Return"
          >
            <ArrowLeft className="size-5" />
          </Button>

          <div className="h-5 w-[1px] bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

          <div
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <KnoxiteLogo className="size-9" />
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Chat
              </span>
            </div>
          </div>
        </div>
      </header>
    </div>
  );

  if (loading && conversations.length === 0) {
    return (
      <div className="min-h-dvh knoxite-surface flex flex-col">
        {header}
        <main className="mx-auto w-full max-w-7xl p-4 sm:p-6">
          <LoadingContent
            layout="messages"
            label="Loading conversations..."
          />
        </main>
      </div>
    );
  }

  if (loadError || conversations.length === 0) {
    return (
      <div className="relative min-h-dvh flex items-center justify-center p-6 text-center knoxite-surface">
        <div className="relative z-10 w-full max-w-sm space-y-4">
          <div className="size-16 rounded-3xl bg-blue-50 dark:bg-slate-900 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto shadow-xs border border-blue-100 dark:border-slate-800">
            <MessageSquare aria-hidden="true" className="size-8" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {loadError ? "Unable to load conversations" : "No Active Swaps Yet"}
            </h2>
            <p
              role={loadError ? "alert" : undefined}
              className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
            >
              {loadError ||
                "Start or accept a skill swap to chat with your partner."}
            </p>
          </div>
          {loadError && (
            <Button
              variant="outline"
              className={`mr-2 rounded-xl ${secondaryButtonClass}`}
              onClick={() => setLoadAttempt((n) => n + 1)}
            >
              Try again
            </Button>
          )}
          <Button
            onClick={() => navigate("/dashboard")}
            className={`${primaryButtonClass} rounded-xl px-6 h-11 text-xs font-bold shadow-md shadow-blue-600/20`}
          >
            Return to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ height: visibleHeight }} className="h-dvh knoxite-surface text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden font-sans relative transition-colors duration-200">
      {header}

      <div className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 overflow-hidden min-h-0 relative z-10">
        <div className="grid grid-cols-12 grid-rows-[minmax(0,1fr)] gap-4 h-full min-h-0">
          <Card
            className={`${
              selectedPartner ? "hidden md:flex" : "flex"
            } col-span-12 md:col-span-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-slate-200/90 dark:border-slate-800 flex-col overflow-hidden min-w-0 min-h-0 h-full rounded-3xl shadow-xs`}
          >
            <CardHeader className="flex-none border-b border-slate-100 dark:border-slate-800 px-5 py-4">
              <CardTitle className="text-slate-900 dark:text-white text-xs font-bold uppercase tracking-widest">
                <span>Conversations</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 overflow-hidden p-0">
              <ScrollArea className="h-full">
                <div className="space-y-1.5 p-3">
                  {conversations.map((conv) => {
                    const isSelected = selectedPartner?.swapId === conv.swapId;
                    return (
                      <div
                        key={`${conv.id}-${conv.swapId}`}
                        onClick={() => setSelectedPartner(conv)}
                        className={`p-3 rounded-2xl cursor-pointer transition-all border overflow-hidden ${
                          isSelected
                            ? "bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-600/20"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/70 border-transparent text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="size-10 rounded-xl ring-1 ring-slate-200/50 dark:ring-slate-700 shrink-0">
                            <AvatarImage
                              src={
                                conv.avatarUrl ||
                                `https://api.dicebear.com/7.x/avataaars/svg?seed=${conv.user}`
                              }
                            />
                            <AvatarFallback
                              className={`font-black rounded-xl text-xs ${
                                isSelected
                                  ? "bg-blue-800 text-white"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                              }`}
                            >
                              {conv.avatarFallback}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0 pr-1">
                            <h3
                              className={`font-bold text-sm truncate ${
                                isSelected
                                  ? "text-white"
                                  : "text-slate-900 dark:text-white"
                              }`}
                            >
                              {conv.user}
                            </h3>
                            <p
                              title={conv.fullSwapInfo}
                              className={`text-[10px] truncate uppercase font-bold tracking-wider mt-0.5 ${
                                isSelected
                                  ? "text-blue-100"
                                  : "text-slate-400 dark:text-slate-500"
                              }`}
                            >
                              {conv.swapInfo}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>

          <Card
            className={`${
              !selectedPartner ? "hidden md:flex" : "flex"
            } col-span-12 md:col-span-8 bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 flex-col gap-0 overflow-hidden min-w-0 min-h-0 h-full rounded-3xl shadow-xs`}
          >
            {selectedPartner ? (
              <>
                <CardHeader className="block min-w-0 border-b border-slate-100 dark:border-slate-800 flex-none px-3 py-2.5 [.border-b]:pb-2.5 sm:px-5 bg-white dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-1 basis-44 items-center gap-2 min-w-0">
                      <Avatar className="size-10 shrink-0 rounded-xl ring-1 ring-slate-200 dark:ring-slate-700">
                        <AvatarImage
                          src={
                            selectedPartner.avatarUrl ||
                            `https://api.dicebear.com/7.x/avataaars/svg?seed=${selectedPartner.user}`
                          }
                        />
                        <AvatarFallback className="bg-blue-600 text-white font-black rounded-xl text-xs">
                          {selectedPartner.avatarFallback}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <CardTitle className="text-sm md:text-base text-slate-900 dark:text-white font-bold leading-tight [overflow-wrap:anywhere]">
                          {selectedPartner.user}
                        </CardTitle>
                        <p className="text-[10px] md:text-xs text-blue-600 dark:text-blue-400 font-semibold [overflow-wrap:anywhere]">
                          {selectedPartner.fullSwapInfo || selectedPartner.swapInfo}
                        </p>
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      title="View Agreement"
                      onClick={() =>
                        navigate(
                          `/swap-agreement/${selectedPartner.swapId}?from=chat&partnerId=${encodeURIComponent(selectedPartner.id)}`,
                        )
                      }
                      className={`text-[10px] md:text-xs gap-1.5 rounded-xl min-h-9 px-2 min-[390px]:px-3.5 shrink-0 font-bold ${secondaryButtonClass}`}
                    >
                      <FileCheck className="size-3.5" aria-hidden="true" />
                      <span className="sr-only min-[390px]:not-sr-only">View Agreement</span>
                    </Button>
                  </div>
                </CardHeader>

                {selectedPartner.active && <div className="min-h-0 max-h-[24%] shrink overflow-y-auto px-3 pt-2 [&>aside]:p-2 [&>aside]:text-xs [&>aside]:leading-4">
                  <ExchangeGuide userId={currentUser.id} candidates={[{ id: "chat:" + threadId, text: "Plan sessions here. After each session, confirm in Swap Tracking. Your partner confirms independently.", href: "/swap-details/" + encodeURIComponent(threadId), action: "View Swap Tracking" }]} />
                </div>}
                <CardContent className="flex-1 overflow-hidden p-0 [&:last-child]:pb-0 flex flex-col min-h-0 bg-slate-50/40 dark:bg-slate-950/40">
                  <div key={threadId} ref={scrollRef} role="region" aria-label="Conversation messages" tabIndex={0} onScroll={rememberScroll} className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain [overflow-anchor:none]">
                    <div className="p-4 sm:p-5 space-y-2.5">
                      {(messages || []).map((m, index) => {
                        const isOwn = m.senderId === currentUser.id;
                        const day = chatDay(m.createdAt);
                        const firstOfDay = index === 0 || chatDay(messages![index - 1].createdAt) !== day;
                        const receipt = m.seenAt ? "Seen" : m.deliveredAt ? "Delivered" : "Sent";
                        return (
                          <Fragment key={m.id}>
                          {firstOfDay && <p className="py-1 text-center text-xs text-slate-600 dark:text-slate-300" title={day}>{chatDayLabel(day)}</p>}
                          <div
                            className={`flex ${isOwn ? "justify-end" : "justify-start"}`}
                          >
                            <div
                              className={`max-w-[80%] md:max-w-[65%] px-4 py-2.5 shadow-2xs ${
                                isOwn
                                  ? "bg-blue-600 text-white rounded-2xl rounded-br-sm"
                                  : "bg-slate-200/90 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-2xl rounded-bl-sm"
                              }`}
                            >
                              <p className="text-sm font-normal leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
                                <ChatMessageText content={m.content} />
                              </p>
                              <span
                                className={`text-[10px] mt-1 block font-medium ${
                                  isOwn
                                    ? "text-blue-200 text-right"
                                    : "text-slate-500 dark:text-slate-400 text-left"
                                }`}
                              >
                                <time dateTime={m.createdAt} title="Philippine time">{chatTime.format(new Date(m.createdAt))}</time>
                                {isOwn && <> · {receipt}</>}
                              </span>
                            </div>
                          </div>
                          </Fragment>
                        );
                      })}
                    </div>
                  </div>
                  {newMessages && <Button type="button" variant="ghost" className="self-center shrink-0" onClick={jumpToLatest}>Jump to latest messages</Button>}

                  <div className="border-t border-slate-200/80 dark:border-slate-800 p-3 md:p-4 bg-white dark:bg-slate-900 flex-none">
                    <form onSubmit={handleSendMessage} className="flex gap-2">
                      <div className="flex-1 min-w-0">
                        <textarea
                          ref={composerRef}
                          rows={1}
                          enterKeyHint="enter"
                          aria-label="Message"
                          aria-describedby={messageInput.length >= MESSAGE_LIMIT - 200 ? "chat-length" : undefined}
                          value={messageInput}
                          onChange={e => setDrafts(prev => ({ ...prev, [threadId]: e.target.value }))}
                          onKeyDown={event => {
                            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing
                              && event.keyCode !== 229 && !window.matchMedia("(pointer: coarse)").matches)
                              void handleSendMessage(event);
                          }}
                          placeholder="Type a message..."
                          className="block w-full min-h-11 max-h-28 resize-none overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-base sm:text-sm leading-6 text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                        {messageInput.length >= MESSAGE_LIMIT - 200 && <p id="chat-length" className="text-xs text-slate-600 dark:text-slate-300">{messageInput.length} / {MESSAGE_LIMIT} characters</p>}
                        {sendErrors[threadId] && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{sendErrors[threadId]}</p>}
                      </div>
                      <Button
                        type="submit"
                        aria-label="Send message"
                        title={sending.includes(threadId) ? "Sending…" : "Send message"}
                        disabled={sending.includes(threadId) || !messageInput.trim() || messageInput.length > MESSAGE_LIMIT}
                        size="icon"
                        className={`${primaryButtonClass} shrink-0 rounded-xl h-11 w-11 shadow-sm shadow-blue-600/20`}
                      >
                        {sending.includes(threadId) ? <LoaderCircle className="size-4 motion-safe:animate-spin" /> : <Send className="size-4" />}
                      </Button>
                    </form>
                  </div>
                </CardContent>
              </>
            ) : (
              <div className="hidden md:flex flex-1 flex-col items-center justify-center text-slate-400 dark:text-slate-500 p-4 text-center text-xs">
                Select an active exchange thread from the left to start
                messaging.
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
