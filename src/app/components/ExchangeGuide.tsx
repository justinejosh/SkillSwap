import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/app/components/ui/button";

const dismissed = new Set<string>();
type Guide = { id: string; text: string; href: string; action: string };

export function ExchangeGuide({ userId, candidates }: { userId: string | null; candidates: Guide[] }) {
  const [, refresh] = useState(0);
  const key = (id: string) => "knoxite-exchange-guide:" + userId + ":" + id;
  if (!userId) return null;
  const guide = candidates.find(({ id }) => {
    if (dismissed.has(key(id))) return false;
    try { return localStorage.getItem(key(id)) !== "done"; } catch { return true; }
  });
  if (!guide) return null;
  const dismiss = () => {
    dismissed.add(key(guide.id));
    try { localStorage.setItem(key(guide.id), "done"); } catch { /* In-memory dismissal still applies. */ }
    refresh(value => value + 1);
  };
  return <aside aria-label="Exchange next step" className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-slate-900 dark:border-blue-800 dark:bg-slate-900 dark:text-slate-100">
    <p>{guide.text}</p>
    <div className="mt-1 flex flex-wrap items-center gap-2">
      <Link to={guide.href} onClick={dismiss} className="rounded px-2 py-1 font-semibold text-blue-700 underline focus-visible:outline-2 dark:text-blue-300">{guide.action}</Link>
      <Button variant="ghost" size="sm" onClick={event => {
        const section = event.currentTarget.closest("aside");
        const next = section?.parentElement?.querySelector<HTMLElement>("a:not(aside a), button:not(aside button), [tabindex='0']");
        next?.focus();
        dismiss();
      }}>Later</Button>
    </div>
  </aside>;
}
