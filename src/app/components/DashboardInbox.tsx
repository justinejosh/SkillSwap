import { PersonalName } from "@/app/components/PersonalName";
import { useChatEntryState } from "@/app/lib/chatNavigation";
import { Bell, MessageSquare } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { activityTime, NotificationActivity } from "./NotificationActivity";
import { useChatWorkspace } from "./ChatWorkspaceContext";
import { useStudentNotices } from "./StudentNotifications";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { PersonAvatar } from "./ui/avatar";

export type InboxPanel = "chat" | "activity" | null;

export function DashboardInbox({ open, setOpen }: { open: InboxPanel; setOpen: (panel: InboxPanel) => void }) {
  const { unread, conversations, chatUnread, loadingChats, chatError } = useStudentNotices();
  const workspace = useChatWorkspace();
  const chatEntryState = useChatEntryState();
  const openedFloating = useRef(false);
  const [search, setSearch] = useState("");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const shown = conversations.filter(entry => (!onlyUnread || entry.unread > 0) && entry.partner.name.toLowerCase().includes(search.trim().toLowerCase()));
  const items = [
    { kind: "chat" as const, title: "Messages", heading: "Chats", count: chatUnread, icon: MessageSquare },
    { kind: "activity" as const, title: "Notifications", heading: "Notifications", count: unread, icon: Bell },
  ];

  return items.map(({ kind, title, heading, count, icon: Icon }) => <Popover key={kind} open={open === kind} onOpenChange={next => {
    if (next) { openedFloating.current = false; setOpen(kind); }
    else if (open === kind) setOpen(null);
  }}>
    <PopoverTrigger asChild>
      <Button id={kind === "chat" ? "tour-nav-messages" : "tour-nav-notifications"}
        title={title} aria-label={count ? `${title}, ${count} unread` : title}
        variant="ghost" size="icon" className="relative size-11 rounded-xl text-slate-600 sm:size-9 dark:text-slate-300">
        <Icon aria-hidden="true" className="size-5 md:size-6" />
        {!!count && <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-rose-700 px-1 text-[10px] font-bold text-white">{count > 99 ? "99+" : count}</span>}
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" sideOffset={8} collisionPadding={12} aria-label={heading}
      className="w-[min(23rem,calc(100vw-1.5rem))] flex max-h-[min(var(--radix-popover-content-available-height),76dvh,38rem)] flex-col overflow-hidden rounded-2xl bg-white dark:bg-slate-900"
      onCloseAutoFocus={event => { if (openedFloating.current) event.preventDefault(); }}
      onKeyDown={event => {
        if (event.key === "Escape" && !event.defaultPrevented && event.currentTarget.contains(event.target as Node)) {
          event.preventDefault(); setOpen(null);
        }
      }}>
      {kind === "activity" ? <NotificationActivity compact onNavigate={floating => { openedFloating.current = !!floating; setOpen(null); }} /> : <section className="flex min-h-0 flex-col gap-2">
        <h2 className="font-bold">Chats</h2>
        <label className="block">
          <span className="sr-only">Search conversations</span>
          <input type="search" className="w-full rounded-lg border px-2 py-1.5 text-sm" placeholder="Search conversations" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <div className="flex gap-2" aria-label="Filter conversations">
          <Button size="sm" variant={onlyUnread ? "ghost" : "secondary"} aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>All</Button>
          <Button size="sm" variant={onlyUnread ? "secondary" : "ghost"} aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>Unread</Button>
        </div>
        {loadingChats ? <p role="status" className="text-sm">Loading conversations…</p> :
          chatError && <p role="status" className="text-sm">Conversation summaries are temporarily unavailable.</p>}
        {!loadingChats && !chatError && !shown.length && <p className="text-sm">{onlyUnread ? "No unread conversations." : "No conversations found."}</p>}
        <ul tabIndex={0} aria-label="Chat list" className="min-h-0 divide-y overflow-y-auto overscroll-contain [scrollbar-width:thin]">
          {shown.map(entry => <li key={entry.swapId}>
            <Link
              state={chatEntryState}
              to={`/chat?partnerId=${encodeURIComponent(entry.partner.id)}&swapId=${encodeURIComponent(entry.swapId)}`}
              onClick={event => {
                setOpen(null);
                if (!workspace || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                openedFloating.current = true;
                workspace.openChat(entry);
              }}
              className="flex min-w-0 items-center gap-2 rounded-lg px-1 py-2 focus-visible:outline-2">
              <PersonAvatar className="size-9" name={entry.partner.name} src={entry.partner.avatarUrl} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold"><PersonalName>{entry.partner.name}</PersonalName></span>
                <span className="block truncate text-xs">{entry.preview || "Start a conversation"}</span>
                {entry.at && <time className="text-xs text-slate-600 dark:text-slate-300" dateTime={entry.at}>{activityTime(entry.at)}</time>}
              </span>
              {!!entry.unread && <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">{entry.unread} unread</span>}
            </Link>
          </li>)}
        </ul>
        <Link to="/chat" state={chatEntryState} onClick={() => setOpen(null)} className="block shrink-0 rounded-lg bg-blue-50 p-2 text-center text-sm font-semibold text-blue-700 hover:underline dark:bg-blue-950/60 dark:text-blue-300">See all chats</Link>
      </section>}
    </PopoverContent>
  </Popover>);
}
