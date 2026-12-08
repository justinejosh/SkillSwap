import { useEffect, useState } from "react";
import { Skeleton } from "@/app/components/ui/skeleton";
import { cn } from "@/app/components/ui/utils";
import { KnoxiteLogo } from "./KnoxiteLogo";
import { useLocation } from "react-router";
import { resolveLoadingRoute, type RouteLoading } from "@/app/lib/loadingRoutes";

export type SkeletonLayout = "neutral" | "dashboard" | "cards" | "profile" | "messages" | "list" | "form" | "table" | "agreement" | "saved-agreement" | "exchange" | "review" | "skills"
  | "rows" | "hub" | "conversation" | "portfolio" | "forum" | "thread" | "ranking" | "calendar" | "assessment" | "questions" | "notifications" | "security" | "admin-overview" | "admin-analytics" | "admin-exchanges";
export type SkeletonWidth = keyof typeof widths;
const widths = {
  wide: "max-w-7xl", agreement: "max-w-xl", exchange: "max-w-[800px]",
  leaderboard: "max-w-5xl", discussion: "max-w-4xl", medium: "max-w-3xl", profile: "max-w-2xl",
};
type Phase = "session" | "data";
function Bar({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <Skeleton style={style} className={cn("h-4 max-w-full rounded-lg bg-slate-200/80 dark:bg-slate-700/60", className)} />;
}
function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("min-w-0 space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900", className)}>{children}</div>;
}
function Rows({ count = 3 }: { count?: number }) {
  return <>{Array.from({ length: count }, (_, i) => <div key={i} className="flex min-w-0 items-center gap-3 py-3"><Bar className="size-10 shrink-0 rounded-xl" /><div className="min-w-0 flex-1 space-y-2"><Bar className="w-2/3" /><Bar className="h-3 w-1/2" /></div></div>)}</>;
}

function TabsPlaceholder() {
  return <div className="grid max-w-md grid-cols-2 gap-2"><Bar className="h-9" /><Bar className="h-9" /></div>;
}

function TablePlaceholder() {
  const columns = "grid-cols-2 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_minmax(0,5rem)]";
  return <Panel className="rounded-2xl">
    <div className="flex flex-wrap gap-2"><Bar className="h-10 min-w-28 flex-1" /><Bar className="h-10 w-28" /><Bar className="hidden h-10 w-28 sm:block" /></div>
    <div className={cn("hidden items-center gap-3 border-b border-[var(--admin-line)] py-2 md:grid", columns)}>
      {[0, 1, 2, 3, 4].map(i => <Bar key={i} className="h-3 w-3/4" />)}
    </div>
    {[0, 1, 2, 3].map(row => <div key={row} className={cn("grid items-center gap-3 border-b border-[var(--admin-line)] pb-3 last:border-0", columns)}>
      <div className="col-span-2 min-w-0 space-y-2 md:col-span-1"><Bar className="w-3/4" /><Bar className="h-3 w-1/2" /></div>
      <Bar className="h-3 w-3/4" /><Bar className="h-5 w-2/3" /><Bar className="hidden h-3 w-3/4 md:block" /><Bar className="hidden h-8 w-full md:block" />
    </div>)}
  </Panel>;
}

