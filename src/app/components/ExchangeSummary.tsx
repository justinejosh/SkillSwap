import { currentAccountId } from "@/app/lib/theme";
import { Link } from "react-router";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";

export function exchangeStatusLabel(status: string) {
  const labels: Record<string, string> = {
    PENDING_AGREEMENT: "Agreement awaiting approval",
    CONFIRMED: "Exchange in progress",
    COMPLETED: "Exchange completed",
    CANCELLED: "Exchange cancelled",
  };
  return labels[status] || status.replaceAll("_", " ");
}

type Person = { id?: string; name?: string; avatarUrl?: string | null };
type Terms = {
  requesterId?: string;
  receiverId?: string;
  status: string;
  integrityVerified?: boolean;
  agreementVersion?: number;
  requesterApprovedAt?: string | null;
  receiverApprovedAt?: string | null;
};

export const bilateralApproval = (swap: Terms) =>
  swap.integrityVerified === true && Number.isInteger(swap.agreementVersion) &&
  !!swap.requesterApprovedAt && !!swap.receiverApprovedAt;

export function pendingAgreementMessage(mine: string | null | undefined, theirs: string | null | undefined, partner?: string) {
  if (mine && theirs) return "Both approvals are recorded. Waiting for the agreement status to update.";
  if (mine) return `Waiting for ${partner || "your partner"} to approve the agreement.`;
  if (theirs) return "Waiting for you to approve the agreement.";
  return "Waiting for both students to approve the agreement.";
}

export const sessionLabel = (count: number) => `${count} ${count === 1 ? "session" : "sessions"}`;

export const exchangeNoticeClass = {
  blue: "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-100",
  green: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100",
  amber: "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100",
  slate: "border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100",
};

export function ExchangeSkills({ teach, learn, past = false }: { teach?: string; learn?: string; past?: boolean }) {
  if (!teach || !learn) return null;
  return <dl className="grid gap-2 min-[400px]:grid-cols-2">
    <div role="group" aria-label="Teaching" className="min-w-0 rounded-xl bg-blue-50 px-3 py-2.5 dark:bg-blue-950/50">
      <dt className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">{past ? "You taught" : "You Teach"}</dt>
      <dd className="mt-0.5 break-words text-sm font-semibold text-blue-800 dark:text-blue-200">{teach}</dd>
    </div>
    <div role="group" aria-label="Learning" className="min-w-0 rounded-xl bg-emerald-50 px-3 py-2.5 dark:bg-emerald-950/40">
      <dt className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">{past ? "You learned" : "You Learn"}</dt>
      <dd className="mt-0.5 break-words text-sm font-semibold text-emerald-800 dark:text-emerald-400">{learn}</dd>
    </div>
  </dl>;
}

export function ExchangePartner({ person, label = "Your swap partner", status, link = false }: {
  person?: Person; label?: string; status?: string; link?: boolean;
}) {
  const name = person?.name || "Partner";
  return <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
    <div className="flex min-w-0 flex-1 basis-36 items-center gap-3">
      <Avatar className="size-10 shrink-0">
        <AvatarImage src={person?.avatarUrl || undefined} alt="" referrerPolicy="no-referrer" />
        <AvatarFallback className="bg-blue-100 font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-200">{name[0]}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-slate-600 dark:text-slate-300">{label}</p>
        {link && person?.id ? <Link to={`/students/${encodeURIComponent(person.id)}`} className="block break-words font-bold hover:underline">{name}</Link>
          : <p className="break-words font-bold">{name}</p>}
      </div>
    </div>
    {status && <div className="w-full sm:w-auto"><span className={`rounded-lg border px-2 py-1 text-xs font-semibold ${exchangeNoticeClass[
      status === "COMPLETED" ? "green" : status === "CANCELLED" ? "slate" : "blue"
    ]}`}>{exchangeStatusLabel(status)}</span></div>}
  </div>;
}

export function ExchangeSummary({ swap, coordinationAction, showStatus = false, compact = false }: {
  swap: any; coordinationAction?: ReactNode; showStatus?: boolean; compact?: boolean;
}) {
  const requester = swap.requesterId === (swap.me?.id || currentAccountId());
  const partner = { ...(requester ? swap.receiver : swap.requester), ...swap.partner };
  const learn = requester ? swap.wantedSkill : swap.offeredSkill;
  const teach = requester ? swap.offeredSkill : swap.wantedSkill;
  const agreed = swap.status !== "PENDING_AGREEMENT" && bilateralApproval(swap);

  return <section aria-label="Exchange summary" className="space-y-3">
    <ExchangePartner person={partner} link status={showStatus ? swap.status : undefined} />
    <ExchangeSkills teach={teach?.name} learn={learn?.name} past={swap.status === "COMPLETED"} />
    {!compact && <>
      <dl className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-slate-600 dark:text-slate-300">{agreed ? "Agreed sessions" : swap.status === "PENDING_AGREEMENT" ? "Proposed sessions" : "Saved sessions"}</dt>
          <dd className="text-base font-bold">{sessionLabel(swap.sessions)}</dd>
        </div>
        {swap.duration != null && <>
          <div><dt>Hours per session (historical terms)</dt><dd className="font-semibold">{swap.duration}</dd></div>
          <div><dt>Historical time commitment</dt><dd className="font-semibold">{swap.sessions * swap.duration} hours per student</dd></div>
        </>}
      </dl>
      {["PENDING_AGREEMENT", "CONFIRMED"].includes(swap.status) && <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Session coordination</p>
          <p className="text-xs text-slate-600 dark:text-slate-300">Arrange your sessions with your partner through Chat.</p>
        </div>
        {coordinationAction}
      </div>}
    </>}
  </section>;
}

export type Confirmation = {
  participantId: string;
  sessionNumber: number;
  confirmedAt?: string | null;
  actualCompletedAt?: string | null;
};

export function confirmationsBySession(records: Confirmation[] = []) {
  const grouped = new Map<number, Confirmation[]>();
  for (const entry of records) {
    const list = grouped.get(entry.sessionNumber) ?? [];
    list.push(entry);
    grouped.set(entry.sessionNumber, list);
  }
  return [...grouped.entries()].sort(([a], [b]) => a - b);
}

export function bothConfirmed(rows: Confirmation[], requesterId?: string, receiverId?: string) {
  return !!requesterId && !!receiverId && requesterId !== receiverId &&
    rows.some(row => row.participantId === requesterId) && rows.some(row => row.participantId === receiverId);
}
