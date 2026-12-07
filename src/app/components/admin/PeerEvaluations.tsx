import { useEffect, useId, useState } from "react";
import { Star } from "lucide-react";
import { api } from "@/app/lib/api";
import { LoadingContent } from "../PageSkeleton";
import { Button } from "../ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { AdminDate, AdminDetailPanel, AdminPager, AdminStatus, useAdminDetail } from "./AdminUI";

interface Evaluation {
  id: string; rating: number; comment: string | null; createdAt: string; isValidated: boolean; countedInOverview: boolean;
  reviewer: { name: string }; reviewee: { name: string };
  swap: { id: string; status: string; offeredSkill: { name: string }; wantedSkill: { name: string } };
}
interface Results { total: number; page: number; pageSize: number; validation: string; reviews: Evaluation[] }

export function PeerEvaluations({ refreshKey }: { refreshKey: number }) {
  const [filters, setFilters] = useState({ search: "", rating: "", validation: "COUNTED", sort: "newest" });
  const [page, setPage] = useState(1), [retry, setRetry] = useState(0), [data, setData] = useState<Results | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const id = useId();
  const detail = useAdminDetail<Evaluation>();
  const review = detail.selected;
  function filter(key: keyof typeof filters, value: string) { setFilters(old => ({ ...old, [key]: value })); setPage(1); }
  useEffect(() => {
    let live = true; setLoading(true); setError("");
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams({ page: String(page), pageSize: "20", validation: filters.validation, sort: filters.sort });
      if (filters.search.trim()) query.set("search", filters.search.trim()); if (filters.rating) query.set("rating", filters.rating);
      void api<Results>(`/admin/peer-evaluations?${query}`).then(result => { if (live) setData(result); }).catch(e => { if (live) setError(e instanceof Error ? e.message : "Unable to load student evaluations."); }).finally(() => { if (live) setLoading(false); });
    }, 200); // Debounce typing/filter changes, not an artificial content delay.
    return () => { live = false; window.clearTimeout(timer); };
  }, [filters, page, retry, refreshKey]);
  const control = "grid min-w-0 flex-1 basis-36 gap-2";
  return <section className="admin-panel space-y-4" aria-label="Student evaluation directory">
    <h2 className="text-lg font-semibold">Student feedback</h2>
    <details><summary>What counts as a validated evaluation</summary><p className="text-sm text-slate-600 dark:text-slate-300">The Overview count includes validated evaluations on completed, integrity-verified exchanges. These are review submissions, not unique students. Evaluations are read-only.</p></details>
    <div className="admin-filters">
      <div className={control}><label htmlFor={`${id}-search`}>Search student names</label><input id={`${id}-search`} type="search" maxLength={100} value={filters.search} onChange={e => filter("search", e.target.value)} /></div>
      <div className={control}><label htmlFor={`${id}-rating`}>Rating</label><select id={`${id}-rating`} value={filters.rating} onChange={e => filter("rating", e.target.value)}><option value="">All ratings</option>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}</select></div>
      <div className={control}><label htmlFor={`${id}-validation`}>Validation status</label><select id={`${id}-validation`} value={filters.validation} onChange={e => filter("validation", e.target.value)}><option value="COUNTED">Included in Overview</option><option value="VALIDATED">Validated — all exchanges</option><option value="UNVALIDATED">Not validated</option><option value="ALL">All evaluations</option></select></div>
      <div className={control}><label htmlFor={`${id}-sort`}>Order evaluations</label><select id={`${id}-sort`} value={filters.sort} onChange={e => filter("sort", e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div>
    </div>
    {filters.validation !== "COUNTED" && <p className="text-sm text-slate-600 dark:text-slate-300">This view may include evaluations outside the Overview count. Each record shows its stored validation status.</p>}
    {loading && !data ? <LoadingContent layout="table" label="Loading student evaluations..." /> : error ? <div className="space-y-3"><p role="alert" className="admin-error">{error}</p><Button variant="outline" size="sm" onClick={() => setRetry(n => n + 1)}>Retry evaluations</Button></div> : null}
    {data && <>
      {loading && <p className="admin-record-caption">Updating evaluations…</p>}<p role="status" className="text-sm text-slate-600 dark:text-slate-300">Showing {data.reviews.length} of {data.total} matching evaluations.</p>
      {!data.reviews.length ? <p>No student evaluations match this view.</p> : <div className="admin-scroll" tabIndex={0} aria-label="Scrollable student evaluations"><table className="admin-table admin-responsive-table"><caption className="sr-only">Student evaluations</caption><thead><tr><th scope="col">Reviewer / Reviewed student</th><th scope="col">Rating</th><th scope="col">Feedback</th><th scope="col">Submitted</th><th scope="col">Validation</th><th scope="col">Action</th></tr></thead><tbody>{data.reviews.map(review => <tr key={review.id} data-selected={review.id===detail.selected?.id}>
        <td className="min-w-32 [overflow-wrap:anywhere]"><strong>{review.reviewer.name}</strong><p className="admin-record-caption">Reviewed: {review.reviewee.name}</p></td>
        <td data-label="Rating" className="admin-evaluation-cell">{Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5 ? <span className="inline-flex items-center gap-1.5 whitespace-nowrap" aria-label={`${review.rating} out of 5 stars`}><Star className="size-4 fill-amber-500 text-amber-700 dark:text-amber-300" aria-hidden="true" />{review.rating} / 5</span> : <span>Stored rating {review.rating} (outside 1–5)</span>}</td>
        <td data-label="Feedback"><p className="line-clamp-2 max-w-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{review.comment?.trim() || "No written feedback."}</p></td>
        <td data-label="Submitted"><AdminDate value={review.createdAt} /></td><td data-label="Validation" className="admin-evaluation-cell"><AdminStatus plain indicator={review.isValidated ? "check" : "dot"} status={review.isValidated ? "Validated" : "Not validated"} />{!review.countedInOverview && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">Excluded from Overview</p>}</td>
        <td><Button size="sm" variant="outline" onClick={event=>detail.inspect(review,event.currentTarget)}>View details<span className="sr-only"> for {review.reviewer.name}</span></Button></td>
      </tr>)}</tbody></table></div>}
      <AdminPager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
    </>}
    <AdminDetailPanel open={!!review} close={detail.close} restoreFocus={detail.restoreFocus} title="Evaluation details" description="Read the feedback and exchange context.">
      {review && <div className="space-y-3"><p><strong>{review.reviewer.name}</strong> reviewed <strong>{review.reviewee.name}</strong></p><p>Rating: {review.rating} / 5 · <AdminDate value={review.createdAt} /></p><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{review.comment?.trim() || "No written feedback."}</p><div className="admin-panel space-y-2"><h3>Skill exchange</h3><p className="break-words">{review.swap.offeredSkill.name} ⇄ {review.swap.wantedSkill.name}</p><Popover><PopoverTrigger asChild><button type="button" className="admin-minimal-action mt-1 text-left text-xs text-slate-600 underline-offset-2 hover:underline dark:text-slate-300" aria-label={`View full exchange ID ${review.swap.id.slice(0, 8)}`}>Exchange {review.swap.id.slice(0, 8)}</button></PopoverTrigger><PopoverContent aria-label="Full exchange ID" className="admin-id-popover w-72 max-w-[calc(100vw-2rem)] text-sm data-[state=open]:animate-none data-[state=closed]:animate-none"><p className="font-medium">Full exchange ID</p><p className="mt-1 select-text break-all font-mono text-xs">{review.swap.id}</p></PopoverContent></Popover><p className="mt-1 text-xs capitalize text-slate-600 dark:text-slate-300">{review.swap.status.replaceAll("_", " ").toLowerCase()}</p></div></div>}
    </AdminDetailPanel>
  </section>;
}
