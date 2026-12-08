import { useEffect, useState } from "react";
import { Skeleton } from "@/app/components/ui/skeleton";
import { cn } from "@/app/components/ui/utils";
import { KnoxiteLogo } from "./KnoxiteLogo";

type Layout = "neutral" | "dashboard" | "cards" | "profile" | "messages" | "list" | "form" | "table" | "agreement" | "saved-agreement" | "exchange" | "review" | "skills";
function Bar({ className }: { className?: string }) {
  return <Skeleton className={cn("h-4 max-w-full rounded-lg bg-slate-200/80 dark:bg-slate-700/60", className)} />;
}
function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("min-w-0 space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900", className)}>{children}</div>;
}
function Rows({ count = 3 }: { count?: number }) {
  return <>{Array.from({ length: count }, (_, i) => <div key={i} className="flex min-w-0 items-center gap-3 py-3"><Bar className="size-10 shrink-0 rounded-xl" /><div className="min-w-0 flex-1 space-y-2"><Bar className="w-2/3" /><Bar className="h-3 w-1/2" /></div></div>)}</>;
}

export function LoadingContent({ layout = "cards", label, className, twoColumns = false }: { layout?: Layout; label: string; className?: string; twoColumns?: boolean }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Skip visible skeletons when the response commits before the next frame.
    // Never hold resolved content on screen for a minimum/artificial duration.
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const fields = <>{[0, 1, 2].map(i => <div key={i} className="space-y-2"><Bar className="h-3 w-1/3" /><Bar className="h-12 w-full rounded-xl" /></div>)}</>;
  return <section role="status" aria-label={label} aria-busy="true" className={cn("min-w-0 w-full", className)} data-loading-layout={layout}>
    <span className="sr-only">{label}</span>
    <div aria-hidden="true" className={cn("space-y-5", !ready && "invisible")}>
      {layout === "neutral" ? <Panel className="mx-auto max-w-md"><Bar className="h-6 w-1/2" /><Bar className="w-3/4" /><Bar className="h-24 w-full rounded-2xl" /></Panel>
      : layout === "profile" ? <Panel className="mx-auto max-w-2xl"><Bar className="mx-auto size-24 rounded-3xl" /><Bar className="mx-auto h-6 w-1/2" /><div className="grid grid-cols-2 gap-4"><Bar className="h-16" /><Bar className="h-16" /></div>{fields}<Bar className="h-12 rounded-xl" /></Panel>
      : layout === "messages" ? <div className="grid gap-4 md:grid-cols-[1fr_2fr]"><Panel><Bar className="w-1/2" /><Bar className="h-10 w-full" /><div className="grid grid-cols-2 gap-2"><Bar className="h-9" /><Bar className="h-9" /></div><Rows count={4} /></Panel><Panel className="hidden min-h-80 flex-col justify-between md:flex"><Bar className="w-1/3" /><div className="space-y-4"><Bar className="h-12 w-2/3" /><Bar className="ml-auto h-16 w-2/3" /></div><Bar className="h-12 rounded-xl" /></Panel></div>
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
      : layout === "table" ? <Panel><Bar className="h-6 w-1/2" /><div className="flex gap-3"><Bar className="h-11 flex-1" /><Bar className="h-11 flex-1" /></div><Rows count={4} /></Panel>
      : layout === "list" ? <Panel><Bar className="h-6 w-1/2" /><Rows count={4} /></Panel>
      : <><Bar className="h-7 w-1/2" />{layout === "cards" && <Bar className="h-11 w-full rounded-xl" />}<div className={cn("grid gap-4", layout === "dashboard" ? "lg:grid-cols-2" : "sm:grid-cols-2", layout === "cards" && !twoColumns && "lg:grid-cols-3")}>{[0, 1, 2].slice(0, layout === "dashboard" || twoColumns ? 2 : 3).map(i => <Panel key={i}><div className="flex items-center gap-3"><Bar className="size-11 shrink-0 rounded-xl" /><Bar className="w-1/2" /></div><Bar className="h-20 w-full rounded-2xl" /><Bar className="h-10 w-2/3 rounded-xl" /></Panel>)}</div></>}
    </div>
  </section>;
}

export function PageSkeleton({ layout = "neutral", label, width = "wide" }: {
  layout?: Layout; label: string; width?: "wide" | "agreement" | "exchange" | "leaderboard" | "discussion";
}) {
  const widths = {
    wide: "max-w-7xl", agreement: "max-w-xl", exchange: "max-w-[800px]",
    leaderboard: "max-w-5xl", discussion: "max-w-4xl",
  };
  const compact = width === "agreement" || width === "exchange";
  if (layout === "dashboard") return <div className="knoxite-surface min-h-dvh">
    <div className="px-4 pt-4 sm:px-6">
      <header aria-hidden="true" className="knoxite-student-header mx-auto max-w-7xl">
        <div className="flex items-center gap-2.5"><KnoxiteLogo className="size-9" /><Bar className="hidden h-6 w-24 min-[400px]:block" /></div>
        <div className="flex gap-1 sm:gap-2.5">{[0, 1, 2, 3].map(item => <Bar key={item} className="size-9 rounded-xl" />)}</div>
      </header>
    </div>
    <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-4 px-4 pt-5 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:pt-8">
      <div aria-hidden="true" className="min-w-0 lg:col-span-3">
        <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-2 md:grid-cols-4 lg:grid-cols-1 lg:rounded-3xl lg:p-5 dark:border-slate-800 dark:bg-slate-900">
          {[0, 1, 2, 3].map(item => <div key={item} className="flex h-10 items-center px-3"><Bar className="w-4/5" /></div>)}
        </div>
      </div>
      <main className="min-w-0 lg:col-span-9"><LoadingContent layout={layout} label={label} /></main>
    </div>
  </div>;
  return <div className="min-h-dvh knoxite-surface">
    <div className="px-4 pt-4 sm:px-6">
      <header aria-hidden="true" className={cn("knoxite-student-header mx-auto", widths[width])}>
        <div className="flex min-w-0 items-center gap-2.5"><Bar className="size-9 shrink-0" /><KnoxiteLogo className="size-9" /><Bar className="h-6 w-36" /></div>
      </header>
    </div>
    <main className={cn("mx-auto w-full px-4", width !== "agreement" && "sm:px-6",
      compact ? "pt-4" : "pt-8", widths[width])}>
      <LoadingContent layout={layout} label={label} />
    </main>
  </div>;
}