export function LoadingContent({ layout = "cards", label, className, phase = "data" }: { layout?: SkeletonLayout; label: string; className?: string; phase?: Phase }) {
  const [ready, setReady] = useState(false);
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    if (phase !== "data") return;
    const timer = window.setTimeout(() => setStalled(true), 20_000);
    return () => window.clearTimeout(timer);
  }, [phase]);
  useEffect(() => {
    // Skip visible skeletons when the response commits before the next frame.
    // Never hold resolved content on screen for a minimum/artificial duration.
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const fields = <>{[0, 1, 2].map(i => <div key={i} className="space-y-2"><Bar className="h-3 w-1/3" /><Bar className="h-12 w-full rounded-xl" /></div>)}</>;
  return <><section role="status" aria-label={label} aria-busy="true" className={cn("min-w-0 w-full", className)} data-loading-layout={layout} data-loading-phase={phase}>
    <span className="sr-only">{label}</span>
    <div aria-hidden="true" className={cn("space-y-5", !ready && "invisible")}>
      {layout === "neutral" ? <Panel className="mx-auto max-w-md"><Bar className="h-6 w-1/2" /><Bar className="w-3/4" /><Bar className="h-24 w-full rounded-2xl" /></Panel>
      : layout === "profile" ? <Panel className="mx-auto max-w-2xl"><Bar className="mx-auto size-24 rounded-3xl" /><Bar className="mx-auto h-6 w-1/2" /><div className="grid grid-cols-2 gap-4"><Bar className="h-16" /><Bar className="h-16" /></div>{fields}<Bar className="h-12 rounded-xl" /></Panel>
      : layout === "messages" || layout === "conversation" ? <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
        <Panel className={layout === "conversation" ? "hidden md:block" : undefined}><Bar className="w-1/2" /><Bar className="h-10 w-full" /><TabsPlaceholder /><Rows count={4} /></Panel>
        <Panel className={cn("min-h-80 flex-col justify-between md:flex", layout === "conversation" ? "flex" : "hidden")}><Bar className="w-1/3" /><div className="space-y-4"><Bar className="h-12 w-2/3" /><Bar className="ml-auto h-16 w-2/3" /></div><Bar className="h-12 rounded-xl" /></Panel>
      </div>
      : layout === "hub" ? <>
        <Bar className="h-8 w-80" />
        <Panel><Bar className="h-6 w-60" /><TabsPlaceholder /><div className="grid gap-2 sm:grid-cols-3"><Bar className="h-10" /><Bar className="h-10" /><Bar className="h-10" /></div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map(i => <Panel key={i} className="space-y-2 rounded-2xl p-3"><Bar className="w-3/4" /><Bar className="h-3 w-2/3" /></Panel>)}</div>
        </Panel>
        <Bar className="h-6 w-48" /><div className="grid gap-4 md:grid-cols-2"><Panel><Rows count={1} /><Bar className="h-10 w-full" /></Panel><Panel><Rows count={1} /><Bar className="h-10 w-full" /></Panel></div>
      </>
      : layout === "portfolio" ? <><Panel><Rows count={1} /><div className="grid grid-cols-3 gap-2"><Bar className="h-16" /><Bar className="h-16" /><Bar className="h-16" /></div></Panel><div className="grid gap-4 sm:grid-cols-2"><Panel><Bar className="w-1/2" /><Rows count={2} /></Panel><Panel><Bar className="w-1/2" /><Rows count={2} /></Panel></div></>
      : layout === "forum" || layout === "notifications" || layout === "ranking" ? <>
        <Bar className="h-7 w-48" /><TabsPlaceholder />
        {layout === "forum" && <Bar className="h-11 w-full" />}
        <Panel><Bar className="h-5 w-1/2" /><Rows count={4} /></Panel>
      </>
      : layout === "thread" ? <><Panel><Rows count={1} /><Bar className="h-7 w-3/4" /><Bar className="w-full" /><Bar className="w-2/3" /></Panel><Panel><Bar className="h-5 w-1/3" /><Bar className="h-16 w-full" /><Rows count={2} /></Panel></>
      : layout === "calendar" ? <><Panel><Bar className="h-6 w-56" /><div className="grid gap-3 sm:grid-cols-2">{fields}<Bar className="mt-5 h-12" /></div><Bar className="h-11 w-44" /></Panel><Panel><Bar className="h-5 w-1/3" /><Rows count={2} /></Panel></>
      : layout === "questions" || layout === "assessment" ? <Panel><Bar className="h-6 w-3/4" />
        {layout === "questions"
          ? <><Bar className="h-2 w-full" /><Bar className="h-5 w-2/3" />{[0, 1, 2, 3].map(i => <Bar key={i} className="h-11 w-full" />)}</>
          : <><Bar className="h-5 w-2/3" /><Bar className="h-10 w-full" /><Bar className="h-11 w-full" /><Rows count={2} /></>}
      </Panel>
      : layout === "rows" ? <Rows count={1} />
      : layout === "security" ? <><Panel><Bar className="h-6 w-1/2" /><Rows count={2} /></Panel><Panel><Bar className="h-6 w-1/3" /><Rows count={2} /></Panel></>
      : layout === "admin-exchanges" ? <>{[0, 1, 2].map(i => <div key={i} className="admin-panel admin-exchange-grid">
        <div className="space-y-2"><div className="flex gap-2"><Bar className="size-8 rounded-full" /><Bar className="size-8 rounded-full" /></div><Bar className="w-3/4" /><Bar className="h-3 w-2/3" /></div>
        <div className="space-y-2"><Bar className="w-2/3" /><Bar className="h-2 w-full" /><Bar className="h-3 w-3/4" /></div>
        <div className="space-y-2"><Bar className="h-3 w-3/4" /><Bar className="h-3 w-2/3" /></div><Bar className="h-11 w-24 justify-self-end" />
      </div>)}</>
      : layout === "admin-overview" ? <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map(i => <Panel key={i} className="rounded-2xl"><Bar className="w-3/4" /><Bar className="h-9 w-14" /><Bar className="h-3 w-4/5" /></Panel>)}</div><Panel><Bar className="h-5 w-1/3" /><Rows count={3} /></Panel></>
      : layout === "admin-analytics" ? <>{[0, 1].map(i => <Panel key={i} className="rounded-2xl"><Bar className="h-6 w-1/2" /><TabsPlaceholder /><div className="flex h-40 items-end gap-2">{[7, 4, 8, 6, 5, 9].map((height, j) => <Bar key={j} className="min-w-0 flex-1" style={{ height: height * 12 }} />)}</div></Panel>)}</>
      : layout === "agreement" ? <>
        <div className="grid grid-cols-3 py-2">{[0, 1, 2].map(step => <div key={step} className="grid justify-items-center gap-2"><Bar className="size-8" /><Bar className="h-2 w-14" /></div>)}</div>
        <Panel><Bar className="h-5 w-1/2" /><div className="grid gap-3"><Rows count={2} /></div></Panel>
        <Bar className="h-12 w-full rounded-xl" />
      </>
      : layout === "saved-agreement" ? <>
        <Bar className="h-12 w-full" />
        <Panel><Bar className="h-5 w-1/2" /><Rows count={1} />
          <div className="grid gap-2 min-[400px]:grid-cols-2"><Bar className="h-14" /><Bar className="h-14" /></div>
          <Bar className="h-12 w-full" /><Bar className="h-5 w-1/2" /><Rows count={2} />
        </Panel>
      </>
      : layout === "exchange" ? <>
        <Panel><Rows count={1} /><div className="grid gap-2 min-[400px]:grid-cols-2"><Bar className="h-14" /><Bar className="h-14" /></div><Bar className="h-12 w-full" /></Panel>
        <Panel><Bar className="h-5 w-1/2" /><Bar className="h-2 w-full" /><div className="grid gap-2 sm:grid-cols-2"><Bar className="h-20" /><Bar className="h-20" /></div><Bar className="h-11 w-full" /></Panel>
      </>
      : layout === "review" ? <>
        <Bar className="h-14 w-full" /><Rows count={1} />
        <div className="grid gap-2 min-[400px]:grid-cols-2"><Bar className="h-14" /><Bar className="h-14" /></div>
        <Bar className="mx-auto h-11 w-56" /><Bar className="h-28 w-full" /><Bar className="h-11 w-full" />
      </>
      : layout === "skills" ? <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2"><Bar className="h-7 w-52" /><Bar className="h-3 w-56" /></div>
          <Bar className="h-9 w-24" />
        </div>
        <div className="grid grid-cols-2 gap-1"><Bar className="h-11" /><Bar className="h-11" /></div>
        <Bar className="h-12 w-full" />
        <Bar className="h-5 w-36" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map(card => <Panel key={card}><Bar className="h-5 w-20" /><Bar className="w-3/4" /><Bar className="h-8 w-full" /></Panel>)}
        </div>
      </>
      : layout === "form" ? <Panel><Bar className="h-6 w-1/2" />{fields}<Bar className="h-12 rounded-xl" /></Panel>
      : layout === "table" ? <TablePlaceholder />
      : layout === "list" ? <Panel><Bar className="h-6 w-1/2" /><Rows count={4} /></Panel>
      : <><Bar className="h-7 w-1/2" />{layout === "cards" && <Bar className="h-11 w-full rounded-xl" />}<div className={cn("grid gap-4", layout === "dashboard" ? "lg:grid-cols-2" : "sm:grid-cols-2", layout === "cards" && "lg:grid-cols-3")}>{[0, 1, 2].slice(0, layout === "dashboard" ? 2 : 3).map(i => <Panel key={i}><div className="flex items-center gap-3"><Bar className="size-11 shrink-0 rounded-xl" /><Bar className="w-1/2" /></div><Bar className="h-20 w-full rounded-2xl" /><Bar className="h-10 w-2/3 rounded-xl" /></Panel>)}</div></>}
    </div>
  </section>
  {phase === "data" && stalled && <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
    <p role="status">This is taking longer than expected.</p>
    <button type="button" className="min-h-11 rounded-md px-2 font-semibold text-blue-700 underline focus-visible:outline-2 dark:text-blue-300" onClick={() => window.location.reload()}>Reload page</button>
  </div>}
  </>;
}

