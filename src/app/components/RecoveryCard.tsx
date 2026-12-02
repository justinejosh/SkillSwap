import type { ReactNode } from "react";
import { Link } from "react-router";
import { Card, CardContent, CardHeader } from "./ui/card";

export const recoveryInput =
  "h-12 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100";
export const recoveryLabel =
  "ml-0.5 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400";
export const recoveryAction =
  "h-12 w-full rounded-xl bg-blue-600 text-base font-bold text-white shadow-md shadow-blue-600/20 transition-all hover:bg-blue-700 active:scale-[0.98] dark:shadow-none";
export const recoveryLink =
  "inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-blue-600 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-400";
export const recoveryHint =
  "text-xs sm:text-sm leading-relaxed text-slate-500 dark:text-slate-400";
export const recoveryAlert =
  "rounded-xl border border-red-100 bg-red-50 p-3 text-xs font-semibold text-red-700 text-center dark:border-red-900 dark:bg-red-950 dark:text-red-300";
export const recoveryStatus =
  "rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs font-medium leading-relaxed text-blue-900 text-center dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200";

export function RecoveryCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] p-6 dark:bg-slate-950">
      <Card className="w-full max-w-md sm:max-w-lg overflow-hidden rounded-3xl border-slate-200/90 bg-white shadow-lg shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900">
        <CardHeader className="space-y-3 pt-8 pb-4 text-center">
          <Link
            to="/"
            aria-label="Back to Knoxite home"
            className="mx-auto inline-flex items-center gap-2 group"
          >
            <div className="size-8 rounded-xl bg-blue-600 flex items-center justify-center text-white font-black text-base shadow-xs shadow-blue-600/20 group-hover:bg-blue-700 transition-colors">
              K
            </div>
          </Link>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-slate-100">
            {title}
          </h1>
        </CardHeader>
        <CardContent className="space-y-5 sm:px-8 sm:pb-8">
          {children}
        </CardContent>
      </Card>
    </main>
  );
}