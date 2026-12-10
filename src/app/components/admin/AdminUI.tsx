import { ReactNode, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/app/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/app/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/app/components/ui/dialog";

const adminDate = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric",
  hour: "numeric", minute: "2-digit", hour12: true,
});
export function AdminDate({ value, showTimestampTooltip = true }: { value?: string | null; showTimestampTooltip?: boolean }) {
  return value && Number.isFinite(Date.parse(value))
    ? <time dateTime={value} title={showTimestampTooltip ? value : undefined}>{adminDate.format(new Date(value))} PHT</time>
    : <span>Not recorded</span>;
}

export function useAdminDetail<T>() {
  const [selected, setSelected] = useState<T | null>(null);
  const source = useRef<HTMLElement | null>(null);
  return {
    selected,
    inspect(value: T, trigger: HTMLElement) { source.current = trigger; setSelected(value); },
    close() { setSelected(null); },
    restoreFocus(event: Event) {
      if (source.current?.isConnected) {
        event.preventDefault();
        source.current.focus({ preventScroll: true });
      }
    },
  };
}

export function AdminDetailPanel({ open, close, restoreFocus, title, description, children, compact = false }: {
  open: boolean; close: () => void; restoreFocus: (event: Event) => void;
  title: ReactNode; description: ReactNode; children: ReactNode; compact?: boolean;
}) {
  if (compact) return <Dialog open={open} onOpenChange={next => { if (!next) close(); }}>
    <DialogContent className="admin-dialog" onCloseAutoFocus={restoreFocus}>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      {children}
    </DialogContent>
  </Dialog>;
  return <Sheet open={open} onOpenChange={next => { if (!next) close(); }}>
    <SheetContent className="admin-console admin-detail-panel w-full overflow-y-auto overscroll-contain border-0 sm:max-w-none md:w-[min(38rem,100%)] md:border-l"
      onCloseAutoFocus={restoreFocus}>
      <header className="border-b border-[var(--admin-line)] py-4 pl-4 pr-12 sm:pl-6">
        <SheetTitle className="text-lg">{title}</SheetTitle>
        <SheetDescription>{description}</SheetDescription>
      </header>
      <div className="min-w-0 space-y-4 px-4 pb-6 sm:px-6">{children}</div>
    </SheetContent>
  </Sheet>;
}

export function AuditDetails({ references, children }: { references: Array<{ label: string; value?: string | null }>; children?: ReactNode }) {
  const [notice, setNotice] = useState("");
  const visible = references.filter(item => !!item.value);
  if (!visible.length && !children) return null;
  return <Dialog onOpenChange={open => { if (!open) setNotice(""); }}>
    <DialogTrigger asChild><Button type="button" variant="outline" size="sm">Technical record</Button></DialogTrigger>
    <DialogContent className="admin-dialog">
      <DialogHeader>
        <DialogTitle>Technical record</DialogTitle>
        <DialogDescription>Stored references for audit and troubleshooting.</DialogDescription>
      </DialogHeader>
    {visible.length > 0 && <dl className="space-y-3">{visible.map(({ label, value }) => <div key={label}>
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="mt-1 flex flex-wrap items-center gap-2">
        <code className="max-w-full select-text text-xs [overflow-wrap:anywhere]">{value}</code>
        <Button type="button" size="sm" variant="outline" aria-label={`Copy ${label}`} onClick={async()=>{
          try { await navigator.clipboard.writeText(value!); setNotice(`${label} copied.`); }
          catch { setNotice("Select the identifier above to copy it manually."); }
        }}>Copy ID</Button>
      </dd>
    </div>)}</dl>}
    {children}
    {notice && <p aria-live="polite" className="mt-2 text-sm">{notice}</p>}
    </DialogContent>
  </Dialog>;
}

export function adminStatusLabel(status: string) {
  return /^[A-Z_]+$/.test(status) ? status.toLowerCase().replaceAll("_", " ").replace(/^./, character => character.toUpperCase()) : status;
}

export const countLabel=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)?value.toLocaleString():"Unavailable";
export function AdminConfirm({label,title,description,onConfirm,disabled=false,icon,beforeOpen,preview,confirmLabel="Confirm"}:{label:string;confirmLabel?:string;title:ReactNode;description:ReactNode;preview?:ReactNode;onConfirm:()=>Promise<unknown>;disabled?:boolean;icon?:ReactNode;beforeOpen?:()=>boolean}) {
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false);const lock=useRef(false);const trigger=useRef<HTMLButtonElement>(null);
  return <><Button ref={trigger} type="button" variant="outline" size="sm" disabled={disabled||busy} onClick={()=>{if(!beforeOpen||beforeOpen())setOpen(true);}}>{icon}{label}</Button><AlertDialog open={open} onOpenChange={v=>{if(!lock.current)setOpen(v);}}><AlertDialogContent className="admin-dialog" onCloseAutoFocus={event=>{if(trigger.current?.isConnected){event.preventDefault();trigger.current.focus({preventScroll:true});}}}><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader>{preview}<AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><Button disabled={busy} onClick={async()=>{if(lock.current)return;lock.current=true;setBusy(true);try{await onConfirm();setOpen(false);}finally{lock.current=false;setBusy(false);}}}>{busy?"Working...":confirmLabel}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}
export function AdminPager({page,total,pageSize,onPage}:{page:number;total:number;pageSize:number;onPage:(page:number)=>void}) {
  const pages=Math.max(1,Math.ceil(total/pageSize));
  const end=Math.min(page*pageSize,total);
  const start=Math.min((page-1)*pageSize+1,end);
  return <nav aria-label="Result pages" className="admin-pagination flex flex-wrap items-center justify-between gap-3 text-sm"><p>{countLabel(total)} {total === 1 ? "record" : "records"}{total > 0 && ` · Showing ${start}–${end}`} · Page {page} of {pages}</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page<=1} onClick={()=>onPage(page-1)}>Previous</Button><Button variant="outline" size="sm" disabled={page>=pages} onClick={()=>onPage(page+1)}>Next</Button></div></nav>;
}

export function AdminStatus({ status, plain = false, indicator = "dot" }: { status: string; plain?: boolean; indicator?: "dot" | "check" }) {
  if (plain) {
    const tones: Record<string, string> = {
      ACTIVE: "text-emerald-700 dark:text-emerald-300",
      VALIDATED: "text-emerald-700 dark:text-emerald-300",
      "VALIDATION RECORDED": "text-emerald-700 dark:text-emerald-300",
      "TEMPORARY SUSPENSION": "text-amber-800 dark:text-amber-300",
      "LEGACY SUSPENSION": "text-red-700 dark:text-red-300",
      PROVISIONAL: "text-amber-800 dark:text-amber-300",
    };
    return <span className={`admin-status-plain inline-flex items-center gap-1.5 text-xs font-semibold ${tones[status.toUpperCase()] || "text-slate-600 dark:text-slate-300"}`}>
      {indicator === "check" ? <Check className="size-3.5 shrink-0" aria-hidden="true" /> : <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />}{adminStatusLabel(status)}
    </span>;
  }
  const tones: Record<string, string> = {
    BASIC: "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
    ADVANCED: "bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
    ACTIVE: "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
    PUBLISHED: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
    RESOLVED: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
    DRAFT: "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
    PENDING: "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
    SUSPENDED: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200",
  };
  return <span className={`admin-status inline-flex rounded-md px-2 py-1 text-xs font-semibold ${tones[status.toUpperCase()] || "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"}`}>{adminStatusLabel(status)}</span>;
}