export function RoutePageSkeleton({ label, phase = "data" }: { label: string; phase?: Phase }) {
  const { pathname, search, state } = useLocation();
  return <PageSkeleton {...resolveLoadingRoute(pathname, search, state)} label={label} phase={phase} />;
}

export function PageSkeleton({ layout, label, width = "wide", headerWidth = width, shell, tight, phase = "data" }: RouteLoading & {
  label: string; phase?: Phase;
}) {
  const content = <LoadingContent layout={layout} label={label} phase={phase} />;
  if (shell === "admin") return <div className="admin-console knoxite-surface min-h-dvh">
    <div className="mx-auto grid max-w-[1600px] lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside aria-hidden="true" className="admin-sidebar hidden min-h-dvh border-r p-4 lg:block">
        <div className="mb-8 flex items-center gap-3"><KnoxiteLogo className="size-9" /><Bar className="w-24" /></div>
        <div className="grid gap-4">{Array.from({ length: 10 }, (_, i) => <Bar key={i} className="h-7 w-full" />)}</div>
      </aside>
      <div className="min-w-0">
        <header aria-hidden="true" className="admin-header flex min-h-14 items-center gap-3 border-b px-4 sm:px-6">
          <Bar className="size-11 shrink-0 lg:hidden" /><Bar className="h-7 w-56" />
        </header>
        <main className="admin-content min-w-0 space-y-5 p-4 sm:p-6">
          <div aria-hidden="true" className="flex justify-between gap-3"><Bar className="h-5 w-1/2" /><Bar className="h-9 w-24" /></div>
          {content}
        </main>
      </div>
    </div>
  </div>;
  return <div className="min-h-dvh knoxite-surface">
    {shell !== "plain" && <div className="px-4 pt-4 sm:px-6">
      <header aria-hidden="true" className={cn("knoxite-student-header mx-auto", widths[headerWidth])}>
        <div className="flex min-w-0 items-center gap-2.5">
          {shell !== "dashboard" && <Bar className="size-9 shrink-0" />}
          <KnoxiteLogo className="size-9 shrink-0" /><Bar className="h-6 w-28" />
        </div>
        {shell === "dashboard" && <div className="flex gap-1 sm:gap-2.5">{[0, 1, 2, 3].map(item => <Bar key={item} className="size-9 shrink-0" />)}</div>}
      </header>
    </div>}
    {shell === "dashboard" ? <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-4 px-4 pt-5 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:pt-8">
      <div aria-hidden="true" className="min-w-0 lg:col-span-3">
        <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-2 md:grid-cols-4 lg:grid-cols-1 lg:rounded-3xl lg:p-5 dark:border-slate-800 dark:bg-slate-900">
          {[0, 1, 2, 3].map(item => <div key={item} className="flex h-10 items-center px-3"><Bar className="w-4/5" /></div>)}
        </div>
      </div>
      <main className="min-w-0 lg:col-span-9">{content}</main>
    </div> : <main className={cn("mx-auto w-full px-4", width !== "agreement" && "sm:px-6",
      tight ? "pt-4" : "pt-8", widths[width])}>{content}</main>}
  </div>;
}
