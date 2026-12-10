import { personalNameHint } from "@/app/lib/personalName";

export function NameFieldFeedback({ id, error }: { id: string; error: string }) {
  return <div id={id}>
    <p className="text-sm text-slate-600 dark:text-slate-300">{personalNameHint}</p>
    {error && <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-300">{error}</p>}
  </div>;
}
