import { PersonalName } from "@/app/components/PersonalName";
import { useEffect, useMemo, useRef, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { AssessmentQuestions } from "./AssessmentQuestions";
import { Button } from "@/app/components/ui/button";
import { AdminConfirm, AdminDate, AdminPager, AdminStatus, AuditDetails, adminStatusLabel, countLabel } from "./AdminUI";
import { adminCategories } from "./AdminAnalytics";
import { api } from "@/app/lib/api";
import { useSearchParams } from "react-router";

function ReviewFindings({ value }: { value?: string | null }) {
  if (!value) return <p>No review findings recorded.</p>;
  try {
    const record = JSON.parse(value);
    if (record && typeof record === "object" && !Array.isArray(record)) {
      const fields = [
        ["Scope", record.scope],
        ["Findings", record.findings ?? record.reviewFindings ?? record.notes],
        ["Approval reference", record.approvalReference ?? record.reference],
      ].filter(([, content]) => typeof content === "string" && content.trim());
      return fields.length > 0 ? <dl className="admin-definition-list">
        {fields.map(([label, content]) => <div className="contents" key={label}><dt>{label}</dt><dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{content}</dd></div>)}
      </dl> : <p>Additional review evidence is available in the technical record.</p>;
    }
  } catch { /* Free-form reviewer notes are presented verbatim. */ }
  return <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{value}</p>;
}

export function AssessmentDirectory({banks,busy,action}:{banks:any[];busy:boolean;action:(work:()=>Promise<unknown>,message:string)=>Promise<void>}) {
  const [search,setSearch]=useState(""),[category,setCategory]=useState(""),[level,setLevel]=useState(""),[status,setStatus]=useState(""),[page,setPage]=useState(1),[notes,setNotes]=useState<Record<string,string>>({});
  const [params,setParams]=useSearchParams();const selected=params.get("version");
  const setSelected=(id:string|null)=>setParams(old=>{const next=new URLSearchParams(old);if(id)next.set("version",id);else next.delete("version");return next;});
  const rows=useMemo(()=>banks.flatMap(bank=>bank.versions.map((version:any)=>({bank,version}))),[banks]);
  const filtered=rows.filter(({bank,version})=>(!category||bank.skill.category===category)&&(!level||bank.level===level)&&(!status||version.status===status)&&`${bank.skill.name} ${bank.title}`.toLowerCase().includes(search.toLowerCase()));
  const selectedRow=rows.find(r=>r.version.id===selected);
  const detailsRef=useRef<HTMLElement>(null);
  const directoryRef=useRef<HTMLElement>(null);
  const origin=useRef<{ button: HTMLButtonElement; scroll: number } | null>(null);
  useEffect(()=>{if(selectedRow){detailsRef.current?.focus({preventScroll:true});detailsRef.current?.scrollIntoView({block:"start"});}else if(origin.current){const {button,scroll}=origin.current;origin.current=null;button.focus({preventScroll:true});window.scrollTo({top:scroll,behavior:"instant"});}else if(selected){directoryRef.current?.focus({preventScroll:true});}},[selectedRow?.version.id,selected]);
  const filtersChanged=()=>setPage(1);
  return <div className="space-y-5"><section hidden={!!selectedRow} ref={directoryRef} tabIndex={-1} className="admin-panel space-y-4" aria-label="Question bank directory"><h2 className="text-lg font-bold">Assessment Questions</h2><p className="text-sm text-slate-600 dark:text-slate-300">Find a skill and version to review.</p>
    <div className="admin-filters"><label>Search assessment banks<input type="search" value={search} onChange={e=>{setSearch(e.target.value);filtersChanged();}}/></label><label>Assessment category<select value={category} onChange={e=>{setCategory(e.target.value);filtersChanged();}}><option value="">All Categories</option>{[...new Set([...adminCategories,...banks.map(b=>b.skill.category)])].map(c=><option key={c} value={c}>{c}</option>)}</select></label><label>Assessment level<select value={level} onChange={e=>{setLevel(e.target.value);filtersChanged();}}><option value="">All levels</option><option value="BASIC">Basic</option><option value="ADVANCED">Advanced</option></select></label><label>Publication status<select value={status} onChange={e=>{setStatus(e.target.value);filtersChanged();}}><option value="">All statuses</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="RETIRED">Retired</option></select></label></div>
    <div className="admin-scroll" tabIndex={0} aria-label="Scrollable data table"><table className="admin-table admin-responsive-table" role="table"><thead role="rowgroup"><tr role="row"><th scope="col">Skill / category</th><th scope="col">Level</th><th scope="col">Version</th><th scope="col">Status</th><th scope="col">Questions per attempt</th><th scope="col">Passing score</th><th scope="col">Attempts</th><th scope="col">Action</th></tr></thead><tbody role="rowgroup">{filtered.slice((page-1)*10,page*10).map(({bank,version:v})=><tr role="row" key={v.id}><td role="cell" className="min-w-44"><strong>{bank.skill.name}</strong><p className="text-xs capitalize text-slate-600 dark:text-slate-300">{bank.skill.category}</p></td><td role="cell" data-label="Level"><AdminStatus status={bank.level}/></td><td role="cell" data-label="Version">{v.version}</td><td role="cell" data-label="Status"><AdminStatus status={v.status}/>{v.status==="DRAFT"&&v.validatedAt&&<p className="text-xs">Review recorded</p>}</td><td role="cell" data-label="Questions per attempt">{countLabel(v.questionCount)}</td><td role="cell" data-label="Passing score">{v.passingPercent}%</td><td role="cell" data-label="Attempts">{countLabel(v._count?.attempts)}</td><td role="cell"><Button variant="outline" size="sm" aria-label={`Details for ${bank.skill.name} ${bank.level} version ${v.version}`} onClick={event=>{origin.current={button:event.currentTarget,scroll:scrollY};setSelected(v.id);}}>View details</Button></td></tr>)}</tbody></table></div>
    {!filtered.length&&<p role="status">{banks.length?"No versions match these filters.":"No question banks. Student assessments remain unavailable until validated content is published."}</p>}<AdminPager page={page} total={filtered.length} pageSize={10} onPage={setPage}/>
    </section>
    {selectedRow&&(()=>{const {bank,version:v}=selectedRow;const target=`${bank.skill.name} · ${adminStatusLabel(bank.level)} · Version ${v.version}`;return <section ref={detailsRef} tabIndex={-1} className="admin-panel admin-selected-detail space-y-4 scroll-mt-4" aria-label="Assessment version details"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">{target}</h2><Button variant="outline" size="sm" onClick={()=>setSelected(null)}>Close details</Button></div><AdminStatus status={v.status}/>
      {bank.publicationEnabled===false&&<p role="status">Advanced publication is inactive in the Basic-only defense configuration. Private review and retirement remain available.</p>}
      <Tabs key={v.id} defaultValue="overview">
        <TabsList aria-label="Assessment version sections"><TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="questions">Questions</TabsTrigger><TabsTrigger value="review">Review &amp; publication</TabsTrigger>
          <TabsTrigger value="history">Version history</TabsTrigger></TabsList>
        <TabsContent value="overview" className="space-y-3">
      <dl className="admin-assessment-facts grid gap-3 rounded-xl border p-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
        <div><dt>Questions per attempt</dt><dd>{countLabel(v.questionCount)}</dd></div>
        <div><dt>Passing score</dt><dd>{v.passingPercent}%</dd></div>
        <div><dt>Duration</dt><dd>{v.durationMinutes} minutes</dd></div>
        <div><dt>Attempt limit</dt><dd>{bank.retakePolicy ? `${bank.retakePolicy.maxStarts} starts per skill and level in any ${bank.retakePolicy.windowHours}-hour period` : "Unavailable"}</dd></div>
        <div><dt>Retake waiting period</dt><dd>{bank.retakePolicy ? `${bank.retakePolicy.cooldownHours} hours after a failed or expired attempt` : "Unavailable"}</dd></div>
        <div><dt>Question pool</dt><dd>{countLabel(v.items?.length)} questions</dd></div>
        <div><dt>Recorded attempts</dt><dd>{countLabel(v._count?.attempts)}</dd></div>
      </dl>
      <p className="text-sm">Recorded attempts can include multiple attempts by the same student.</p>
      <section className="admin-outcomes"><h3 className="font-semibold">Learning outcomes</h3><p className="mt-2 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{v.learningOutcomes || "No learning outcomes recorded."}</p></section>
      {bank.level==="ADVANCED"&&<details><summary className="cursor-pointer font-semibold">Advanced assessment scope</summary><p className="mt-2 text-sm">Advanced requires the Amateur tier for the same skill. Scenario-choice results do not establish hands-on proficiency or professional certification.</p></details>}
      </TabsContent>
      <TabsContent value="questions"><AssessmentQuestions items={v.items}/></TabsContent>
      <TabsContent value="review" className="space-y-4"><section className="space-y-3">
        <h3 className="font-semibold">Recorded review and publication</h3>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt>Created by</dt><dd>{v.createdByName ? <PersonalName>{v.createdByName}</PersonalName> : "Administrator name unavailable"}</dd></div>
          <div><dt>Created on</dt><dd><AdminDate value={v.createdAt}/></dd></div>
          <div><dt>Reviewed by</dt><dd>{v.validatedByName ? <PersonalName>{v.validatedByName}</PersonalName> : v.validatedAt ? "Administrator name unavailable" : "Review not recorded"}</dd></div>
          <div><dt>Reviewed on</dt><dd>{v.validatedAt ? <AdminDate value={v.validatedAt}/> : "Not recorded"}</dd></div>
          <div><dt>Published on</dt><dd>{v.publishedAt ? <AdminDate value={v.publishedAt}/> : "Not recorded"}</dd></div>
        </dl>
        <p className="text-sm">A recorded team review does not establish faculty or university approval.</p>
        <ReviewFindings value={v.validationNotes} />
        <AuditDetails references={[{label:"Version ID",value:v.id},{label:"Creator ID",value:v.createdById},{label:"Reviewer ID",value:v.validatedById}]}>
          <pre className="whitespace-pre-wrap rounded-lg bg-slate-100 p-3 text-xs [overflow-wrap:anywhere] dark:bg-slate-800">{v.validationNotes || "No review evidence recorded."}</pre>
        </AuditDetails>
        </section>
        {v.status==="DRAFT"&&<div className="space-y-3"><label className="block text-sm">Validation notes: competency coverage, correctness, applied format, and grading fairness<textarea maxLength={5000} className="mt-2 w-full" value={notes[v.id]||""} onChange={e=>setNotes(n=>({...n,[v.id]:e.target.value}))}/></label><div className="flex flex-wrap gap-3"><AdminConfirm label="Record Human Validation" disabled={busy||!notes[v.id]?.trim()} title={`Record review for ${target}?`} description="Record only an actual human review and its evidence. This action does not establish university or faculty approval by itself." onConfirm={()=>action(()=>api(`/admin/assessments/versions/${v.id}/validate`,{method:"POST",body:JSON.stringify({validationNotes:notes[v.id]})}),"Human validation recorded.")}/><AdminConfirm label="Publish Version" disabled={busy||!v.validatedAt||bank.publicationEnabled===false} title={`Publish ${target}?`} description="Makes this reviewed version available for new student attempts and retires the previously published version of this bank. Existing attempts retain their original versions." onConfirm={()=>action(()=>api(`/admin/assessments/versions/${v.id}/publish`,{method:"POST",body:"{}"}),"Version published.")}/></div></div>}
      {v.status==="PUBLISHED"&&<AdminConfirm label="Retire Version" disabled={busy} title={`Retire ${target}?`} description="Stops new attempts on this version. Existing attempts, completed results and earned tiers remain intact. Published content cannot be edited." onConfirm={()=>action(()=>api(`/admin/assessments/versions/${v.id}/retire`,{method:"POST",body:"{}"}),"Version retired for new attempts.")}/>}</TabsContent>
      <TabsContent value="history"><h3 className="font-semibold">Version history</h3><ul className="admin-version-history mt-2 space-y-2 text-sm">{bank.versions.map((past:any)=><li key={past.id}><button type="button" className="rounded text-blue-700 underline dark:text-blue-300" onClick={()=>setSelected(past.id)}>Version {past.version} · {adminStatusLabel(past.status)}</button> · {countLabel(past._count?.attempts)} attempts</li>)}</ul></TabsContent>
      </Tabs>
    </section>;})()}
  </div>;
}
