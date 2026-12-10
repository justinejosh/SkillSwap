import { NoticeTitle } from "@/app/components/PersonalName";
import { useChatEntryState } from "@/app/lib/chatNavigation";
import { Bell, CheckCircle2, ClipboardCheck, MessageSquare, MoreHorizontal, XCircle } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useStudentNotices } from "./StudentNotifications";
import { useOpenNotificationChat } from "./ChatWorkspaceContext";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
export function activityTime(at: string) {
  const minutes = Math.floor((Date.now() - Date.parse(at)) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), "hour");
  if (minutes < 10080) return relative.format(-Math.floor(minutes / 1440), "day");
  return new Date(at).toLocaleDateString();
}

export function NotificationActivity({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: (openedFloating?: boolean) => void }) {
  const chatEntryState = useChatEntryState();
  const openNotificationChat = useOpenNotificationChat();
  const { events, error, loading, manage } = useStudentNotices();
  const [unread, setUnread] = useState(false);
  const [limit, setLimit] = useState(compact ? 8 : 20);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [clear, setClear] = useState<string[] | null>(null);
  const shown = unread ? events.filter(event => !event.read) : events;

  async function change(action: "read" | "unread" | "dismiss", ids: string[]) {
    setProblem("");
    setBusy(true);
    try { await manage(action, ids); return true; }
    catch (err) { setProblem(err instanceof Error ? err.message : "Unable to update activity."); return false; }
    finally { setBusy(false); }
  }

  return <section aria-label="Notification activity" className={compact ? "flex min-h-0 flex-col gap-2" : "space-y-3"}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold">{compact ? "Notifications" : "Activity"}</h2>
      <DropdownMenu modal={false} open={menu === "header"} onOpenChange={open => setMenu(current => open ? "header" : current === "header" ? null : current)}>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" className="size-10" aria-label="Notification actions"><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" collisionPadding={12} className="w-52" aria-label="Notification actions"
          onCloseAutoFocus={event => { if (clear !== null) event.preventDefault(); }}>
          <DropdownMenuItem className="min-h-10" disabled={busy || !events.some(event => !event.read)}
            onSelect={() => void change("read", events.filter(event => !event.read).map(event => event.id))}>Mark all as read</DropdownMenuItem>
          <DropdownMenuItem className="min-h-10" asChild>
            <Link to="/security#notification-settings" onClick={() => onNavigate?.()}>Notification settings</Link>
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-10" variant="destructive" disabled={busy || !events.length}
            onSelect={() => setClear(events.map(event => event.id))}>Clear all notifications</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={clear !== null} onOpenChange={open => { if (!open) setClear(null); }}>
        <DialogContent>
          <DialogTitle>Clear notifications?</DialogTitle>
          <DialogDescription>Clear the current activity list. New activity and the records behind the notifications will remain available.</DialogDescription>
          {problem && <p role="alert">{problem}</p>}
          <Button type="button" variant="destructive" disabled={busy} onClick={async () => {
            if (clear && await change("dismiss", clear)) setClear(null);
          }}>Clear notifications</Button>
        </DialogContent>
      </Dialog>
    </div>
    <div className="flex gap-2" aria-label="Filter notifications">
      <Button type="button" size="sm" variant={unread ? "ghost" : "secondary"} aria-pressed={!unread} onClick={() => setUnread(false)}>All</Button>
      <Button type="button" size="sm" variant={unread ? "secondary" : "ghost"} aria-pressed={unread} onClick={() => setUnread(true)}>Unread</Button>
    </div>
    {error && <p role="status" className="text-sm">Recent activity is temporarily unavailable.</p>}
    {problem && clear === null && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{problem}</p>}
    {loading && <p role="status" className="text-sm">Loading activity…</p>}
    {!loading && !shown.length && !error && <p className="text-sm">{unread ? "No unread activity." : "No recent activity."}</p>}
    <ul tabIndex={compact ? 0 : undefined} aria-label="Activity list" className={`divide-y ${compact ? "min-h-0 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]" : ""}`}>
      {shown.slice(0, limit).map(event => {
        const Icon = event.kind === "message" || event.kind === "comment" ? MessageSquare :
          event.kind === "cancelled" || event.kind === "declined" ? XCircle :
          event.kind === "approval" || event.kind === "review" ? ClipboardCheck :
          event.kind === "completed" ? CheckCircle2 : Bell;
        return <li key={event.id} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-start gap-2 py-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"><Icon className="size-4" aria-hidden="true" /></span>
          <Link to={event.href} state={event.kind === "message" || event.floatingChat ? chatEntryState : undefined} className="min-w-0 rounded focus-visible:outline-2" onClick={click => {
            openNotificationChat(event, click);
            if (!event.read && event.kind !== "message") void change("read", [event.id]);
            onNavigate?.(click.defaultPrevented);
          }}>
            <span className="block break-words text-sm font-semibold"><NoticeTitle kind={event.kind} title={event.title} />{!event.read && <span className="sr-only"> (unread)</span>}</span>
            <span className="block break-words text-xs">{event.description}</span>
            <time dateTime={event.at} className="text-xs text-slate-600 dark:text-slate-300">{activityTime(event.at)}</time>
          </Link>
          <span aria-hidden="true" className={`mt-2 size-2 rounded-full ${event.read ? "invisible" : "bg-blue-600"}`} />
          <DropdownMenu modal={false} open={menu === event.id} onOpenChange={open => setMenu(current => open ? event.id : current === event.id ? null : current)}>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={`Actions for ${event.title}`}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" collisionPadding={12} className="w-48" aria-label={`Actions for ${event.title}`}>
              <DropdownMenuItem className="min-h-10" disabled={busy}
                onSelect={() => void change(event.read ? "unread" : "read", [event.id])}>{event.read ? "Mark as unread" : "Mark as read"}</DropdownMenuItem>
              <DropdownMenuItem className="min-h-10" variant="destructive" disabled={busy}
                onSelect={() => void change("dismiss", [event.id])}>Remove notification</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </li>;
      })}
    </ul>
    {!compact && shown.length > limit && <Button variant="outline" onClick={() => setLimit(value => value + 20)}>Load more activity</Button>}
    {compact && <Link to="/notification?section=activity" onClick={() => onNavigate?.()} className="block shrink-0 rounded-lg bg-blue-50 p-2 text-center text-sm font-semibold text-blue-700 hover:underline dark:bg-blue-950/60 dark:text-blue-300">See all notifications</Link>}
  </section>;
}
