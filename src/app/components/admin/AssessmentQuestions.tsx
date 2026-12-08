import { useState } from "react";
import { Check, LockKeyhole } from "lucide-react";
import { Button } from "../ui/button";
import { AuditDetails } from "./AdminUI";

type Question = {
  kind?: string; prompt?: string; competency?: string; rubric?: string; explanation?: string; points?: number;
  options?: { text: string; isCorrect?: boolean }[];
};

export function AssessmentQuestions({ items }: { items: unknown }) {
  const [index, setIndex] = useState(0);
  if (!Array.isArray(items) || !items.length) return <p>No stored questions are available for this version.</p>;
  const position = Math.min(index, items.length - 1);
  const question: Question = items[position] ?? {};
  const options = Array.isArray(question.options) ? question.options : [];
  const type = question.kind === "MULTIPLE_CHOICE" ? "Multiple choice" : question.kind === "APPLIED_CHOICE" ? "Applied choice" : "Type unavailable";
  return <section aria-label="Private assessment questions" className="space-y-3">
    <p className="flex items-center gap-2 rounded-lg bg-[var(--admin-soft)] p-3 text-sm"><LockKeyhole className="size-4" aria-hidden="true" />Administrator-only question content</p>
    <article className="admin-panel space-y-4" aria-labelledby="private-question">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] pb-3">
        <h3 id="private-question" aria-live="polite">Question {position + 1} of {items.length}</h3><span>{type}</span>
      </div>
      <p className="whitespace-pre-wrap font-semibold [overflow-wrap:anywhere]">{question.prompt || "Prompt unavailable"}</p>
      {options.length ? <ol aria-label="Answer options" className="space-y-2">
        {options.map((option, i) => <li key={i} className={`flex flex-wrap items-start gap-2 rounded-lg border p-2.5 ${option.isCorrect === true
          ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100"
          : "border-[var(--admin-line)] bg-[var(--admin-soft)]"}`}>
          <span className="shrink-0 font-semibold">{String.fromCharCode(65 + i)}.</span>
          <span className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{option.text || "Option unavailable"}</span>
          {option.isCorrect === true && <span className="inline-flex items-center gap-1 text-sm font-semibold"><Check className="size-4" aria-hidden="true"/>Correct answer</span>}
        </li>)}
      </ol> : <p>No answer options are recorded.</p>}
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {([["Explanation", question.explanation], ["Competency", question.competency], ["Rubric", question.rubric], ["Points", question.points]] as const)
          .map(([label, value]) => value != null && value !== "" && <div key={label}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{value}</dd></div>)}
      </dl>
      <div className="flex flex-wrap justify-between gap-2 border-t border-[var(--admin-line)] pt-3">
        <Button type="button" variant="outline" disabled={position === 0} onClick={() => setIndex(position - 1)}>Previous question</Button>
        <Button type="button" disabled={position === items.length - 1} onClick={() => setIndex(position + 1)}>Next question</Button>
      </div>
    </article>
    <AuditDetails references={[]}><pre className="whitespace-pre-wrap [overflow-wrap:anywhere]">{JSON.stringify(question, null, 2)}</pre></AuditDetails>
  </section>;
}
