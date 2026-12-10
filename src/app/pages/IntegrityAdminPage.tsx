import { PersonalName } from "@/app/components/PersonalName";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { AdminDate, AdminDetailPanel, AdminStatus, AuditDetails, countLabel, useAdminDetail } from "@/app/components/admin/AdminUI";
import { AdminShell } from "@/app/components/admin/AdminShell";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { api } from "@/app/lib/api";
import { Button } from "@/app/components/ui/button";

type Evidence = {
  concludedExchanges?: number; completedExchanges?: number; reciprocalFiveStarExchanges?: number;
  fastestGapMs?: number; medianGapMs?: number; firstCompletedAt?: string; lastCompletedAt?: string;
  exchangeIdsDigest?: string; signals?: string[];
};

function duration(milliseconds: unknown) {
  if (typeof milliseconds !== "number" || !Number.isFinite(milliseconds) || milliseconds < 0) return "Not available";
  const minutes = Math.floor(milliseconds / 60_000);
  if (!minutes) return "Less than a minute";
  const units = [[Math.floor(minutes / 1440), "day"], [Math.floor(minutes / 60) % 24, "hour"], [minutes % 60, "minute"]] as const;
  return units.filter(([count]) => count > 0).map(([count, unit]) => count + " " + unit + (count === 1 ? "" : "s")).join(", ");
}

function EvidenceSummary({ record }: { record: Evidence }) {
  const counts = [
    ["Concluded exchanges", record.concludedExchanges],
    ["Completed exchanges", record.completedExchanges],
    ["Mutual five-star reviews", record.reciprocalFiveStarExchanges],
  ] as const;
  return <div className="space-y-4">
    <dl className="grid gap-2 sm:grid-cols-3">
      {counts.map(([label, value]) => <div key={label} className="rounded-lg bg-[var(--admin-soft)] p-3">
        <dt className="admin-record-caption">{label}</dt><dd className="text-lg font-bold">{countLabel(value)}</dd>
      </div>)}
    </dl>
    <section className="space-y-2">
      <h4 className="font-semibold">Exchange patterns</h4>
      {Array.isArray(record.signals) && record.signals.length > 0 && <ul className="list-disc pl-5 text-sm">
        {record.signals.includes("REPEATED_PARTNER") && <li>Repeated exchanges with the same partner</li>}
        {record.signals.includes("REPEATED_RECIPROCAL_FIVE_STAR") && <li>Repeated mutual five-star reviews</li>}
      </ul>}
      <dl className="admin-definition-list">
        <dt>Shortest interval</dt><dd>{duration(record.fastestGapMs)}</dd>
        <dt>Median interval</dt><dd>{duration(record.medianGapMs)}</dd>
        <dt>First completion</dt><dd><AdminDate value={record.firstCompletedAt} /></dd>
        <dt>Latest completion</dt><dd><AdminDate value={record.lastCompletedAt} /></dd>
      </dl>
    </section>
  </div>;
}

