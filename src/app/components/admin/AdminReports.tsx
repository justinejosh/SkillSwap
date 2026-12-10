import { PersonalName } from "@/app/components/PersonalName";
import { SafetyReportReview } from "./SafetyReportReview";
import { StudentAvatarReview } from "./StudentAvatarReview";
import { SuspendStudentDialog } from "./SuspendStudentDialog";
import { EvidenceRetention } from "./EvidenceRetention";
import { useState } from "react";
import { Button } from "../ui/button";
import { Link } from "react-router";
import { api } from "@/app/lib/api";
import { AdminConfirm, AdminDate, AdminDetailPanel, AdminPager, AdminStatus, AuditDetails, useAdminDetail } from "./AdminUI";
export function AdminReports({reports,busy,error,notice,action}:{reports:any[];busy:boolean;error:string;notice:string;action:(work:()=>Promise<unknown>,message:string)=>Promise<void>}) {
  const [search,setSearch]=useState(""),[status,setStatus]=useState(""),[page,setPage]=useState(1),[notes,setNotes]=useState<Record<string,string>>({});
  const panel = useAdminDetail<string>();
  const r = reports.find(report => report.id === panel.selected);
  const [retain,setRetain]=useState<Record<string,boolean>>({});
  const filtered=reports.filter(r=>(!status||r.status===status)&&`${r.reason} ${r.reporter.name} ${r.target.name}`.toLowerCase().includes(search.toLowerCase()));
  return <section className="admin-panel space-y-4"><h2 className="text-lg font-bold">Student reports</h2><p className="text-sm text-slate-600 dark:text-slate-300">Private concerns and stored dispositions. Report review does not automatically suspend accounts or change exchange history.</p><div className="admin-filters"><label>Search reports<input type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label><label>Report status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">All statuses</option><option>PENDING</option><option>RESOLVED</option><option>DISMISSED</option></select></label></div>
    {!filtered.length && <p>No reports match this view.</p>}
    {!!filtered.length && <div className="admin-scroll" tabIndex={0} aria-label="Scrollable reports"><table className="admin-table admin-responsive-table">
      <caption className="sr-only">Report queue</caption>
      <thead><tr><th scope="col">Category</th><th scope="col">Involved students</th><th scope="col">Status</th><th scope="col">Submitted</th><th scope="col">Action</th></tr></thead>
      <tbody>{filtered.slice((page-1)*10,page*10).map(report => <tr key={report.id} data-selected={report.id===r?.id}>
        <td className="capitalize">{report.reason.replaceAll("_"," ").toLowerCase()}</td>
        <td data-label="Involved students"><p>Reporter: <strong><PersonalName>{report.reporter.name}</PersonalName></strong></p><p>Reported: <strong><PersonalName>{report.target.name}</PersonalName></strong></p></td>
        <td data-label="Status"><AdminStatus status={report.status}/></td>
        <td data-label="Submitted"><AdminDate value={report.createdAt}/></td>
        <td><Button size="sm" variant="outline" onClick={event=>panel.inspect(report.id,event.currentTarget)}>View report<span className="sr-only"> about <PersonalName>{report.target.name}</PersonalName></span></Button></td>
      </tr>)}</tbody>
    </table></div>}
    <AdminPager page={page} total={filtered.length} pageSize={10} onPage={setPage}/>
    <AdminDetailPanel open={!!panel.selected} close={panel.close} restoreFocus={panel.restoreFocus}
      title="Report details" description="Review the submitted concern, evidence and recorded decision.">
    {error && <p className="admin-error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {r ? <article className="space-y-3 pt-2"><h3 className="flex flex-wrap items-center gap-2 font-semibold [overflow-wrap:anywhere]"><StudentAvatarReview student={r.target} onRemoved={() => { void action(async () => undefined, "Profile picture removed."); }} /><PersonalName>{r.reporter.name}</PersonalName> reported <Link className="text-blue-700 underline dark:text-blue-300" to={`/students/${r.target.id}`}><PersonalName>{r.target.name}</PersonalName></Link></h3><p className="text-sm"><span className="capitalize">{r.reason.replaceAll("_"," ").toLowerCase()}</span> · <AdminStatus status={r.status}/> · Submitted <AdminDate value={r.createdAt}/></p><p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">{r.description}</p>{r.hasEvidence?<EvidenceRetention report={r} busy={busy} action={action}/>:<p className="admin-record-caption">No attachment supplied.</p>}
      {r.resolution&&<section><h4 className="font-semibold">Resolution</h4><p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">{r.resolution}</p></section>}
      {r.resolvedAt&&<dl className="admin-definition-list text-sm"><dt>Reviewed by</dt><dd>{r.resolvedByName ? <PersonalName>{r.resolvedByName}</PersonalName> : "Administrator name unavailable"}</dd><dt>Reviewed on</dt><dd><AdminDate value={r.resolvedAt}/></dd></dl>}
      {r.safetyCancellation?.swap && <section className="space-y-1 text-sm">
        <h4 className="font-semibold">Exchange context</h4>
        <p>{r.safetyCancellation.swap.offeredSkill.name} ⇄ {r.safetyCancellation.swap.wantedSkill.name}</p>
        <p>Requested <AdminDate value={r.safetyCancellation.swap.createdAt}/></p>
      </section>}
      <AuditDetails references={[{label:"Report ID",value:r.id},{label:"Administrator ID",value:r.resolvedById},{label:"Exchange ID",value:r.safetyCancellation?.swapId},{label:"Retention administrator ID",value:r.evidenceHold?.appliedById}]}/>
      {r.safetyCancellation && <SafetyReportReview report={r} busy={busy} action={action} />}
      {r.status==="PENDING"&&!r.safetyCancellation&&<><label className="block text-sm">Resolution notes for <PersonalName>{r.target.name}</PersonalName><textarea maxLength={2000} className="mt-2 w-full" value={notes[r.id]||""} onChange={e=>setNotes(n=>({...n,[r.id]:e.target.value}))}/></label>{r.identityRestrictionUntil && <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={!!retain[r.id]} onChange={e=>setRetain(previous=>({...previous,[r.id]:e.target.checked}))}/> Retain the existing registration restriction through its approved expiry if misconduct is confirmed.</label>}<div className="flex flex-wrap gap-3">{["RESOLVED","DISMISSED"].map(value=><AdminConfirm key={value} label={value==="RESOLVED"?"Resolve":"Dismiss"} disabled={busy||!notes[r.id]?.trim()} title={<>{value==="RESOLVED"?"Resolve":"Dismiss"} the report about <PersonalName>{r.target.name}</PersonalName>?</>} description="Records your notes and closes this case. It does not alter the student's account or exchange records." onConfirm={()=>action(()=>api(`/admin/reports/${r.id}`,{method:"PATCH",body:JSON.stringify({status:value,resolution:notes[r.id],...(value==="RESOLVED"&&retain[r.id]?{retainIdentityRestriction:true}:{})})}),"Report disposition saved.")}/>)}<SuspendStudentDialog student={r.target} label="Suspend Student" disabled={busy} onSuspended={message=>{void action(async()=>undefined,message);}}/></div></>}
    </article> : <p>The selected report is unavailable.</p>}
    </AdminDetailPanel>
  </section>;
}
