import { validateBankInput } from "../../../knoxite-backend/services/bankValidation";
import { Plus, BookOpen, ChevronDown, MoreHorizontal } from "lucide-react";
import { descendingAcademicYears, formatAllowedAcademicYears } from "@/app/lib/academicDisplay";
import { AssessmentSkillPicker } from "@/app/components/admin/AssessmentSkillPicker";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { adminAssessmentSections, resolveSection } from "@/app/lib/loadingRoutes";
import { AdminShell } from "@/app/components/admin/AdminShell";
import { AssessmentDirectory } from "@/app/components/admin/AssessmentDirectory";
import { AdminReports } from "@/app/components/admin/AdminReports";
import { AdminConfirm, AdminDate, AdminDetailPanel, AdminStatus, AuditDetails, useAdminDetail } from "@/app/components/admin/AdminUI";
import { AdvancedAssessmentScope } from "@/app/components/AdvancedAssessmentScope";
import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "@/app/lib/api";
import { Button } from "@/app/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/app/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/app/components/ui/tabs";
const blank = {
  skillId: "",
  level: "BASIC",
  title: "",
  learningOutcomes: "",
  questionCount: 10,
  passingPercent: 80,
  durationMinutes: 20,
  items: [],
};
type Panel = "option" | "mappings" | "department" | "years" | "guide" | "advanced";

function ProgramActionMenu({ label, onEdit }: {
  label: string;
  onEdit: (panel: "department" | "years", trigger: HTMLButtonElement) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const openingDialog = useRef(false);
  function select(panel: "department" | "years") {
    if (!trigger.current) return;
    openingDialog.current = true;
    onEdit(panel, trigger.current);
  }
  return <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild>
      <Button ref={trigger} variant="ghost" type="button" size="icon" aria-label={`Program actions for ${label}`} className="shrink-0">
        <MoreHorizontal aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" onCloseAutoFocus={event => {
      if (openingDialog.current) event.preventDefault();
      openingDialog.current = false;
    }}>
      <DropdownMenuItem className="min-h-11" onSelect={() => select("department")}>Edit mapping</DropdownMenuItem>
      <DropdownMenuItem className="min-h-11" onSelect={() => select("years")}>Manage year levels</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}

