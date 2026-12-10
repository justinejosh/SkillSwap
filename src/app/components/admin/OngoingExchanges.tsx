import { PersonalName } from "@/app/components/PersonalName";
import { FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeftRight, CalendarDays, RefreshCw, Search } from "lucide-react";
import { useNavigationType, useSearchParams } from "react-router";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { PersonAvatar } from "@/app/components/ui/avatar";
import { Button } from "@/app/components/ui/button";
import { Progress } from "@/app/components/ui/progress";
import { api } from "@/app/lib/api";
import { AdminDate, AdminDetailPanel, AdminPager, countLabel, useAdminDetail } from "./AdminUI";

type Participant = { name: string; avatarUrl: string | null; skill: string };
type UpcomingSession = { number: number; startsAt: string; endsAt: string | null };
type Exchange = {
  participants: [Participant, Participant];
  status: "Ongoing";
  agreedAt: string | null;
  sessionCount: number;
  confirmedSessions: number;
  latestConfirmed: { number: number; confirmedAt: string } | null;
  sessions: { number: number; requesterConfirmedAt: string | null; receiverConfirmedAt: string | null }[];
  upcoming: UpcomingSession[];
};
type Directory = { total: number; ongoingTotal: number; page: number; pageSize: number; exchanges: Exchange[] };

function ExchangeDate({ value }: { value: string | null }) {
  return <AdminDate value={value} showTimestampTooltip={false} />;
}

function SessionProgress({ exchange }: { exchange: Exchange }) {
  const { confirmedSessions, sessionCount } = exchange;
  return <div className="min-w-0 space-y-2">
    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm">
      <span className="text-[var(--admin-muted)]">Session progress</span>
      <strong className="tabular-nums">{confirmedSessions} of {sessionCount}</strong>
    </div>
    {sessionCount > 0 && <Progress aria-label="Sessions confirmed by both students" value={confirmedSessions / sessionCount * 100}
      getValueLabel={() => `${confirmedSessions} of ${sessionCount} sessions`} className="motion-reduce:[&>div]:transition-none" />}
  </div>;
}

function SessionDate({ value }: { value: UpcomingSession }) {
  return <><strong>Session {value.number}</strong><span className="block"><ExchangeDate value={value.startsAt} /></span></>;
}

function ExchangeDetails({ exchange }: { exchange: Exchange }) {
  return <div className="min-w-0 space-y-5 text-sm">
    <dl className="grid gap-3 rounded-xl bg-[var(--admin-soft)] p-3 sm:grid-cols-2">
      {exchange.participants.map((participant, index) => <div key={index} className="min-w-0 [overflow-wrap:anywhere]">
        <dt className="font-semibold"><PersonalName>{participant.name}</PersonalName> offers</dt><dd>{participant.skill}</dd>
      </div>)}
      <div className="sm:col-span-2">
        <dt className="text-[var(--admin-muted)]">Agreement confirmed</dt>
        <dd><ExchangeDate value={exchange.agreedAt} /></dd>
      </div>
    </dl>
    <SessionProgress exchange={exchange} />
    <section aria-labelledby="ongoing-confirmations">
      <h3 id="ongoing-confirmations" className="font-semibold">Recorded confirmations</h3>
      {exchange.sessions.length ? <ul className="divide-y divide-[var(--admin-line)]">
        {exchange.sessions.map(session => <li key={session.number} className="space-y-1 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <strong>Session {session.number}</strong>
            <span className="text-xs text-[var(--admin-muted)]">
              {session.requesterConfirmedAt && session.receiverConfirmedAt ? "Both students confirmed" : "One student confirmed"}
            </span>
          </div>
          {[session.requesterConfirmedAt, session.receiverConfirmedAt].map((date, i) => <p key={i} className="text-xs [overflow-wrap:anywhere]">
            <strong><PersonalName>{exchange.participants[i].name}</PersonalName></strong>{date ? <> · <ExchangeDate value={date} /></> : " · Confirmation pending"}
          </p>)}
        </li>)}
      </ul> : <p className="mt-1 text-[var(--admin-muted)]">No session confirmations recorded.</p>}
    </section>
    <section aria-labelledby="ongoing-schedule">
      <h3 id="ongoing-schedule" className="font-semibold">Upcoming schedule</h3>
      {exchange.upcoming.length ? <ul className="divide-y divide-[var(--admin-line)]">
        {exchange.upcoming.map(session => <li key={session.number} className="py-2">
          <SessionDate value={session} />
          {session.endsAt && <p className="text-[var(--admin-muted)]">Ends <ExchangeDate value={session.endsAt} /></p>}
        </li>)}
      </ul> : <p className="mt-1 text-[var(--admin-muted)]">No upcoming schedule recorded.</p>}
    </section>
  </div>;
}

