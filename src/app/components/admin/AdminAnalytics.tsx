import { Button } from "../ui/button";
import { useId, useMemo, useState } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line } from "recharts";
import { countLabel } from "./AdminUI";
export const adminCategories=["technology","creative","music","language","lifestyle","business","academic","other"];
export type SkillTrend={key:string;name:string;category:string;supply:number|null;demand:number|null;availability?:string};
export function skillRows(rows:SkillTrend[],category:string,search:string,sort:string) {
  const number=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
  return rows.filter(r=>(!category||r.category===category)&&r.name.toLowerCase().includes(search.trim().toLowerCase())).map(r=>{const supply=number(r.supply),demand=number(r.demand);return{...r,supply,demand,shortage:supply===null||demand===null?null:demand-supply};}).sort((a,b)=>{
    const name=a.name.localeCompare(b.name)||a.key.localeCompare(b.key);if(sort==="alphabetical")return name;
    const av=sort==="supply"?a.supply:sort==="shortage"?a.shortage:a.demand,bv=sort==="supply"?b.supply:sort==="shortage"?b.shortage:b.demand;
    return av===null?(bv===null?name:1):bv===null?-1:bv-av||name;
  });
}
const tooltipStyle={backgroundColor:"var(--card)",color:"var(--card-foreground)",borderColor:"var(--border)",borderRadius:12};
function SkillTick({ x, y, payload, rows }: any) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const row = rows.find((r: SkillTrend) => r.name === payload.value);
  const counts = `Supply: ${countLabel(row?.supply)}; Demand: ${countLabel(row?.demand)}`;
  const words = String(payload.value).split(" ");
  const lines: string[] = [];
  for (const word of words) {
    if (!lines.length || lines[lines.length - 1].length + word.length > 27) lines.push(word);
    else lines[lines.length - 1] += " " + word;
  }
  return <g tabIndex={0} role="img" aria-label={payload.value} aria-describedby={open ? tooltipId : undefined}
    onClick={() => setOpen(true)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
    onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
    onKeyDown={e => { if (e.key === "Escape") setOpen(false); }}>
    <text x={x - 8} y={y - (lines.length - 1) * 7} textAnchor="end" fill="currentColor" fontSize={12}>
      {lines.map((line, i) => <tspan key={i} x={x - 8} dy={i ? 15 : 0}>{line}</tspan>)}
    </text>
    {open && <g id={tooltipId} role="tooltip" pointerEvents="none">
      <rect x={x + 8} y={y - 19} width={265} height={38} rx={6} fill="var(--card)" stroke="var(--border)" />
      <text x={x + 18} y={y + 4} fill="var(--card-foreground)" fontSize={12}>{counts}</text>
    </g>}
  </g>;
}
const monthFormat = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });
const formatMonth = (period: string) => /^\d{4}-\d{2}$/.test(period) && Number.isFinite(Date.parse(period + "-01"))
  ? monthFormat.format(new Date(period + "-01")) : period;
const formatPercent = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value.toFixed(1) + "%" : "Unavailable";

function ViewSwitch({ label, table, onChange, controls }: { label: string; table: boolean; onChange: (table: boolean) => void; controls: string }) {
  return <div role="group" aria-label={label} className="inline-flex rounded-lg border border-[var(--admin-line)] p-0.5">
    <Button type="button" size="sm" variant={table ? "ghost" : "default"} aria-pressed={!table} aria-controls={controls} onClick={() => onChange(false)}>Chart</Button>
    <Button type="button" size="sm" variant={table ? "default" : "ghost"} aria-pressed={table} aria-controls={controls} onClick={() => onChange(true)}>Table</Button>
  </div>;
}