export default function AssessmentAdminPage() {
  const [panels,setPanels]=useState<Record<Panel,boolean>>({option:false,mappings:false,department:false,years:false,guide:false,advanced:false});
  const panelRefs=useRef<Partial<Record<Panel,HTMLButtonElement|null>>>({});
  const rowActions = useRef<Partial<Record<Panel, HTMLElement>>>({});
  function toggle(name:Panel){delete rowActions.current[name];setPanels(old=>({...old,[name]:!old[name]}));}
  function close(name:Panel){setPanels(old=>({...old,[name]:false}));if (name === "mappings" || name === "guide" || name === "advanced") panelRefs.current[name]?.focus();}
  function panelButton(name:Panel,label:string,primary=false){return <Button type="button" size="sm" variant={primary?"default":"outline"} ref={node=>{panelRefs.current[name]=node;}} aria-expanded={panels[name]} aria-controls={`admin-${name}-panel`} className={`h-auto min-h-9 w-fit max-w-full whitespace-normal text-left ${primary?"bg-blue-600 text-white hover:bg-blue-700":""}`} onClick={()=>toggle(name)}>{name==="option"?<Plus className="size-4" aria-hidden="true"/>:name==="guide"?<BookOpen className="size-4" aria-hidden="true"/>:name==="advanced"?<ChevronDown className="size-4" aria-hidden="true"/>:null}{label}</Button>;}
  function closeButton(name:Panel,label:string){return <Button type="button" size="sm" variant="ghost" aria-label={`Close ${label}`} onClick={()=>close(name)}>{name === "mappings" ? "Close" : "Cancel"}</Button>;}
  const [params]=useSearchParams();
  const section = resolveSection(params, adminAssessmentSections, "directory");
  const [loading,setLoading]=useState(true),[ready,setReady]=useState(false),[importCandidate,setImportCandidate]=useState<any>(null),[programSearch,setProgramSearch]=useState("");
  const programDetail=useAdminDetail<string>();
  const selectedProgramId=programDetail.selected;
  const [updated,setUpdated]=useState<string>();
  const [academicView, setAcademicView] = useState("programs");
  const [fileName, setFileName] = useState("");
  const [importLevel, setImportLevel] = useState("BASIC");
  const loadSequence=useRef(0),actionLock=useRef(false);

  const [academicData, setAcademicData] = useState<{
    programs: any[];
    departments: any[];
    yearLevels: any[];
    provisionalDraft?: {
      source: string;
      departments: { code: string; name: string; programCodes: string[] }[];
    };
  }>({ programs: [], departments: [], yearLevels: [] });
  const selectedProgram=academicData.programs.find(p=>p.id===selectedProgramId);
  const [mapping, setMapping] = useState({
    programId: "",
    departmentId: "",
    validationNotes: "",
    officiallyConfirmed: false,
  });
  const [yearProgram, setYearProgram] = useState({
    programId: "",
    yearLevelIds: [] as string[],
  });
  const [banks, setBanks] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [json, setJson] = useState(JSON.stringify(blank, null, 2));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [academic, setAcademic] = useState({
    type: "department",
    code: "",
    name: "",
    order: 1,
  });
  async function load(showLoading = true) {
    const seq=++loadSequence.current;
    if(showLoading)setLoading(true);
    try {
      const result=await api(section==="directory"?"/admin/assessments":section==="import"?"/admin/assessment-catalog":section==="academic"?"/admin/academic-programs":"/admin/reports");
      if(seq!==loadSequence.current)return;
      setReady(true);setError("");setUpdated(new Date().toISOString());
      if(section==="directory")setBanks(result);else if(section==="import")setSkills(result);else if(section==="academic")setAcademicData(result);else setReports(result);
    } finally {if(seq===loadSequence.current)setLoading(false);}
  }
  useEffect(()=>{setReady(false);setUpdated(undefined);setError("");setNotice("");void load().catch(e=>setError(e.message));return()=>{loadSequence.current++;};},[section]);
  async function action(work: () => Promise<unknown>, message: string) {
    if(actionLock.current)return;actionLock.current=true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      setNotice(message);
      // Refresh records without remounting open details or losing workspace state.
      await load(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);actionLock.current=false;
    }
  }
  function prepareImport() {
    let parsed;
    try { parsed = JSON.parse(json); }
    catch { setError("Invalid question-bank JSON. Check the punctuation or choose another file. Your text was kept."); return false; }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
        !skills.some(skill => skill.id === parsed.skillId) ||
        !["BASIC", "ADVANCED"].includes(parsed.level) ||
        !Array.isArray(parsed.items) || !parsed.items.length ||
        parsed.items.some((item: { prompt?: unknown } | null) => typeof item?.prompt !== "string" || !item.prompt.trim())) {
      setError("Choose a catalog skill and supply a Basic or Advanced bank with at least one question prompt.");
      return false;
    }
    try {
      if (parsed.requireEmptyBank === true) {
        if (parsed.level !== "BASIC") throw new Error("Importing into an empty bank supports Basic only.");
        const { requireEmptyBank, ...input } = parsed;
        validateBankInput(input);
      } else validateBankInput(parsed);
    }
    catch (problem) {
      setError(problem instanceof Error ? problem.message : "Check the format and number of questions before importing.");
      return false;
    }
    setImportCandidate(parsed);
    setError("");
    return true;
  }
  function editProgram(what: "department" | "years", program: any, trigger: HTMLButtonElement) {
    rowActions.current[what] = trigger;
    if (what === "department") {
      setMapping({ programId: program.id, departmentId: program.department?.id ?? "", validationNotes: "", officiallyConfirmed: false });
    } else {
      setYearProgram({ programId: program.id, yearLevelIds: program.yearLevels.map((year: any) => year.id) });
    }
    setPanels(current => ({ ...current, [what]: true }));
  }
  function restoreEditFocus(panel: "department" | "years", event: Event) {
    const trigger = rowActions.current[panel] ?? panelRefs.current[panel];
    if (trigger?.isConnected) { event.preventDefault(); trigger.focus({ preventScroll: true }); }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900";
  return <AdminShell title={section==="academic"?"Academic Configuration":section==="reports"?"Reports":"Assessment Management"}>
    {["directory","import"].includes(section)&&<nav aria-label="Assessment workspace" className="admin-workspace-tabs flex flex-wrap gap-3 text-sm"><Link className="rounded-lg border border-blue-300 px-3 py-2 text-blue-700 dark:text-blue-300" aria-current={section==="directory"?"page":undefined} to="/admin/assessments">Assessment Questions</Link><Link className="rounded-lg border border-blue-300 px-3 py-2 text-blue-700 dark:text-blue-300" aria-current={section==="import"?"page":undefined} to="/admin/assessments?section=import">Import questions</Link></nav>}
    <div className="admin-section-heading"><p className="admin-record-caption">{updated ? <>Last updated <AdminDate value={updated}/></> : "Administrative records"}</p><Button variant="outline" size="sm" disabled={loading||busy} onClick={()=>void load(false).catch(e=>setError("Showing previously loaded records. "+e.message))}>Refresh</Button></div>
    {error&&<p role="alert" className="admin-error">{error}</p>}{notice&&<p role="status" className="admin-panel">{notice}</p>}
    {loading?<LoadingContent layout={section==="import"?"form":"table"} label="Loading administration records..." />:!ready?<Button variant="outline" onClick={()=>void load().catch(e=>setError(e.message))}>Retry loading records</Button>:<>
      {section==="directory"&&<AssessmentDirectory banks={banks} busy={busy} action={action}/>}
      {section==="import"&&(        <section className="admin-panel space-y-4">
          <h2 className="text-xl font-semibold">
            Import questions
          </h2>
          <p className="text-sm">Choose a skill, add question data, and preview the questions before importing a draft.</p>
          <details className="border-b border-[var(--admin-line)] pb-2">
          <summary className="cursor-pointer">Catalog maintenance</summary>
          <AdminConfirm label="Set Up Skill Catalog" title="Initialize missing canonical skill records?" description="This setup adds or reuses canonical skills. It does not create banks, review approvals or tiers." disabled={busy} onConfirm={() => action(
            () => api("/admin/skill-catalog/initialize", { method: "POST", body: "{}" }),
            "Preset skills added or reused. Existing skills and assessment history were retained.",
          )}/>
          </details>
          <AssessmentSkillPicker skills={skills} selectedId={(()=>{try{return JSON.parse(json).skillId||"";}catch{return "";}})()} onSelect={id=>{try{const value=JSON.parse(json);if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Use a JSON object.");setJson(JSON.stringify({...value,skillId:id},null,2));setError("");}catch{setError("Fix the assessment question data before selecting a skill. Your entered text has been retained.");}}}/>
          <div className="space-y-2">{panelButton("guide","View Import Guide")}<div id="admin-guide-panel" role="region" aria-label="Import Guide" hidden={!panels.guide} className="space-y-3 pt-4">
            <AdvancedAssessmentScope />
            <p className="text-sm">
              Each item contains kind (MULTIPLE_CHOICE for basic, APPLIED_CHOICE
              for advanced), prompt, competency, rubric, points, and options.
              Each option contains text and isCorrect. Exactly one option is
              correct. Advanced items must evaluate applied competency; a human
              validator must verify this before publishing.
            </p>
          </div></div>
          <form onSubmit={e=>e.preventDefault()} className="space-y-3">
            <label className="grid max-w-md gap-1 text-sm font-medium">Assessment level
              <select value={importLevel} onChange={event => {
                const next = event.target.value;
                setImportLevel(next);
                try { const value = JSON.parse(json); if (value && typeof value === "object" && !Array.isArray(value)) setJson(JSON.stringify({ ...value, level: next }, null, 2)); }
                catch { /* Keep invalid text available for correction. */ }
              }}><option value="BASIC">Basic</option><option value="ADVANCED">Advanced</option></select>
            </label>
            <label className="grid max-w-md gap-1 text-sm font-medium rounded-lg border border-dashed border-[var(--admin-line)] p-3">Choose a question file
              <input type="file" accept=".json,application/json" onChange={async event => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                input.value = "";
                if (!file) return;
                if (file.size > 1024 * 1024) { setError("Choose a question file under 1 MB."); return; }
                try {
                  const contents = await file.text();
                  setJson(contents);
                  setFileName(file.name);
                  try { const level = JSON.parse(contents)?.level; if (level === "BASIC" || level === "ADVANCED") setImportLevel(level); }
                  catch { /* The preview step reports malformed files. */ }
                  setError("");
                } catch { setError("The question file could not be opened. Choose another file or paste the data."); }
              }}/>
            </label>
            {fileName && <p className="admin-record-caption [overflow-wrap:anywhere]" role="status">File selected: {fileName}</p>}
            <div className="space-y-2">{panelButton("advanced","Advanced Import Options")}<div id="admin-advanced-panel" role="region" aria-label="Advanced Import Options" hidden={!panels.advanced} className="space-y-3 pt-4">
            <label htmlFor="bank-json" className="block font-semibold">
              Assessment Question Data
            </label>
            <textarea
              id="bank-json"
              className={`${inputClass} min-h-72 font-mono text-sm`}
              value={json}
              onChange={(e) => {
                const value = e.target.value;
                setJson(value);
                try {
                  const level = JSON.parse(value)?.level;
                  if (level === "BASIC" || level === "ADVANCED") setImportLevel(level);
                } catch { /* Keep the text while the administrator edits it. */ }
              }}
              spellCheck={false}
            />
            </div></div>
            <AdminConfirm label="Preview questions" confirmLabel="Import draft" disabled={busy} beforeOpen={prepareImport}
              title={`Preview draft for ${skills.find(s=>s.id===importCandidate?.skillId)?.name ?? "the selected skill"}`}
              description="The server validates the draft before saving. Students can take it after a recorded review and separate publication."
              preview={importCandidate && <section aria-label="Question preview" className="min-w-0 space-y-2 text-sm">
                <p>{importCandidate.level === "BASIC" ? "Basic" : "Advanced"} · {importCandidate.items.length} questions in the pool</p>
                <ol className="list-decimal space-y-2 pl-6 [overflow-wrap:anywhere]">
                  {importCandidate.items.map((item: { prompt: string; options?: { text?: string; isCorrect?: boolean }[] }, index: number) =>
                    <li key={index} className="rounded-lg border border-[var(--admin-line)] p-2">
                      <p className="font-medium">{item.prompt}</p>
                      {Array.isArray(item.options) && <ul className="mt-1 space-y-1">
                        {item.options.map((option, optionIndex) => <li key={optionIndex}>{option?.text ?? "Option unavailable"}{option?.isCorrect === true && <span className="ml-2 font-semibold text-emerald-700 dark:text-emerald-300">Correct answer</span>}</li>)}
                      </ul>}
                    </li>)}
                </ol>
              </section>}
              onConfirm={()=>action(()=>api("/admin/assessments/versions",{method:"POST",body:JSON.stringify(importCandidate)}),"Draft imported. It remains unavailable to students until validated and published.")}/>
          </form>
        </section>
)}
      {section==="academic"&&<div className="space-y-5">        <section className="admin-panel flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Academic catalog</h2>
          <div className="space-y-2">{panelButton("option","Add Academic Option",true)}<AdminDetailPanel compact open={panels.option} close={()=>close("option")} restoreFocus={event=>{event.preventDefault();panelRefs.current.option?.focus({preventScroll:true});}} title="Academic Option" description="Add an official department or year level."><div id="admin-option-panel" role="region" aria-label="Academic Option" className="space-y-3">{error && <p role="alert" className="admin-error">{error}</p>}{notice && <p role="status">{notice}</p>}
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void action(
                () =>
                  api("/admin/academic-options", {
                    method: "POST",
                    body: JSON.stringify(academic),
                  }),
                "Academic option added.",
              );
            }}
          >
            <label>
              Option type
              <select
                className={inputClass}
                value={academic.type}
                onChange={(e) =>
                  setAcademic((a) => ({ ...a, type: e.target.value }))
                }
              >
                <option value="department">Department</option>
                <option value="yearLevel">Year level</option>
              </select>
            </label>
            <label>
              Official code
              <input
                required
                className={inputClass}
                value={academic.code}
                onChange={(e) =>
                  setAcademic((a) => ({ ...a, code: e.target.value }))
                }
              />
            </label>
            <label>
              Official name
              <input
                required
                className={inputClass}
                value={academic.name}
                onChange={(e) =>
                  setAcademic((a) => ({ ...a, name: e.target.value }))
                }
              />
            </label>
            {academic.type === "yearLevel" && (
              <label>
                Display order
                <input
                  required
                  min={1}
                  max={100}
                  type="number"
                  className={inputClass}
                  value={academic.order}
                  onChange={(e) =>
                    setAcademic((a) => ({
                      ...a,
                      order: Number(e.target.value),
                    }))
                  }
                />
              </label>
            )}
            <div className="mt-2 flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" aria-label="Close Academic Option" onClick={()=>close("option")}>Cancel</Button><Button disabled={busy}>Add Official Option</Button></div>
          </form>
          </div></AdminDetailPanel></div>
        </section>
        <section className="admin-panel space-y-4">
          <h2 className="text-xl font-semibold">Programs and academic options</h2>
          <Tabs value={academicView} onValueChange={setAcademicView}>
            <TabsList aria-label="Academic catalog sections"><TabsTrigger value="programs">Programs</TabsTrigger><TabsTrigger value="departments">Departments</TabsTrigger><TabsTrigger value="years">Year levels</TabsTrigger></TabsList>
            <TabsContent value="departments" className="pt-3"><ul className="admin-version-history">
              {academicData.departments.map(department => <li key={department.id} className="py-2">{department.name}{department.isActive === false && <span className="ml-2 admin-record-caption">Archived</span>}</li>)}
            </ul>{!academicData.departments.length && <p>No departments are available.</p>}</TabsContent>
            <TabsContent value="years" className="pt-3"><ul className="admin-version-history">
              {descendingAcademicYears(academicData.yearLevels).reverse().map(year => <li key={year.id} className="py-2">{year.name}</li>)}
            </ul>{!academicData.yearLevels.length && <p>No year levels are available.</p>}</TabsContent>
          <TabsContent value="programs" className="space-y-3"><label className="block text-sm">Search academic programs<input type="search" value={programSearch} onChange={e=>setProgramSearch(e.target.value)}/></label>
          <div className="admin-scroll" tabIndex={0} aria-label="Scrollable academic program directory">
            <table className="admin-table admin-responsive-table admin-academic-table" role="table">
              <caption className="sr-only">Academic program directory</caption>
              <thead role="rowgroup"><tr role="row"><th scope="col">Program</th><th scope="col">College / department</th><th scope="col">Allowed years</th><th scope="col">Mapping status</th><th scope="col">Actions</th></tr></thead>
              <tbody role="rowgroup">{academicData.programs.filter(p=>`${p.code} ${p.label} ${p.department?.name||""}`.toLowerCase().includes(programSearch.toLowerCase())).map(p=><tr role="row" key={p.id}>
                <td role="cell"><strong>{p.label}</strong>{p.code.replace(/[\s_-]/g, "").toLowerCase() !== p.label.replace(/[\s_-]/g, "").toLowerCase() && <p className="admin-record-caption">{p.code}</p>}</td>
                <td role="cell" data-label="College / department">{p.department?.name||"Not assigned"}</td>
                <td role="cell" data-label="Allowed years">{formatAllowedAcademicYears(p.yearLevels)}</td>
                <td role="cell" data-label="Mapping status"><AdminStatus plain indicator={p.mappingValidatedAt?"check":"dot"} status={p.mappingValidatedAt?"Validation recorded":p.department?"Provisional":"Not recorded"}/>{!p.mappingValidatedAt&&<p className="admin-record-caption">Excluded from WRMR</p>}</td>
                <td role="cell">
                  <div className="admin-academic-actions">
                    <Button type="button" variant="outline" size="sm" aria-label={`Stored mapping evidence for ${p.label}`} aria-expanded={selectedProgramId===p.id} onClick={event=>programDetail.inspect(p.id,event.currentTarget)}>View details</Button>
                    <ProgramActionMenu label={p.label} onEdit={(panel, trigger) => editProgram(panel, p, trigger)} />
                  </div>
                </td>
              </tr>)}</tbody>
            </table>
          </div></TabsContent>
          </Tabs>
          <details><summary>Academic maintenance</summary><div className="space-y-3">          {academicData.provisionalDraft && (
            <div className="space-y-2">{panelButton("mappings","Review Mappings")}<div id="admin-mappings-panel" role="region" aria-label="Proposed Mappings" hidden={!panels.mappings} className="space-y-3 pt-4">
              <p className="my-2 text-sm">
                {academicData.provisionalDraft.source}
              </p>
              <ul className="space-y-2 text-sm">
                {academicData.provisionalDraft.departments.map((d) => (
                  <li key={d.code}>
                    {d.name}:{" "}
                    {d.programCodes
                      .map(
                        (code) =>
                          academicData.programs.find((p) => p.code === code)
                            ?.label ?? code,
                      )
                      .join(", ")}
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                disabled={busy}
                className="mt-3"
                onClick={() =>
                  void action(
                    () =>
                      api("/admin/academic-programs/provisional-mapping", {
                        method: "POST",
                        body: "{}",
                      }),
                    "Provisional mapping imported for unassigned programs. Existing mappings were retained; no official validation was assigned.",
                  )
                }
              >
                Import Provisional Mapping
              </Button>
            {closeButton("mappings","Proposed Mappings")}</div></div>
          )}
          <Button
            disabled={busy}
            variant="outline"
            className="h-auto min-h-11 w-fit max-w-full whitespace-normal break-words border-blue-300 bg-blue-50 px-4 py-2 text-center text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200"
            onClick={() =>
              void action(
                () =>
                  api("/admin/academic-options/initialize", {
                    method: "POST",
                    body: "{}",
                  }),
                "College program catalogue initialized. Existing records and department mappings were preserved.",
              )
            }
          >
            Initialize Team-Approved Programs
          </Button>
</div></details>
          <AdminDetailPanel compact open={!!selectedProgram} close={programDetail.close} restoreFocus={programDetail.restoreFocus} title="Program mapping details" description="Department, eligible years and recorded review">{selectedProgram&&<section aria-label="Program mapping details" className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">{selectedProgram.label}</h3></div><dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt>College / department</dt><dd>{selectedProgram.department?.name||"Not assigned"}</dd></div><div><dt>Eligible year levels</dt><dd>{descendingAcademicYears(selectedProgram.yearLevels).reverse().map((y:any)=>y.name).join(", ")||"Not configured"}</dd></div><div><dt>Mapping status</dt><dd>{selectedProgram.mappingValidatedAt?"Validation recorded":selectedProgram.department?"Provisional":"Not recorded"}</dd></div><div><dt>Validation date</dt><dd>{selectedProgram.mappingValidatedAt?<AdminDate value={selectedProgram.mappingValidatedAt}/>:"Not recorded"}</dd></div></dl><p className="text-sm">Recorded evidence is shown as stored; this view does not establish university approval.</p><pre className="whitespace-pre-wrap break-words text-sm">{selectedProgram.mappingNotes||"No mapping evidence supplied."}</pre><p className="text-sm">Reviewed by {selectedProgram.mappingValidatedByName || (selectedProgram.mappingValidatedAt ? "Administrator name unavailable" : "—")}</p><AuditDetails references={[{label:"Program ID",value:selectedProgram.id},{label:"Mapping version",value:String(selectedProgram.mappingVersion ?? "")},{label:"Reviewer ID",value:selectedProgram.mappingValidatedById}]} /></section>}</AdminDetailPanel>
          <h3 className="text-lg font-semibold">Departments and year levels</h3>
          <div className="flex flex-wrap gap-3">{panelButton("department","Change Department")}{panelButton("years","Manage Year Levels")}</div>
          <AdminDetailPanel compact open={panels.department} close={()=>close("department")} restoreFocus={event => restoreEditFocus("department", event)} title="Change Department" description="Review and record the program’s department mapping."><div id="admin-department-panel" role="region" aria-label="Change Department" className="space-y-3 pt-4">{error && <p role="alert" className="admin-error">{error}</p>}{notice && <p role="status">{notice}</p>}
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void action(
                () =>
                  api(
                    `/admin/academic-programs/${mapping.programId}/department`,
                    {
                      method: "POST",
                      body: JSON.stringify({
                        departmentId: mapping.departmentId,
                        validationNotes: mapping.validationNotes,
                        officiallyConfirmed: mapping.officiallyConfirmed,
                      }),
                    },
                  ),
                "Official mapping saved.",
              );
            }}
          >
            <label className="block">
              Program
              <select
                required
                className={inputClass}
                value={mapping.programId}
                onChange={(e) =>
                  setMapping((m) => ({ ...m, programId: e.target.value }))
                }
              >
                <option value="">Select program</option>
                {academicData.programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Official department
              <select
                required
                className={inputClass}
                value={mapping.departmentId}
                onChange={(e) =>
                  setMapping((m) => ({ ...m, departmentId: e.target.value }))
                }
              >
                <option value="">Select confirmed department</option>
                {academicData.departments.filter((d) => d.isActive !== false).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Source or reference
              <textarea
                required
                className={inputClass}
                value={mapping.validationNotes}
                onChange={(e) =>
                  setMapping((m) => ({ ...m, validationNotes: e.target.value }))
                }
              />
            </label>
            <label className="flex items-center gap-2">
              <input
                required
                type="checkbox"
                checked={mapping.officiallyConfirmed}
                onChange={(e) =>
                  setMapping((m) => ({
                    ...m,
                    officiallyConfirmed: e.target.checked,
                  }))
                }
              />
              I have confirmed this mapping with an official institutional
              source.
            </label>
            <div className="flex flex-wrap justify-end gap-2">
            {closeButton("department","Change Department")}
            <Button disabled={busy}>Save Confirmed Mapping</Button>
            <Button
              type="button"
              variant="outline"
              disabled={
                busy ||
                !mapping.programId ||
                !mapping.departmentId ||
                !mapping.validationNotes.trim()
              }
              onClick={() =>
                void action(
                  () =>
                    api(
                      `/admin/academic-programs/${mapping.programId}/department-draft`,
                      {
                        method: "PATCH",
                        body: JSON.stringify({
                          departmentId: mapping.departmentId,
                          proposalNotes: mapping.validationNotes,
                          mappingVersion: academicData.programs.find(
                            (p) => p.id === mapping.programId,
                          )?.mappingVersion,
                        }),
                      },
                    ),
                  "Provisional mapping saved without official validation.",
                )
              }
            >
              Save as Provisional
            </Button></div>
          </form></div></AdminDetailPanel>
          <p className="text-sm text-slate-600 dark:text-slate-300">BSIT, BSIHM-CA and BSIHM-HACLO intentionally remain first-year-only. Viewing this workspace does not change mappings or year levels; changes require the existing approval process.</p>
          <AdminDetailPanel compact open={panels.years} close={()=>close("years")} restoreFocus={event => restoreEditFocus("years", event)} title="Manage Year Levels" description="Choose the year levels the program may offer."><div id="admin-years-panel" role="region" aria-label="Manage Year Levels" className="space-y-3 pt-4">{error && <p role="alert" className="admin-error">{error}</p>}{notice && <p role="status">{notice}</p>}
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void action(
                () =>
                  api(
                    `/admin/academic-programs/${yearProgram.programId}/year-levels`,
                    {
                      method: "PATCH",
                      body: JSON.stringify({
                        yearLevelIds: yearProgram.yearLevelIds,
                      }),
                    },
                  ),
                "Program year levels updated.",
              );
            }}
          >
            <label className="block">
              Configure year levels for a program
              <select
                required
                className={inputClass}
                value={yearProgram.programId}
                onChange={(e) => {
                  const p = academicData.programs.find(
                    (p) => p.id === e.target.value,
                  );
                  setYearProgram({
                    programId: e.target.value,
                    yearLevelIds: p?.yearLevels.map((y: any) => y.id) || [],
                  });
                }}
              >
                <option value="">Select program</option>
                {academicData.programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-4">
              {descendingAcademicYears(academicData.yearLevels).reverse().map((y) => (
                <label key={y.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={yearProgram.yearLevelIds.includes(y.id)}
                    onChange={(e) =>
                      setYearProgram((p) => ({
                        ...p,
                        yearLevelIds: e.target.checked
                          ? [...p.yearLevelIds, y.id]
                          : p.yearLevelIds.filter((id) => id !== y.id),
                      }))
                    }
                  />
                  {y.name}
                </label>
              ))}
            </div>
            <div className="flex flex-wrap justify-end gap-2">{closeButton("years","Manage Year Levels")}<Button disabled={busy}>Save Program Year Levels</Button></div>
          </form></div></AdminDetailPanel>
        </section>
</div>}
      {section==="reports"&&<AdminReports reports={reports} busy={busy} error={error} notice={notice} action={action}/>}
    </>}
  </AdminShell>;
}
