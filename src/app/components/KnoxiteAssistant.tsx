import { useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Search } from "lucide-react";
import { Link } from "react-router";
import { faqCategories, faqQuestions, searchFaq } from "@/app/lib/knoxiteFaq";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

const suggested = faqQuestions.filter(question => question.suggested);
const textLink = "font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-100";

export function KnoxiteAssistant({ onBack, onGuide, onPractice, onNavigate }: {
  onBack: () => void;
  onGuide: () => void;
  onPractice: () => void;
  onNavigate: () => void;
}) {
  const [query, setQuery] = useState("");
  const [browse, setBrowse] = useState(false);
  const [selected, setSelected] = useState<string>();
  const openAnswer = useRef<HTMLButtonElement>(null);
  const searchField = useRef<HTMLDivElement>(null);
  const didFollow = useRef(false);
  const id = useId();
  const searching = !!query.trim();
  const results = searching ? searchFaq(query) : suggested;

  useLayoutEffect(() => searchField.current?.querySelector("input")?.focus(), []);
  useLayoutEffect(() => {
    if (didFollow.current) {
      didFollow.current = false;
      openAnswer.current?.focus();
    }
  }, [selected]);

  function questionCard(question: (typeof faqQuestions)[number]) {
    const expanded = selected === question.id;
    const answerId = id + "-" + question.id;
    return <div key={question.id} className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <h3>
        <Button variant="ghost" type="button" id={answerId + "-button"} ref={expanded ? openAnswer : undefined}
          className="h-auto min-h-11 w-full justify-between gap-3 rounded-xl px-3 py-2 text-left font-semibold whitespace-normal text-blue-700 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-slate-800"
          aria-expanded={expanded} aria-controls={answerId} onClick={() => setSelected(expanded ? undefined : question.id)}>
          {question.question}
          <ChevronDown aria-hidden="true" className={expanded ? "rotate-180" : ""} />
        </Button>
      </h3>
      <div id={answerId} hidden={!expanded} aria-labelledby={answerId + "-button"}
        className="space-y-2 border-t border-slate-200 bg-slate-50 px-3 py-3 text-sm leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
        {expanded && <>
          <p>{question.answer}</p>
          {question.links?.map(link => <Link key={link.to} to={link.to} onClick={onNavigate}
            className={textLink + " mr-3 inline-block py-1"}>{link.label}</Link>)}
          {!!question.related?.length && <div>
            <p className="text-xs font-bold">Related questions</p>
            {question.related.map(relatedId => {
              const related = faqQuestions.find(item => item.id === relatedId);
              return related && <Button key={related.id} variant="ghost" type="button"
                className={textLink + " h-auto min-h-9 w-full justify-start px-0 text-left whitespace-normal"}
                onClick={() => {
                  didFollow.current = true;
                  setQuery("");
                  setBrowse(true);
                  setSelected(related.id);
                }}>{related.question}</Button>;
            })}
          </div>}
        </>}
      </div>
    </div>;
  }

  return <div className="min-w-0 space-y-3">
    <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
      <label htmlFor={id} className="text-sm font-semibold">Search frequently asked questions</label>
      <div ref={searchField} className="relative mt-1.5">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
        <Input id={id} type="search" placeholder="Try “walang rank”" value={query}
          onChange={event => { setQuery(event.target.value); setSelected(undefined); }}
          className="min-h-10 rounded-xl border-slate-200 bg-white pl-9 dark:border-slate-700 dark:bg-slate-900" />
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-1">
      <h2 className="text-sm font-bold">{searching ? "Search results" : browse ? "All questions" : "Suggested questions"}</h2>
      {!searching && <Button variant="outline" type="button" size="sm"
        onClick={() => { setBrowse(!browse); setSelected(undefined); }}>{browse ? "Show suggested" : "Browse all topics"}</Button>}
    </div>
    {searching && <p role="status" className={results.length ? "sr-only" : "rounded-xl bg-slate-100 p-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200"}>
      {results.length ? results.length + (results.length === 1 ? " question found" : " questions found")
        : "No matching questions. Try a shorter phrase such as “swap request” or “pagsusulit”, or clear the search to browse all topics."}
    </p>}
    <div className="space-y-2">
      {!searching && browse ? faqCategories.map(category => <section key={category.title} aria-label={category.title} className="space-y-2">
        <h3 className="pt-2 text-xs font-bold text-slate-600 dark:text-slate-300">{category.title}</h3>
        {category.questions.map(questionCard)}
      </section>) : results.map(questionCard)}
    </div>
    <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
      <Button variant="outline" type="button" size="sm" onClick={onBack}><ArrowLeft aria-hidden="true" /> Back to Help</Button>
      <Button variant="ghost" type="button" size="sm" className={textLink} onClick={onGuide}>Read the swap guide</Button>
      <Button type="button" size="sm" className="bg-blue-600 text-white hover:bg-blue-700" onClick={onPractice}>Practice a skill swap</Button>
    </div>
  </div>;
}