export function AdminAnalytics({data}:{data:any}) {
  const tableId = useId();
  const monthlyTableId = useId();
  const [showTable, setShowTable] = useState(false);
  const [monthlyTable, setMonthlyTable] = useState(false);
  const [category,setCategory]=useState(""),[search,setSearch]=useState(""),[sort,setSort]=useState("demand"),[limit,setLimit]=useState("10"),[months,setMonths]=useState("6");
  const rows=useMemo(()=>skillRows(data?.skillTrends?.catalog||[],category,search,sort),[data,category,search,sort]);
  const shown=limit==="all"?rows:rows.slice(0,10),monthly=(data?.monthlyCompletion||[]).slice(-Number(months));
  const monthHasRate = monthly.some((record: any) => typeof record.rate === "number");
  const showMonthlyTable = monthlyTable || !monthHasRate;
  const trends = data?.trends?.months?.slice(-Number(months));
  const outcomes: { outcome: string; count: number }[] = data?.trends?.outcomes ?? [];
  const maxOutcome = Math.max(1, ...outcomes.map(row => row.count));
  const latestRate = monthly.filter((record: { rate: number | null }) => typeof record.rate === "number").at(-1);
  return <div className="space-y-5">
    <section className="admin-panel space-y-4" aria-label="Skill Supply and Demand">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Skill Supply vs. Demand</h2><ViewSwitch label="Skill supply and demand view" table={showTable} onChange={setShowTable} controls={tableId} /></div><p className="text-sm text-slate-600 dark:text-slate-300">Counts of active teaching and wanted skill links.</p>
      <div className="admin-filters"><label>Skill category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All Categories</option>{adminCategories.map(c=><option key={c} value={c}>{c[0].toUpperCase()+c.slice(1)}</option>)}</select></label><label>Search skills<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label><label>Sort skills<select value={sort} onChange={e=>setSort(e.target.value)}><option value="demand">Highest Demand</option><option value="supply">Highest Supply</option><option value="shortage">Largest Supply Shortage</option><option value="alphabetical">Alphabetical</option></select></label><label>Entries shown<select value={limit} onChange={e=>setLimit(e.target.value)}><option value="10">Top 10</option><option value="all">All matching skills</option></select></label></div>
      <details><summary>How skill links are counted</summary><p className="text-sm">Each account can contribute one teaching link and one wanted link per skill. All account roles are included. Shortage is wanted links minus teaching links. These counts do not measure enrollment or reciprocal matches.</p></details>
      <div id={tableId} className="space-y-3">{!data?.skillTrends?.catalog?<p role="status">Complete catalog analytics are unavailable. Load the updated backend; partial top-five lists are not treated as a complete catalog.</p>:!shown.length?<p role="status">No skills match these filters.</p>:<>
        <p className="text-sm">Showing {shown.length} of {rows.length} matching preset skills.</p><div className="admin-legend flex flex-wrap gap-4 text-sm"><span className="text-blue-700 dark:text-blue-300">■ Supply — active teaching links</span><span className="text-emerald-700 dark:text-emerald-300">■ Demand — wanted links</span></div>
        {!showTable && <><p className="text-xs text-slate-600 dark:text-slate-300">Scroll horizontally on small screens. Select or focus a skill label for counts.</p><div className="admin-chart-frame admin-scroll max-h-[850px]" tabIndex={0} aria-label="Scroll supply and demand chart"><div className="min-w-[620px]" style={{height:shown.length*64+50}}><ResponsiveContainer width="100%" height="100%"><BarChart data={shown} layout="vertical" accessibilityLayer aria-label="Skill supply and demand chart" margin={{left:0,right:35,top:5,bottom:20}}><CartesianGrid horizontal={false} stroke="var(--border)"/><XAxis type="number" allowDecimals={false} domain={[0,"auto"]} tick={{fill:"currentColor",fontSize:12}} label={{value:"Account-skill links",position:"insideBottom",offset:-12,fill:"currentColor"}}/><YAxis type="category" dataKey="name" width={220} tick={<SkillTick rows={shown}/>} interval={0}/><Tooltip contentStyle={tooltipStyle} cursor={{fill:"rgb(59 130 246 / 6%)"}}/><Bar dataKey="supply" name="Supply" fill="#2563eb" radius={[0,4,4,0]} isAnimationActive={false}/><Bar dataKey="demand" name="Demand" fill="#059669" radius={[0,4,4,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer></div></div>
        </>}
        <div hidden={!showTable}><div className="admin-scroll" tabIndex={0} aria-label="Scrollable data table"><table className="admin-table"><caption className="sr-only">Current filtered preset skill supply and demand</caption><thead><tr><th>Skill</th><th>Category</th><th>Supply</th><th>Demand</th><th>Shortage</th></tr></thead><tbody>{shown.map(r=><tr key={r.key}><td>{r.name}{r.availability&&r.availability!=="AVAILABLE"&&<p className="text-xs">{r.availability.charAt(0) + r.availability.slice(1).toLowerCase().replaceAll("_"," ")}</p>}</td><td className="capitalize">{r.category}</td><td>{countLabel(r.supply)}</td><td>{countLabel(r.demand)}</td><td>{r.shortage===null?"Unavailable":r.shortage>0?`+${r.shortage}`:r.shortage}</td></tr>)}</tbody></table></div></div>
      </>}</div>
    </section>
    <section className="admin-panel space-y-4" aria-label="Monthly completion rates"><div className="flex flex-wrap items-end justify-between gap-3"><h2 className="text-lg font-bold">Monthly Swap Completion Rate</h2><label className="text-sm">Reporting period<select className="ml-2" value={months} onChange={e=>setMonths(e.target.value)}><option value="6">Last 6 months</option><option value="3">Last 3 months</option></select></label></div>
      <p className="text-sm text-slate-600 dark:text-slate-300">Validated completions as a share of eligible concluded exchanges, by UTC calendar month.</p>
      {latestRate && <p className="text-sm"><strong className="mr-2 text-xl">{formatPercent(latestRate.rate)}</strong>{" "}
        {formatMonth(latestRate.period)} · {countLabel(latestRate.completed)} of {countLabel(latestRate.eligibleConcluded)} eligible concluded exchanges
      </p>}
      {monthHasRate && <ViewSwitch label="Monthly completion view" table={monthlyTable} onChange={setMonthlyTable} controls={monthlyTableId} />}
      <div id={monthlyTableId} className="space-y-3">{!showMonthlyTable && <div className="admin-chart-frame h-64 min-w-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={monthly} accessibilityLayer aria-label="Monthly validated completion rates" margin={{left:0,right:20,bottom:5}}><CartesianGrid stroke="var(--border)" vertical={false}/><XAxis dataKey="period" tickFormatter={formatMonth} tick={{fill:"currentColor",fontSize:12}}/><YAxis domain={[0,100]} unit="%" tick={{fill:"currentColor",fontSize:12}}/><Tooltip contentStyle={tooltipStyle} formatter={formatPercent} labelFormatter={formatMonth}/><Line type="linear" dataKey="rate" name="Completion rate (%)" stroke="#2563eb" dot={{r:5}} connectNulls={false} isAnimationActive={false}/></LineChart></ResponsiveContainer></div>}
      {!monthHasRate && <p role="status">No validated completion rate is available in this reporting period.</p>}
      <div hidden={!showMonthlyTable}><div className="admin-scroll" tabIndex={0} aria-label="Scrollable data table"><table className="admin-table"><caption className="sr-only">Monthly completion evidence in UTC</caption><thead><tr><th>UTC month</th><th>Validated completed</th><th>Eligible concluded</th><th>Rate / evidence</th></tr></thead><tbody>{monthly.map((m:any)=><tr key={m.period} data-no-outcome={m.rate==null}><td>{formatMonth(m.period)}</td><td>{countLabel(m.completed)}</td><td>{countLabel(m.eligibleConcluded)}</td><td>{typeof m.rate==="number"?`${m.rate.toFixed(1)}%`:m.eligibleConcluded===0?m.excludedConcluded?"No eligible outcomes; concluded records excluded":"No concluded exchanges in this month":"Rate not supplied; outcome details unavailable"}{m.excludedConcluded>0&&<p className="text-xs">{m.excludedConcluded} concluded outcomes excluded by the existing validation criteria.</p>}</td></tr>)}</tbody></table></div></div>
      </div>
      <p className="text-sm">The current UTC month is still in progress.</p>
      <details><summary>How monthly completion is counted</summary><p className="text-sm">Each eligible participant contributes half an exchange. Safety decisions can exclude either or both participants. The monthly aggregate has no effect on partner-balanced recommendation scores. The Overview covers all time.</p></details>
      {!monthly.length&&<p>No monthly records supplied.</p>}{data?.reporting?.undatedConcluded>0&&<p className="text-sm">{data.reporting.undatedConcluded} concluded exchanges have no outcome timestamp and cannot be assigned to a month.</p>}
      {data?.swapMetrics?.legacyConcludedSwaps>0&&<p className="text-sm">Overall completion evidence includes unresolved legacy records. Monthly rates cover eligible, dated outcomes only.</p>}
    </section>
    {Array.isArray(trends) && trends.length > 0 && <section className="admin-panel space-y-4" aria-label="Exchange and registration trends">
      <h2 className="text-lg font-bold">Exchange and registration trends</h2>
      <p className="text-sm">Recorded completed and cancelled outcomes by UTC month. Registration counts cover current student accounts, including suspended students.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div><h3 className="font-semibold">Monthly exchange activity</h3><div className="h-56 min-w-0">
          <ResponsiveContainer width="100%" height="100%"><BarChart data={trends} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="period" tickFormatter={formatMonth} />
            <YAxis allowDecimals={false} /><Tooltip contentStyle={tooltipStyle} labelFormatter={formatMonth} />
            <Bar dataKey="completed" name="Completed" stackId="outcome" fill="#2563eb" isAnimationActive={false} />
            <Bar dataKey="cancelled" name="Cancelled" stackId="outcome" fill="#64748b" isAnimationActive={false} />
          </BarChart></ResponsiveContainer>
        </div></div>
        <div><h3 className="font-semibold">Student registrations</h3><div className="h-56 min-w-0">
          <ResponsiveContainer width="100%" height="100%"><LineChart data={trends} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="period" tickFormatter={formatMonth} />
            <YAxis allowDecimals={false} /><Tooltip contentStyle={tooltipStyle} labelFormatter={formatMonth} />
            <Line dataKey="registeredStudents" name="Registered students" stroke="#2563eb" isAnimationActive={false} />
          </LineChart></ResponsiveContainer>
        </div></div>
      </div>
      <div className="admin-scroll" tabIndex={0} aria-label="Scrollable monthly counts">
        <table className="admin-table"><caption>Monthly counts</caption>
          <thead><tr><th scope="col">UTC month</th><th scope="col">Completed</th><th scope="col">Cancelled</th><th scope="col">Registered students</th></tr></thead>
          <tbody>{trends.map((row: any) => <tr key={row.period}><th scope="row">{formatMonth(row.period)}</th><td>{countLabel(row.completed)}</td><td>{countLabel(row.cancelled)}</td><td>{countLabel(row.registeredStudents)}</td></tr>)}</tbody>
        </table>
      </div>
      {outcomes.length > 0 && <div><h3 className="font-semibold">All-time recorded outcomes</h3>
        <dl className="mt-2 max-w-xl space-y-2">{outcomes.map(row => <div key={row.outcome} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
          <dt>{row.outcome}</dt>
          <dd aria-hidden="true" className="h-2 rounded-full bg-[var(--admin-soft)]">
            <div className={row.outcome === "Completed" ? "h-full rounded-full bg-blue-600" : "h-full rounded-full bg-slate-500"} style={{ width: (row.count / maxOutcome * 100) + "%" }} />
          </dd>
          <dd className="font-semibold tabular-nums">{countLabel(row.count)}</dd>
        </div>)}</dl>
      </div>}
    </section>}
  </div>;
}
