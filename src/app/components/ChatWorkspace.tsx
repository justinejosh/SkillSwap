import { PersonalName } from "@/app/components/PersonalName";
import { useChatEntryState } from "@/app/lib/chatNavigation";
import * as Dialog from "@radix-ui/react-dialog";
import { Maximize2, MessageSquare, Minus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import ChatPage from "@/app/pages/ChatPage";
import { useVerifiedUser } from "./AuthGuard";
import { ChatWorkspaceContext, type ChatTarget } from "./ChatWorkspaceContext";
import { StudentNotificationToast, useStudentNotices } from "./StudentNotifications";
import { PersonAvatar } from "./ui/avatar";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

type WindowState = { summary: ChatTarget; minimized: boolean; prepare?: { locationKey: string; save: () => Promise<void> } };

export function ChatWorkspace({ children }: { children: ReactNode }) {
  const user = useVerifiedUser();
  return user?.role === "USER" ? <StudentChatWorkspace key={user.id}>{children}</StudentChatWorkspace> : children;
}

function StudentChatWorkspace({ children }: { children: ReactNode }) {
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const chatEntryState = useChatEntryState();
  const { conversations, loadingChats, chatError, setChatSummariesEnabled } = useStudentNotices();
  const [windows, setWindows] = useState<WindowState[]>([]);
  const [picker, setPicker] = useState(false);
  const [compact, setCompact] = useState(() => !window.matchMedia("(min-width: 64rem)").matches);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<string[]>([]);
  const inFlight = useRef(new Set<string>());
  const attempts = useRef(new Map<string, string>());
  const launcher = useRef<HTMLButtonElement>(null);
  const headings = useRef(new Map<string, HTMLDivElement>());
  const opening = useRef(false);
  const bubbles = useRef(new Map<string, HTMLButtonElement>());
  const dockVisible = pathname !== "/chat" && pathname.replace(/\/+$/, "") !== "/onboarding";

  useEffect(() => {
    const query = window.matchMedia("(min-width: 64rem)");
    const update = () => setCompact(!query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const summariesNeeded = picker || windows.length > 0;
  useEffect(() => {
    setChatSummariesEnabled(summariesNeeded);
    return () => setChatSummariesEnabled(false);
  }, [summariesNeeded, setChatSummariesEnabled]);

  const openChat = useCallback((summary: ChatTarget, beforeExpand?: () => Promise<void>) => {
    opening.current = true;
    setPicker(false);
    setWindows(current => {
      const previous = current.find(item => item.summary.swapId === summary.swapId);
      const prepare = beforeExpand ? { locationKey: key, save: beforeExpand } : previous?.prepare;
      const next = { summary, minimized: false, prepare };
      const expanded = current.filter(item => !item.minimized).slice(compact ? -1 : -2);
      if (previous && expanded.includes(previous)) return current.map(item => item === previous ? next : item);
      return [...current.filter(item => item !== previous), next];
    });
    requestAnimationFrame(() => headings.current.get(summary.swapId)?.focus({ preventScroll: true }));
  }, [key, compact]);

  function putAway(id: string, minimize: boolean) {
    setWindows(current => minimize
      ? current.map(item => item.summary.swapId === id ? { ...item, minimized: true } : item)
      : current.filter(item => item.summary.swapId !== id));
    requestAnimationFrame(() => (bubbles.current.get(id) ?? launcher.current)?.focus({ preventScroll: true }));
  }

  const visible = windows.filter(item => !item.minimized).slice(compact ? -1 : -2);
  const minimized = windows.filter(item => !visible.includes(item));
  const displayName = (target: ChatTarget) =>
    conversations.find(item => item.swapId === target.swapId && item.partner.id === target.partner.id)?.partner.name ?? target.partner.name;
  const panel = ({ summary, prepare }: WindowState) => {
    const url = `/chat?partnerId=${encodeURIComponent(summary.partner.id)}&swapId=${encodeURIComponent(summary.swapId)}`;
    return <ChatPage floating={{
      swapId: summary.swapId,
      partnerId: summary.partner.id,
      heading: partner => <>
        <div tabIndex={-1} ref={node => { if (node) headings.current.set(summary.swapId, node); else headings.current.delete(summary.swapId); }}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-sm">
          <PersonAvatar className="size-8 shrink-0" name={partner?.name || summary.partner.name} src={partner?.avatarUrl ?? summary.partner.avatarUrl} />
          <span className="min-w-0 font-semibold"><PersonalName>{partner?.name || summary.partner.name}</PersonalName></span>
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="Minimize chat" onClick={() => putAway(summary.swapId, true)}><Minus /></Button>
        <Button asChild variant="ghost" size="icon">
          <Link aria-label="Open full conversation" state={chatEntryState} to={url} onClick={event => {
            if (!prepare || prepare.locationKey !== key || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            void prepare.save().then(() => navigate(url, { state: { ...chatEntryState, agreementChatSwap: summary.swapId } }));
          }}><Maximize2 /></Link>
        </Button>
        <Button type="button" variant="ghost" size="icon" aria-label="Close chat" onClick={() => putAway(summary.swapId, false)}><X /></Button>
      </>,
    }} />;
  };

  return <ChatWorkspaceContext.Provider value={{ openChat, drafts, setDrafts, sending, setSending, inFlight: inFlight.current, attempts: attempts.current }}>
    {children}
    <StudentNotificationToast />
    {dockVisible && <aside aria-label="Exchange chat dock" className="knoxite-chat-dock">
      {!compact && visible.map(item => <section key={item.summary.swapId} aria-label={`Chat with ${displayName(item.summary)}`} className="knoxite-floating-chat"
        onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); putAway(item.summary.swapId, true); } }}>
        {panel(item)}
      </section>)}
      <div className="knoxite-chat-dock-buttons">
        {minimized.map(({ summary }) => {
          const unread = conversations.find(item => item.swapId === summary.swapId)?.unread ?? 0;
          return <Button key={summary.swapId} ref={node => { if (node) bubbles.current.set(summary.swapId, node); else bubbles.current.delete(summary.swapId); }}
            type="button" size="icon" className="relative size-11 rounded-full bg-blue-600 text-white shadow-sm hover:bg-blue-700" aria-label={`Restore chat with ${displayName(summary)}${unread ? `, ${unread} unread` : ""}`}
            onClick={() => openChat(summary)}>
            <PersonAvatar className="size-8" name={summary.partner.name} src={summary.partner.avatarUrl} />
            {!!unread && <span aria-hidden="true" className="absolute -right-1 -top-1 rounded-full bg-rose-700 px-1.5 text-xs text-white">{unread}</span>}
          </Button>;
        })}
        <Popover open={picker} onOpenChange={open => {
          if (open) opening.current = false;
          setPicker(open);
        }}>
          <PopoverTrigger asChild><Button ref={launcher} size="icon" className="size-11 rounded-full bg-blue-600 text-white shadow-sm hover:bg-blue-700" aria-label="Exchange chats"><MessageSquare /></Button></PopoverTrigger>
          <PopoverContent side="top" align="end" aria-label="Exchange chats"
            onCloseAutoFocus={event => { if (opening.current) event.preventDefault(); }} className="max-h-[min(24rem,var(--radix-popover-content-available-height))] w-[min(20rem,calc(100vw-2rem))] overflow-auto">
            <h2 className="mb-2 font-semibold">Exchange chats</h2>
            {loadingChats ? <p role="status">Loading conversations…</p> : chatError ? <p role="status">Conversation summaries are temporarily unavailable.</p> :
              !conversations.length ? <p className="text-sm">No ongoing exchange conversations.</p> : <ul>
                {conversations.map(summary => <li key={summary.swapId}>
                  <Button variant="ghost" className="min-h-11 w-full justify-start" onClick={() => openChat(summary)}>
                    <PersonAvatar className="size-7 shrink-0" name={summary.partner.name} src={summary.partner.avatarUrl} />
                    <span className="min-w-0 flex-1 truncate text-left">{summary.partner.name}</span>
                    {!!summary.unread && <span className="shrink-0 text-xs">{summary.unread} unread</span>}
                  </Button>
                </li>)}
              </ul>}
            <Link className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-blue-700 dark:text-blue-300" to="/chat" state={chatEntryState} onClick={() => setPicker(false)}>See all chats</Link>
          </PopoverContent>
        </Popover>
      </div>
    </aside>}
    {dockVisible && compact && visible.map(item => <Dialog.Root key={item.summary.swapId} open onOpenChange={open => { if (!open) putAway(item.summary.swapId, true); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/30" />
        <Dialog.Content className="knoxite-floating-chat knoxite-floating-chat-mobile" onOpenAutoFocus={event => {
          event.preventDefault();
          headings.current.get(item.summary.swapId)?.focus({ preventScroll: true });
        }} onCloseAutoFocus={event => event.preventDefault()}>
          <Dialog.Title className="sr-only">Chat with {item.summary.partner.name}</Dialog.Title>
          <Dialog.Description className="sr-only">Conversation for your skill exchange.</Dialog.Description>
          {panel(item)}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>)}
  </ChatWorkspaceContext.Provider>;
}