export function OngoingExchanges() {
  const [params, setParams] = useSearchParams();
  const navigationType = useNavigationType();
  const search = params.get("q")?.trim().slice(0, 100) ?? "";
  const page = Math.max(1, Math.min(100000, Number.parseInt(params.get("page") || "", 10) || 1));
  const searchField = useRef<HTMLInputElement>(null);
  const initialSearch = useRef(search);
  const [hasDraft, setHasDraft] = useState(Boolean(search));
  const [refresh, setRefresh] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; data: Directory }>();
  const [failure, setFailure] = useState<{ key: string }>();
  const [pending, setPending] = useState(true);
  const detail = useAdminDetail<Exchange>();
  const key = JSON.stringify([page, search]);
  const data = loaded?.key === key ? loaded.data : undefined;
  const failed = failure?.key === key;

  // Restore the field on history navigation. Local URL updates must preserve ongoing edits.
  useLayoutEffect(() => {
    if (navigationType !== "POP" || !searchField.current) return;
    searchField.current.value = search;
    setHasDraft(Boolean(search));
  }, [navigationType, search]);

  useEffect(() => {
    const request = new AbortController();
    const deadline = window.setTimeout(() => request.abort(), 15000);
    let current = true;
    setPending(true);
    setFailure(undefined);
    const query = new URLSearchParams({ page: String(page), search });
    void api<Directory>(`/admin/ongoing-exchanges?${query}`, { signal: request.signal })
      .then(result => { if (current) setLoaded({ key, data: result }); })
      .catch(() => { if (current) setFailure({ key }); })
      .finally(() => {
        window.clearTimeout(deadline);
        if (current) setPending(false);
      });
    return () => { current = false; window.clearTimeout(deadline); request.abort(); };
  }, [page, search, key, refresh]);

  function apply(nextSearch: string, nextPage = 1) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (nextSearch) next.set("q", nextSearch); else next.delete("q");
      if (nextPage > 1) next.set("page", String(nextPage)); else next.delete("page");
      return next;
    }, { replace: true, preventScrollReset: true });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const field = searchField.current;
    if (!field) return;
    const term = field.value.trim();
    field.value = term;
    setHasDraft(Boolean(term));
    apply(term);
  }

  function clearSearch() {
    if (searchField.current) {
      searchField.current.value = "";
      searchField.current.focus();
    }
    setHasDraft(false);
    apply("");
  }

  return <section className="admin-ongoing min-w-0 space-y-4" aria-label="Ongoing exchange directory">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5">
      <output className="font-semibold tabular-nums">
        {data && `${countLabel(data.ongoingTotal)} ongoing ${data.ongoingTotal === 1 ? "exchange" : "exchanges"}`}
      </output>
      <Button variant="outline" className="min-h-11" onClick={() => setRefresh(value => value + 1)} disabled={pending}>
        <RefreshCw aria-hidden="true" />Refresh
      </Button>
      <p className="col-span-full text-sm text-[var(--admin-muted)]">Confirmed agreements that are still open. Schedules show planned times, and progress requires both students’ confirmations.</p>
    </div>
    <form onSubmit={submit} className="admin-exchange-search" role="search" aria-label="Search ongoing exchanges">
      <label className="min-w-0 text-sm font-medium text-[var(--admin-muted)]">Participant or skill
        <input ref={searchField} type="search" defaultValue={initialSearch.current} onChange={event => setHasDraft(Boolean(event.target.value))} maxLength={100} />
      </label>
      <Button type="submit" variant="outline" className="min-h-11"><Search aria-hidden="true" />Search</Button>
      {(search || hasDraft) && <Button type="button" variant="ghost" className="col-span-full min-h-11 justify-self-start" onClick={clearSearch}>Clear search</Button>}
    </form>
    {failed && <div role="alert" className="admin-panel flex flex-wrap items-center justify-between gap-3">
      <p className="admin-error">{data ? "Refresh failed. Showing the last loaded exchanges." : "Couldn’t load ongoing exchanges."}</p>
      <Button variant="outline" className="min-h-11" onClick={() => setRefresh(value => value + 1)}>Retry</Button>
    </div>}
    {!data && !failed && <LoadingContent layout="admin-exchanges" label="Loading ongoing exchanges..." />}
    {data && !data.total && <div className="admin-panel space-y-1">
      <h2>{search ? "No matching exchanges" : "No ongoing exchanges"}</h2>
      <p className="text-sm text-[var(--admin-muted)]">{search ? "Try another participant name or skill." : "Confirmed exchanges appear here until they conclude."}</p>
    </div>}
    {data && data.total > 0 && <>
      <ul className="space-y-3" aria-label="Confirmed ongoing exchanges">
        {data.exchanges.map((exchange, index) => {
          const [requester, receiver] = exchange.participants;
          const name = `${requester.name} & ${receiver.name}`;
          return <li key={index} className="admin-panel admin-exchange-grid">
            <div className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
              <div className="flex items-center gap-1.5">
                <PersonAvatar name={requester.name} src={requester.avatarUrl} className="size-8 shrink-0" />
                <ArrowLeftRight className="size-4 shrink-0 text-[var(--admin-muted)]" aria-hidden="true" />
                <PersonAvatar name={receiver.name} src={receiver.avatarUrl} className="size-8 shrink-0" />
                <span className="ml-2 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-900 dark:bg-blue-950 dark:text-blue-200">{exchange.status}</span>
              </div>
              <h2 className="!text-base"><PersonalName>{name}</PersonalName></h2>
              <p className="text-sm text-[var(--admin-muted)]">{requester.skill} <span aria-hidden="true">↔</span><span className="sr-only"> exchanged for </span> {receiver.skill}</p>
            </div>
            <div className="space-y-2">
              <SessionProgress exchange={exchange} />
              {exchange.latestConfirmed ? <p className="text-xs text-[var(--admin-muted)]">
                Latest confirmed · Session {exchange.latestConfirmed.number} · <ExchangeDate value={exchange.latestConfirmed.confirmedAt} />
              </p> : <p className="text-xs text-[var(--admin-muted)]">No sessions confirmed by both students yet</p>}
            </div>
            <dl className="space-y-2 border-t border-[var(--admin-line)] pt-3 text-xs sm:border-0 sm:pt-0">
              <div>
                <dt className="text-[var(--admin-muted)]">Agreement confirmed</dt>
                <dd><ExchangeDate value={exchange.agreedAt} /></dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-[var(--admin-muted)]"><CalendarDays className="size-3.5" aria-hidden="true" />Next scheduled</dt>
                <dd>{exchange.upcoming[0] ? <SessionDate value={exchange.upcoming[0]} /> : "Not scheduled"}</dd>
              </div>
            </dl>
            <Button variant="outline" className="min-h-11 justify-self-end whitespace-normal"
              aria-label={`View details for ${name}`} onClick={event => detail.inspect(exchange, event.currentTarget)}>View details</Button>
          </li>;
        })}
      </ul>
      <AdminPager page={data.page} pageSize={data.pageSize} total={data.total} onPage={next => apply(search, next)} />
    </>}
    <AdminDetailPanel compact open={!!detail.selected} close={detail.close} restoreFocus={detail.restoreFocus}
      title={detail.selected ? <PersonalName>{detail.selected.participants.map(person => person.name).join(" & ")}</PersonalName> : "Exchange details"}
      description="Ongoing exchange · Agreement, session confirmations and schedule">
      {detail.selected && <ExchangeDetails exchange={detail.selected} />}
    </AdminDetailPanel>
  </section>;
}
