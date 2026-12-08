import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { api } from "@/app/lib/api";
import { Button } from "../ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { LoadingContent } from "../PageSkeleton";
import { AdminDate, AdminDetailPanel, AdminPager, AdminStatus, useAdminDetail } from "./AdminUI";
import { StudentAvatarReview } from "./StudentAvatarReview";
import { SuspendStudentDialog } from "./SuspendStudentDialog";
import { SuspensionHistory } from "./SuspensionHistory";

type Activity = { activity: "ONLINE" | "OFFLINE" | "UNAVAILABLE"; lastSeenAt?: string | null };
type Account = Partial<Activity> & {
  id: string; name: string; email: string; role: "USER" | "ADMIN"; createdAt?: string; hasAvatar?: boolean;
  isSuspended: boolean; activeSuspensionId?: string | null; activeSuspension?: { expiresAt: string } | null;
  accountStatus?: string; program?: { code: string; label: string; department?: { name: string } | null } | null;
  yearLevel?: { name: string } | null;
};
type Directory = { users: Account[]; total: number; page: number; pageSize: number; suspensionCreationEnabled?: boolean; presenceAvailable?: boolean };
type Options = { programs: { id: string; label: string; code: string }[]; yearLevels: { id: string; name: string }[] };
const defaults = { search: "", role: "USER", status: "", programId: "", yearLevelId: "", activity: "" };
const statusOf = (user: Account) => user.accountStatus === "Not suspended" ? "Active" : user.accountStatus ?? (user.isSuspended ? "Suspended" : "Active");