export default function IntegrityAdminPage() {
  const evidence = useAdminDetail<string>();
  const caseLink = useRef<string | null>(null);
  const mutation = useRef(false);
  const [revealedCase, setRevealedCase] = useState<string>();
  const [data, setData] = useState<any>({ signals: [], users: [] });
  const [reviews, setReviews] = useState<any[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading,setLoading]=useState(true),[search,setSearch]=useState(""),[status,setStatus]=useState("");
  async function load() {
    setLoading(true);
    try {const [signals,cases]=await Promise.all([api("/admin/integrity/signals"),api<any[]>("/admin/integrity/reviews")]);setData(signals);setReviews(cases);setError("");}
    finally {setLoading(false);}
  }
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);
  async function act<T>(work: () => Promise<T>, afterSave?: (value: T) => void) {
    if (mutation.current) return;
    mutation.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await work();
      await load();
      afterSave?.(saved);
      setNotice(
        "Review saved. No account, exchange history, scoring validation flag, or assessment tier was changed.",
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  const participantNames = (ids: string[], recorded?: (string | null)[]) =>
    ids.map((id, index) => recorded?.[index] ?? data.users.find((u: any) => u.id === id)?.name);
  const names = (ids: string[], recorded?: (string | null)[]) =>
    participantNames(ids, recorded).map(name => name ?? "Student name unavailable").join(" and ");
  const displayedNames = (ids: string[], recorded?: (string | null)[]) =>
    participantNames(ids, recorded).map((name, index) =>
      <span key={ids[index]}>{index > 0 && " and "}{name ? <PersonalName>{name}</PersonalName> : "Student name unavailable"}</span>);
  const signal = data.signals.find((row: any) => JSON.stringify(row.userIds) === evidence.selected);
  const pending = reviews.find(review => review.status === "PENDING" && JSON.stringify(review.details?.userIds) === evidence.selected);
  function switchToCase(id: string) {
    caseLink.current = id;
    setRevealedCase(id);
    evidence.close();
  }
  function restoreAfterEvidence(event: Event) {
    const target = caseLink.current && document.getElementById("integrity-case-" + caseLink.current);
    caseLink.current = null;
    if (!target) { evidence.restoreFocus(event); return; }
    event.preventDefault();
    target.focus();
  }
  return (
    <AdminShell title="Integrity Review">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Repeated-partner evidence review</h2><Button variant="outline" disabled={loading||busy} onClick={()=>void load().catch(e=>setError(e.message))}>Refresh</Button></div>
        <p className="text-sm">
          Repeated exchanges and mutual five-star reviews can be legitimate.
          These signals support human review and are not findings of misconduct.
          Timing values are observations; no speed threshold or automatic
          penalty is applied. Only eligible validated outcomes contribute to
          these summaries.
        </p>
        {error && (
          <p role="alert" className="rounded border border-red-400 p-3">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded border p-3">
            {notice}
          </p>
        )}
        <div className="admin-filters"><label>Search student pairs<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label><label>Review case status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option><option value="PENDING">Pending review</option><option value="RESOLVED">Resolved</option><option value="DISMISSED">Dismissed</option></select></label></div>
        {loading&&<LoadingContent layout="table" label="Loading integrity evidence..." />}
        <section className="space-y-4" aria-label="Exchange patterns">
          <h2 className="text-xl font-semibold">Exchange patterns</h2>
          {!loading && !error && !data.signals.length && (
            <p>No repeated-partner signals are available.</p>
          )}
          {data.signals.filter((signal:any)=>names(signal.userIds).toLowerCase().includes(search.toLowerCase())).map((signal: any) => {
            const key = JSON.stringify(signal.userIds);
            return (
              <article
                key={key}
                className="admin-panel space-y-3"
              >
                <h3 className="font-semibold">{displayedNames(signal.userIds)}</h3>
                <p className="text-sm">
                  {signal.completedExchanges} completed exchanges;{" "}
                  {signal.reciprocalFiveStarExchanges} with reciprocal five-star
                  reviews.
                </p>
                <Button variant="outline" size="sm" onClick={event=>evidence.inspect(key,event.currentTarget)}>View evidence</Button>
              </article>
            );
          })}
        </section>
        <AdminDetailPanel open={!!signal} close={evidence.close} restoreFocus={restoreAfterEvidence} title="Observed evidence" description={signal ? displayedNames(signal.userIds) : "Exchange timing and review context"}>
          {error && <p className="admin-error" role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          {signal && <div className="space-y-3">
                <h3 className="font-semibold">Current observations</h3>
                <EvidenceSummary record={signal} />
                {pending ? <Button onClick={() => switchToCase(pending.id)}>View open review</Button> :
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act(() => api<{ id: string }>("/admin/integrity/reviews", {
                        method: "POST",
                        body: JSON.stringify({
                          userIds: signal.userIds,
                          notes: notes[evidence.selected!] ?? "",
                        }),
                      }), review => switchToCase(review.id));
                  }}
                >
                  <label className="block text-sm">
                    Review notes
                    <textarea
                      required
                      maxLength={3000}
                      value={notes[evidence.selected!] ?? ""}
                      onChange={(e) =>
                        setNotes((n) => ({ ...n, [evidence.selected!]: e.target.value }))
                      }
                      className="mt-1 w-full rounded border p-2 dark:bg-slate-800"
                    />
                  </label>
                  <Button disabled={busy}>Start review</Button>
                </form>}
              </div>}
        </AdminDetailPanel>
        <section className="space-y-4" aria-label="Review history">
          <h2 className="text-xl font-semibold">Review history</h2>
          {!loading&&!error&&!reviews.length&&<p>No private review cases.</p>}
          {reviews.filter(review=>review.id === revealedCase || ((!status||review.status===status)&&(!review.details||names(review.details.userIds, review.details.participants).toLowerCase().includes(search.toLowerCase())))).map((review) => (
            <article
              key={review.id}
              id={"integrity-case-" + review.id}
              tabIndex={-1}
              className="admin-panel space-y-3"
            >
              <h3 className="font-semibold">
                {review.details
                  ? displayedNames(review.details.userIds, review.details.participants)
                  : "Review record"}{" "}
                · <AdminStatus status={review.status}/>
              </h3>
              {review.details?.evidence && <section className="space-y-2"><h4 className="font-semibold">Evidence recorded when the review opened</h4>
                <EvidenceSummary record={review.details.evidence} />
              </section>}
              {!!review.details?.events.length && <ol aria-label="Case timeline" className="space-y-3 border-l border-[var(--admin-line)] pl-4">
              {review.details.events.map((event: any, index: number) => (
                <li key={index} className="space-y-1 text-sm [overflow-wrap:anywhere]">
                  <p><strong>{({ OPENED: "Review opened", FOLLOW_UP: "Follow-up recorded", NO_ACTION: "Closed with no action", REVIEWED: "Closed after review" } as Record<string, string>)[event.action] ?? "Review event"}</strong> · {event.administratorName ? <PersonalName>{event.administratorName}</PersonalName> : "Administrator name unavailable"}</p>
                  <p className="admin-record-caption"><AdminDate value={event.at}/></p>
                  {event.notes && <p className="whitespace-pre-wrap">{event.notes}</p>}
                </li>
              ))}</ol>}
              <AuditDetails references={[{label:"Review ID",value:review.id},{label:"Evidence digest",value:review.details?.evidence?.exchangeIdsDigest},...(review.details?.events ?? []).map((event:any,index:number) =>
                ({label:`Administrator ID for event ${index+1}`,value:event.administratorId}))]} />
              {review.status === "PENDING" && review.details && (
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    void act(() =>
                      api(`/admin/integrity/reviews/${review.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({
                          revision: review.details.revision,
                          disposition: form.get("disposition"),
                          notes: form.get("notes"),
                        }),
                      }),
                    );
                  }}
                >
                  <label className="block text-sm">
                    Review outcome
                    <select
                    aria-label="Review outcome"
                      name="disposition"
                      className="ml-2 rounded border p-2 dark:bg-slate-800"
                    >
                      <option value="FOLLOW_UP">Keep open for follow-up</option>
                      <option value="NO_ACTION">Close with no action</option>
                      <option value="REVIEWED">Close after review</option>
                    </select>
                  </label>
                  <label className="block text-sm">
                    Review notes
                    <textarea
                      required
                      name="notes"
                      maxLength={3000}
                      className="mt-1 w-full rounded border p-2 dark:bg-slate-800"
                    />
                  </label>
                  <Button disabled={busy}>Save review outcome</Button>
                </form>
              )}
            </article>
          ))}
        </section>
      </div>
    </AdminShell>
  );
}
