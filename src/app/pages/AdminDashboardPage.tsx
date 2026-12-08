import { PeerEvaluations } from "@/app/components/admin/PeerEvaluations";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { adminDashboardSections, resolveSection } from "@/app/lib/loadingRoutes";
import { Users, ArrowLeftRight, CircleCheck, MessageSquareText, RefreshCw, Info, ArrowUpRight, ChartNoAxesCombined, UserCog, Flag } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "@/app/lib/api";
import { Button } from "@/app/components/ui/button";
import { AdminShell } from "@/app/components/admin/AdminShell";
import { OngoingExchanges } from "@/app/components/admin/OngoingExchanges";
import { AdminAnalytics } from "@/app/components/admin/AdminAnalytics";
import { StudentManagement } from "@/app/components/admin/StudentManagement";
import { ForumModeration, LeaderboardAudit } from "@/app/components/admin/AdminWorkspaces";
import { AdminDate, AdminDetailPanel, countLabel, useAdminDetail } from "@/app/components/admin/AdminUI";

export default function AdminDashboardPage() {
  const [params] = useSearchParams();
  const section = resolveSection(params, adminDashboardSections, "overview");
  const titles:Record<string,string>={overview:"Overview",ongoing:"Ongoing Exchanges",evaluations:"Student Evaluations",analytics:"Analytics & Trends",students:"Student Management",forum:"Forum Moderation",leaderboard:"Leaderboard Audit"};
  const [data,setData]=useState<any>(null),[dashboard,setDashboard]=useState<any>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[refresh,setRefresh]=useState(0);
  const [scopeError,setScopeError]=useState(false),[updated,setUpdated]=useState<string>();
  const [registrationsError, setRegistrationsError] = useState(false);
  const definitions = useAdminDetail<string>();
  useEffect(()=>{let live=true;setError("");if(!["overview","analytics"].includes(section)){setLoading(false);return;}
    setLoading(true);
    void Promise.allSettled([api("/analytics"), section==="overview"?api("/admin/dashboard-data"):Promise.resolve(null)]).then(([analytics,scope])=>{
      if(!live)return;
      if(analytics.status==="fulfilled"){setData(analytics.value);setUpdated(new Date().toISOString());}
      else setError(analytics.reason instanceof Error ? analytics.reason.message : "Couldn’t load analytics.");
      if(section==="overview"){
        const result = scope.status === "fulfilled" ? scope.value : null;
        setScopeError(typeof result?.stats?.totalUsers !== "number" || typeof result?.stats?.reportedIssues !== "number");
        setRegistrationsError(!Array.isArray(result?.recentUsers));
        if (result) setDashboard((previous: any) => ({
          recentUsers: Array.isArray(result.recentUsers) ? result.recentUsers : previous?.recentUsers,
          stats: {
            totalUsers: result.stats?.totalUsers ?? previous?.stats?.totalUsers,
            reportedIssues: result.stats?.reportedIssues ?? previous?.stats?.reportedIssues,
          },
        }));
      }
      setLoading(false);
    });
    return()=>{live=false;};
  },[section,refresh]);
  const cards=[{title:"Registered Students",icon:Users,summary:"Includes suspended students.",value:data?.systemHealth?.totalUsers,description:"Registered STUDENT accounts, including suspended accounts; administrators excluded."},{title:"Ongoing swaps",icon:ArrowLeftRight,summary:"Confirmed exchanges.",value:data?.swapMetrics?.activeSwaps,description:"Confirmed exchanges that are still open. This counts agreements, regardless of whether a session is scheduled."},{title:"Completed Swaps",icon:CircleCheck,summary:"Validated outcomes.",value:data?.swapMetrics?.completedSwaps,description:"Validated completed outcomes using the existing exchange-integrity gate."},{title:"Student Evaluations",icon:MessageSquareText,summary:"Validated review submissions.",value:data?.systemHealth?.totalReviews,description:"Validated review submissions on completed, integrity-marked exchanges; not unique reviewers."}];
  if (section === "ongoing") return <AdminShell title={titles[section]}><OngoingExchanges /></AdminShell>;
  return <AdminShell title={titles[section]}><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-600 dark:text-slate-300">{section==="overview" ? "Administrative summary and recent registrations." : section==="analytics" ? "Skill supply, demand and exchange outcomes." : ""} {["overview","analytics"].includes(section) && updated && <>Last updated <AdminDate value={updated}/>.</>}</p><Button variant="outline" disabled={loading} onClick={()=>setRefresh(n=>n+1)}><RefreshCw className="size-4" aria-hidden="true"/>Refresh</Button></div>
    {error&&<p role="alert" className="admin-error">{data && "Showing previously loaded analytics. Refresh failed. "}{error}</p>}{loading&&!data?<LoadingContent layout={section === "analytics" ? "admin-analytics" : "admin-overview"} label="Loading administrator data..." />:<>
      {section==="overview"&&<>
        <div className="admin-metrics grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(c=><section key={c.title} className="admin-panel admin-metric">
            <div className="admin-metric-icon"><c.icon size={21} strokeWidth={1.8} aria-hidden="true"/></div>
            <h2>{c.title==="Ongoing swaps"?<Link to="/admin-dashboard?section=ongoing" className="admin-ongoing-link inline-flex items-center gap-1 rounded text-blue-700 dark:text-blue-300 after:absolute after:inset-0 after:rounded-2xl">
              {c.title}<ArrowUpRight size={14} aria-hidden="true" className="shrink-0" />
            </Link>:c.title==="Student Evaluations"?<Link to="/admin-dashboard?section=evaluations" className="rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300 after:absolute after:inset-0 after:rounded-2xl">{c.title}</Link>:c.title}</h2>
            <p className="admin-metric-value">{countLabel(c.value)}</p>
            <p className="admin-metric-description">{c.summary}</p>
          </section>)}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Quick actions</h2>
          <Button type="button" variant="outline" onClick={event => definitions.inspect("metrics", event.currentTarget)}>
            <Info size={16} aria-hidden="true" />Metric definitions
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { title: "Manage students", to: "/admin-dashboard?section=students", icon: Users },
            { title: "View analytics", to: "/admin-dashboard?section=analytics", icon: ChartNoAxesCombined },
            { title: "Manage accounts", to: "/admin-dashboard?section=students&role=ADMIN", icon: UserCog },
            { title: "Review reports", to: "/admin/assessments?section=reports", icon: Flag },
          ].map(action => <Link key={action.title} to={action.to} className="admin-panel flex min-h-14 items-center gap-3 font-semibold hover:bg-[var(--admin-soft)] focus-visible:outline-2 focus-visible:outline-blue-600">
            <action.icon size={19} aria-hidden="true" /><span>{action.title}</span><ArrowUpRight size={16} className="ml-auto" aria-hidden="true" />
          </Link>)}
        </div>
        <AdminDetailPanel open={!!definitions.selected} close={definitions.close} restoreFocus={definitions.restoreFocus} title="Metric definitions" description="How the Overview counts current platform records." compact>
          <dl className="space-y-3 text-sm">{cards.map(card => <div key={card.title}><dt className="font-semibold">{card.title}</dt><dd>{card.description}</dd></div>)}</dl>
        </AdminDetailPanel>
        <section className="admin-panel space-y-3">
          <div className="admin-section-heading"><h2><Users size={18} aria-hidden="true"/>Recent registrations</h2></div>
          {dashboard?.recentUsers?.length ? <div className="admin-scroll"><table className="admin-table admin-recent-table">
            <thead><tr><th scope="col">Student</th><th scope="col">Program / Year</th></tr></thead>
            <tbody>{dashboard.recentUsers.map((user:any)=><tr key={user.id}><td className="[overflow-wrap:anywhere]"><strong>{user.name}</strong></td>
              <td data-label="Program / Year">{user.program?.code || user.yearLevel?.name ? `${user.program?.code ?? "Program not provided"} / ${user.yearLevel?.name ?? "Year not provided"}` : "Not provided"}</td></tr>)}</tbody>
          </table></div> : <p>{Array.isArray(dashboard?.recentUsers) ? "No recent student registrations." : "Recent registrations unavailable."}</p>}
          {registrationsError && <div className="flex flex-wrap items-center gap-2">
            <p className="admin-record-caption">{dashboard?.recentUsers ? "Showing previously loaded registrations." : "Couldn’t load recent registrations."}</p>
            <Button variant="outline" size="sm" onClick={() => setRefresh(n => n + 1)}>Retry registrations</Button>
          </div>}
        </section>
        <section className="admin-panel admin-scope">
          <div className="admin-section-heading"><h2><Info size={19} aria-hidden="true"/>Reporting scope</h2>
          </div>
          <dl className="admin-scope-grid">
            <div><dt>Pending agreements</dt><dd>{countLabel(data?.swapMetrics?.pendingSwaps)}</dd></div>
            <div><dt>All registered accounts (including administrators)</dt><dd>{countLabel(dashboard?.stats?.totalUsers)}</dd></div>
            <div><dt>Open report and integrity records</dt><dd>{countLabel(dashboard?.stats?.reportedIssues)}</dd></div>
          </dl>
          {scopeError && <p className="admin-error mt-3" role="alert">{dashboard ? "Some reporting counts are unavailable or previously loaded." : "Couldn’t load reporting counts."}  <Button type="button" size="sm" variant="outline" onClick={() => setRefresh(n => n + 1)}>Retry reporting counts</Button></p>}<p className="admin-scope-note">Overview counts are all-time. Monthly charts cover the latest six UTC calendar months. Legacy/incomplete outcomes may be excluded from validated totals.</p>
        </section>
      </>}
      {section==="analytics"&&data&&<AdminAnalytics data={data}/>}
      {section==="evaluations"&&<PeerEvaluations refreshKey={refresh}/>}
      {section==="students"&&<StudentManagement refreshKey={refresh}/>}{section==="forum"&&<ForumModeration refreshKey={refresh}/>}{section==="leaderboard"&&<LeaderboardAudit refreshKey={refresh}/>}
    </>}
  </AdminShell>;
}