const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
function lastSeen(value: string) {
  const elapsed = Date.now() - Date.parse(value);
  if (!Number.isFinite(elapsed)) return "time unavailable";
  const minutes = Math.max(0, Math.floor(elapsed / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return relativeTime.format(-minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return relativeTime.format(-hours, "hour");
  return relativeTime.format(-Math.floor(hours / 24), "day");
}

function ActivityStatus({ value, showLastSeen = false }: { value?: Partial<Activity>; showLastSeen?: boolean }) {
  const state = value?.activity ?? "UNAVAILABLE";
  return <div>
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={state === "ONLINE" ? "size-2 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" : "size-2 shrink-0 rounded-full bg-slate-400"} />
      {state === "ONLINE" ? "Online" : state === "OFFLINE" ? "Offline" : "Unavailable"}
    </span>
    {showLastSeen && value?.lastSeenAt && <p className="admin-record-caption">
      Last seen <time dateTime={value.lastSeenAt}>{lastSeen(value.lastSeenAt)}</time>
    </p>}
  </div>;
}

export function StudentManagement({ refreshKey }: { refreshKey: number }) {
  const [params] = useSearchParams();
  const initialRole = params.get("role") === "ADMIN" ? "ADMIN" : "USER";
  const [filters, setFilters] = useState({ ...defaults, role: initialRole });
  const [page, setPage] = useState(1);
  const [epoch, setEpoch] = useState(0);
  const [data, setData] = useState<Directory>();
  const [activityUpdates, setActivityUpdates] = useState<Record<string, Activity>>({});
  const [activityError, setActivityError] = useState(false);
  const [options, setOptions] = useState<Options>();
  const [optionsError, setOptionsError] = useState(false);
  const [updated, setUpdated] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("profile");
  const detail = useAdminDetail<Account>();
  const user = data?.users.find(row => row.id === detail.selected?.id) ?? detail.selected;
  const detailOpen = !!user;
  const directoryLoaded = !!data;
  const activityIds = [...new Set([...(data?.users ?? []), ...(user ? [user] : [])].filter(row => row.role === "USER").map(row => row.id))].join(",");
  const activityOf = (row: Account): Partial<Activity> | undefined => activityError ? undefined : activityUpdates[row.id] ?? row;

  useEffect(() => { setFilters({ ...defaults, role: initialRole }); setPage(1); }, [initialRole]);

  function filter(key: keyof typeof filters, value: string) {
    setFilters(previous => ({ ...previous, [key]: value, ...(key === "role" ? { programId: "", yearLevelId: "", activity: "" } : {}) }));
    setPage(1);
  }

  function changed(message: string) {
    setNotice(message);
    setEpoch(n => n + 1);
  }

  useEffect(() => {
    const request = new AbortController();
    setOptionsError(false);
    void api<Options>("/admin/user-directory-options", { signal: request.signal }).then(result => {
      if (request.signal.aborted) return;
      if (!Array.isArray(result.programs) || !Array.isArray(result.yearLevels)) throw new Error("Invalid catalog");
      setOptions(result);
    }).catch(() => { if (!request.signal.aborted) setOptionsError(true); });
    return () => request.abort();
  }, [refreshKey]);

  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams({ ...filters, page: String(page), pageSize: "20" });
      void api<Directory>("/admin/users?" + query, { signal: request.signal }).then(result => {
        if (request.signal.aborted) return;
        const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
        if (page > lastPage) { setPage(lastPage); return; }
        setUpdated(new Date().toISOString());
        setData(result);
        setActivityUpdates({});
        setActivityError(false);
      }).catch(problem => { if (!request.signal.aborted) setError(problem.message); })
        .finally(() => { if (!request.signal.aborted) setLoading(false); });
    }, 200);
    return () => { request.abort(); clearTimeout(timer); };
  }, [filters, page, epoch, refreshKey]);

  useEffect(() => {
    if (!directoryLoaded || (!activityIds && !filters.activity) || loading) return;
    const request = new AbortController();
    let busy = false;
    async function refreshPresence() {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        if (activityIds) {
          const query = new URLSearchParams({ ids: activityIds });
          const snapshot = await api<{ presenceAvailable: boolean; activities: Record<string, Activity> }>(
            "/admin/student-presence?" + query, { signal: request.signal });
          if (request.signal.aborted) return;
          if (snapshot.presenceAvailable !== true || !snapshot.activities) {
            setActivityError(true);
            return;
          }
          setActivityUpdates(snapshot.activities);
          setActivityError(false);
          setData(current => current && !current.presenceAvailable ? { ...current, presenceAvailable: true } : current);
        }
        // Keep the trigger mounted while a filtered account is being inspected.
        if (filters.activity && !detailOpen) {
          const search = new URLSearchParams({ ...filters, page: String(page), pageSize: "20" });
          const updated = await api<Directory>("/admin/users?" + search, { signal: request.signal });
          if (request.signal.aborted) return;
          const lastPage = Math.max(1, Math.ceil(updated.total / updated.pageSize));
          if (page > lastPage) setPage(lastPage);
          else setData(updated);
          setActivityError(updated.presenceAvailable !== true);
        }
      } catch {
        if (!request.signal.aborted) setActivityError(true);
      } finally {
        busy = false;
      }
    }
    const timer = window.setInterval(() => { void refreshPresence(); }, 30_000);
    document.addEventListener("visibilitychange", refreshPresence);
    return () => {
      request.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshPresence);
    };
  }, [activityIds, detailOpen, directoryLoaded, filters, loading, page]);

  return <section className="admin-panel space-y-4" aria-label="Account directory">
    <div className="admin-section-heading"><h2>Account directory</h2>{updated && <span className="admin-record-caption">Last updated <AdminDate value={updated} /></span>}</div>
    <div className="admin-filters">
      <label>Search accounts<input type="search" maxLength={100} value={filters.search} onChange={e => filter("search", e.target.value)} /></label>
      <label>Program<select disabled={filters.role === "ADMIN" || !options} value={filters.programId} onChange={e => filter("programId", e.target.value)}>
        <option value="">All programs</option>{options?.programs.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select></label>
      <label>Account status<select value={filters.status} onChange={e => filter("status", e.target.value)}>
        <option value="">All statuses</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option>
      </select></label>
      <label>Activity<select disabled={filters.role === "ADMIN" || !data?.presenceAvailable} value={filters.activity} onChange={e => filter("activity", e.target.value)}>
        <option value="">All activity</option><option value="ONLINE">Online</option><option value="OFFLINE">Offline</option><option value="UNAVAILABLE">Unavailable</option>
      </select></label>
      <Button variant="ghost" onClick={() => { setFilters(defaults); setPage(1); }}>Clear filters</Button>
    </div>
    <details><summary>More filters</summary><div className="admin-filters">
      <label>Account role<select value={filters.role} onChange={e => filter("role", e.target.value)}><option value="USER">STUDENT</option><option value="ADMIN">ADMIN</option><option value="">All roles</option></select></label>
      <label>Year level<select disabled={filters.role === "ADMIN" || !options} value={filters.yearLevelId} onChange={e => filter("yearLevelId", e.target.value)}>
        <option value="">All years</option>{options?.yearLevels.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
      </select></label>
    </div></details>
    {optionsError && <p className="admin-record-caption">Academic filters couldn’t load. Refresh to try again.</p>}
    {data?.suspensionCreationEnabled === false && <p role="status">New suspensions are disabled. Existing restrictions, automatic expiry and history remain active.</p>}
    {error && <div className="admin-error"><p role="alert">{data ? "Showing previously loaded accounts. Refresh failed. " : ""}{error}</p>
      <Button variant="outline" size="sm" className="mt-2" onClick={() => setEpoch(n => n + 1)}>Retry accounts</Button></div>}
    {notice && !user && <p role="status">{notice}</p>}
    {loading && !data && <LoadingContent layout="table" label="Loading accounts..." />}
    {data && <div aria-busy={loading} className="space-y-3">
      {loading && <p className="admin-record-caption" role="status">Updating accounts…</p>}
      {data.users.length > 0 && <div className="admin-scroll" tabIndex={0} aria-label="Scrollable data table">
        <table className="admin-table admin-responsive-table">
          <caption className="sr-only">Registered account directory</caption>
          <thead><tr><th scope="col">Account</th><th scope="col">Program / Year</th><th scope="col">Account status</th><th scope="col">Activity</th><th scope="col">Actions</th></tr></thead>
          <tbody>{data.users.map(row => {
            const missing = row.role === "ADMIN" ? "Not applicable" : "Not provided";
            return <tr key={row.id} data-selected={user?.id === row.id}>
              <td><div className="flex min-w-0 items-center gap-3">
                <StudentAvatarReview student={row} onRemoved={() => changed("Profile picture removed.")} />
                <div className="min-w-0 [overflow-wrap:anywhere]"><strong>{row.name}</strong><p className="admin-record-caption">{row.email}</p>
                  {row.role === "ADMIN" && <p className="admin-record-caption">ADMIN</p>}
                </div>
              </div></td>
              <td data-label="Program / Year"><strong>{row.program?.code ?? missing}</strong>{row.role !== "ADMIN" && <p className="admin-record-caption">{row.yearLevel?.name ?? missing}</p>}</td>
              <td data-label="Account status"><AdminStatus status={statusOf(row)} />
                {row.activeSuspension?.expiresAt && <p className="admin-record-caption">Until <AdminDate value={row.activeSuspension.expiresAt} /></p>}
              </td>
              <td data-label="Activity"><ActivityStatus value={activityOf(row)} showLastSeen={activityOf(row)?.activity === "OFFLINE"} /></td>
              <td><Button size="sm" variant="outline" onClick={e => { setTab("profile"); detail.inspect(row, e.currentTarget); }}>View details<span className="sr-only"> for {row.name}</span></Button></td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
      {(!data.presenceAvailable || activityError) && data.users.length > 0 && <p className="admin-record-caption">Live activity data is unavailable. Account status describes access.</p>}
      {!data.users.length && !error && !loading && <p>No accounts match these filters.</p>}
      <AdminPager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
    </div>}
    <AdminDetailPanel open={!!user} close={detail.close} restoreFocus={detail.restoreFocus} title={user?.name ?? "Account details"}
      description={user?.role === "ADMIN" ? "Administrator account" : "Student details"}>
      {notice && <p role="status">{notice}</p>}
      {user && <Tabs value={tab} onValueChange={setTab}>
        <p className="mb-2 [overflow-wrap:anywhere]">{user.role === "ADMIN" && user.email.endsWith("@knoxite.admin") ? "Admin login ID" : "Email"}: {user.email}</p>
        <TabsList><TabsTrigger value="profile">Profile</TabsTrigger>{user.role === "USER" && <TabsTrigger value="history">Suspension history</TabsTrigger>}</TabsList>
        <TabsContent value="profile" className="space-y-4">
          <section className="admin-panel">
            <h3 className="mb-3 font-semibold">Academic profile</h3>
            <dl className="admin-definition-list">
              <dt>Program</dt><dd>{user.program?.label ?? (user.role === "ADMIN" ? "Not applicable" : "Not provided")}</dd>
              <dt>Year level</dt><dd>{user.yearLevel?.name ?? (user.role === "ADMIN" ? "Not applicable" : "Not provided")}</dd>
              <dt>Department</dt><dd>{user.program?.department?.name ?? (user.role === "ADMIN" ? "Not applicable" : "Not provided")}</dd>
            </dl>
            {user.role === "USER" && <p className="admin-record-caption mt-3">Stored academic profile. Enrollment verification is separate.</p>}
          </section>
          <section className="admin-panel">
            <h3 className="mb-3 font-semibold">Account and activity</h3>
            <dl className="admin-definition-list">
              <dt>Account status</dt><dd><AdminStatus status={statusOf(user)}/></dd>
              {user.activeSuspension?.expiresAt && <><dt>Suspended until</dt><dd><AdminDate value={user.activeSuspension.expiresAt} /></dd></>}
              <dt>Activity</dt><dd><ActivityStatus value={activityOf(user)} showLastSeen /></dd>
              <dt>Joined</dt><dd><AdminDate value={user.createdAt} /></dd>
            </dl>
          </section>
          {user.role === "USER" && statusOf(user) !== "Deleted" &&
            <SuspendStudentDialog student={user} disabled={data?.suspensionCreationEnabled === false || user.isSuspended || !!user.activeSuspensionId}
              onSuspended={changed} />}
        </TabsContent>
        {user.role === "USER" && <TabsContent value="history"><SuspensionHistory key={user.id} student={user} refreshKey={epoch + refreshKey} onClose={detail.close}/></TabsContent>}
      </Tabs>}
    </AdminDetailPanel>
  </section>;
}
