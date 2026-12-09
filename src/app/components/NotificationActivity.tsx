import { useChatEntryState } from "@/app/lib/chatNavigation";
import { Bell, CheckCircle2, ClipboardCheck, MessageSquare, MoreHorizontal, XCircle } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useStudentNotices } from "./StudentNotifications";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
export function activityTime(at: string) {
  const minutes = Math.floor((Date.now() - Date.parse(at)) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), "hour");
  if (minutes < 10080) return relative.format(-Math.floor(minutes / 1440), "day");
  return new Date(at).toLocaleDateString();
}

export function NotificationActivity({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const chatEntryState = useChatEntryState();
  const { events, error, loading, manage } = useStudentNotices();
  const [unread, setUnread] = useState(false);
  const [limit, setLimit] = useState(compact ? 8 : 20);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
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
      <details className="relative">
        <summary className="flex size-9 cursor-pointer list-none items-center justify-center rounded-lg focus-visible:outline-2" aria-label="Notification actions"><MoreHorizontal className="size-5" /></summary>
        <div className="absolute right-0 z-20 grid w-48 gap-1 rounded-xl border bg-white p-2 text-sm shadow-md dark:bg-slate-900">
          <Button size="sm" variant="ghost" disabled={busy || !events.some(event => !event.read)} onClick={() => void change("read", events.filter(event => !event.read).map(event => event.id))}>Mark all as read</Button>
          <Link className="rounded px-2 py-1.5 text-center hover:bg-slate-100 dark:hover:bg-slate-800" to="/security#notification-settings" onClick={onNavigate}>Notification settings</Link>
          <Dialog open={clear !== null} onOpenChange={open => setClear(open ? events.map(event => event.id) : null)}>
            <DialogTrigger asChild><Button size="sm" variant="ghost" disabled={busy || !events.length}>Clear all notifications</Button></DialogTrigger>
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
      </details>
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
          <Link to={event.href} state={event.kind === "message" ? chatEntryState : undefined} className="min-w-0 flex-1 rounded focus-visible:outline-2" onClick={() => {
            if (!event.read && event.kind !== "message") void change("read", [event.id]);
            onNavigate?.();
          }}>
            <span className="block break-words text-sm font-semibold">{event.title}{!event.read && <span className="sr-only"> (unread)</span>}</span>
            <span className="block break-words text-xs">{event.description}</span>
            <time dateTime={event.at} className="text-xs text-slate-600 dark:text-slate-300">{activityTime(event.at)}</time>
          </Link>
          <span aria-hidden="true" className={`mt-2 size-2 rounded-full ${event.read ? "invisible" : "bg-blue-600"}`} />
          <details className="contents">
            <summary aria-label={`Actions for ${event.title}`} className="grid size-8 cursor-pointer list-none place-items-center rounded focus-visible:outline-2"><MoreHorizontal className="size-4" /></summary>
            <div className="col-span-full flex flex-wrap justify-end gap-1 rounded-lg bg-slate-50 p-1 dark:bg-slate-800">
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void change(event.read ? "unread" : "read", [event.id])}>{event.read ? "Mark as unread" : "Mark as read"}</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void change("dismiss", [event.id])}>Delete notification</Button>
            </div>
          </details>
        </li>;
      })}
    </ul>
    {!compact && shown.length > limit && <Button variant="outline" onClick={() => setLimit(value => value + 20)}>Load more activity</Button>}
    {compact && <Link to="/notification?section=activity" onClick={onNavigate} className="block shrink-0 rounded-lg bg-blue-50 p-2 text-center text-sm font-semibold text-blue-700 hover:underline dark:bg-blue-950/60 dark:text-blue-300">See all notifications</Link>}
  </section>;
}
