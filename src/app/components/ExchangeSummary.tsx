import { ReciprocalExchange } from "./ReciprocalExchange";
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

export function ExchangeSummary({ swap, coordinationAction }: { swap: any; coordinationAction?: ReactNode }) {
  const requester = swap.requesterId === (swap.me?.id || currentAccountId());
  const partner = requester ? swap.receiver : swap.requester;
  const learn = requester ? swap.wantedSkill : swap.offeredSkill;
  const teach = requester ? swap.offeredSkill : swap.wantedSkill;
  const agreed = !!swap.requesterApprovedAt && !!swap.receiverApprovedAt;
  const termsLabel =
    swap.status === "PENDING_AGREEMENT"
      ? "Proposed sessions"
      : agreed
        ? "Agreed sessions"
        : "Saved sessions";

  return (
    <section aria-label="Exchange summary" className="space-y-4">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar className="size-10">
          <AvatarImage src={partner?.avatarUrl ?? undefined} alt="" referrerPolicy="no-referrer" />
          <AvatarFallback>{(partner?.name || swap.partner?.name || "P")[0]}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Your swap partner</p>
          {partner?.id && partner.name ? <Link to={`/students/${encodeURIComponent(partner.id)}`}
            className="break-words text-lg font-bold hover:underline">{partner.name}</Link> :
            <p className="break-words text-lg font-bold">{swap.partner?.name || "Partner"}</p>}
        </div>
      </div>

      {learn && teach && (
        <ReciprocalExchange
          learn={[learn]}
          teach={[teach]}
          hideIcons
          cardClassName="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/70"
        />
      )}

      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/70 sm:grid-cols-3">
        <div>
          <dt className="text-slate-600 dark:text-slate-300">{termsLabel}</dt>
          <dd className="font-bold">{swap.sessions}</dd>
        </div>
        {swap.duration != null ? (
          <>
            <div>
              <dt className="text-slate-600 dark:text-slate-300">
                Hours per session (historical terms)
              </dt>
              <dd className="font-bold">{swap.duration}</dd>
            </div>
            <div>
              <dt className="text-slate-600 dark:text-slate-300">
                Historical time commitment
              </dt>
              <dd className="font-bold">
                {swap.sessions * swap.duration} hours per student
              </dd>
            </div>
          </>
        ) : null}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div><p className="font-semibold">Session coordination</p>
          <p className="mt-1 text-slate-600 dark:text-slate-300">Arrange your sessions with your partner through Chat.</p></div>
        {coordinationAction}
      </div>
    </section>
  );
}
