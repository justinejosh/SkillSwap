import { useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, GraduationCap, Search } from "lucide-react";
import { Link } from "react-router";
import { useStudentFeatureAvailability, type StudentFeature } from "@/app/lib/studentFeatureAvailability";
import { faqCategories, faqQuestions, searchFaq } from "@/app/lib/knoxiteFaq";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

const suggested = faqQuestions.filter(question => question.suggested);
const textLink = "font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-100";

export function KnoxiteAssistant({ scrollClass, onGuide, onPractice, onNavigate }: {
  scrollClass: string;
  onGuide: () => void;
  onPractice: () => void;
  onNavigate: () => void;
}) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("suggested");
  const [selected, setSelected] = useState<string>();
  const openAnswer = useRef<HTMLButtonElement>(null);
  const searchField = useRef<HTMLDivElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const didFollow = useRef(false);
  const id = useId();
  const searching = !!query.trim();
  const results = searching ? searchFaq(query) : suggested;

  useLayoutEffect(() => searchField.current?.querySelector("input")?.focus(), []);
  useLayoutEffect(() => {
    if (scrollArea.current) scrollArea.current.scrollTop = 0;
  }, [query, tab]);
  useLayoutEffect(() => {
    if (didFollow.current) {
      didFollow.current = false;
      openAnswer.current?.focus();
    }
  }, [selected]);

  function questionCard(question: (typeof faqQuestions)[number]) {
    const expanded = selected === question.id;
    const answerId = id + "-" + question.id;
    return <div key={question.id} className="border-b border-slate-200 last:border-b-0 dark:border-slate-700">
      <h3>
        <Button variant="ghost" type="button" id={answerId + "-button"} ref={expanded ? openAnswer : undefined}
          className="h-auto min-h-11 w-full justify-between gap-3 rounded-xl px-3 py-2 text-left font-semibold whitespace-normal text-slate-900 hover:bg-slate-100 aria-expanded:bg-blue-50 aria-expanded:text-blue-800 dark:text-slate-100 dark:hover:bg-slate-800 dark:aria-expanded:bg-blue-950/50 dark:aria-expanded:text-blue-200"
          aria-expanded={expanded} aria-controls={answerId} onClick={() => setSelected(expanded ? undefined : question.id)}>
          {question.question}
          <ChevronDown aria-hidden="true" className={expanded ? "rotate-180 motion-safe:transition-transform" : "motion-safe:transition-transform"} />
        </Button>
      </h3>
      <div id={answerId} hidden={!expanded} aria-labelledby={answerId + "-button"}
        className="mb-2 space-y-2 rounded-xl bg-slate-50 px-3 py-3 text-sm leading-relaxed text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
        {expanded && <>
          {question.answer && <p>{question.answer}</p>}
          {question.capability && <FeatureGuidance feature={question.capability} />}
          {question.links?.map(link => <Link key={link.to} to={link.to} onClick={onNavigate}
            className={textLink + " mr-3 inline-block py-1"}>{link.label}</Link>)}
          {!!question.related?.length && <div>
            <p className="text-xs font-bold">Related questions</p>
            {question.related.map(relatedId => {
              const related = faqQuestions.find(item => item.id === relatedId);
              return related && <Button key={related.id} variant="ghost" type="button"
                className="h-auto min-h-9 w-full justify-between gap-2 rounded-lg px-2 text-left whitespace-normal text-blue-700 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-slate-800"
                onClick={() => {
                  didFollow.current = true;
                  setQuery("");
                  setTab("all");
                  setSelected(related.id);
                }}>{related.question}<ArrowRight aria-hidden="true" /></Button>;
            })}
          </div>}
        </>}
      </div>
    </div>;
  }

  const searchContent = <>
    <h2 className="px-3 pt-1 text-xs font-bold text-slate-600 dark:text-slate-300">Search results</h2>
    <p role="status" className={results.length ? "sr-only" : "rounded-xl bg-slate-100 p-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200"}>
      {results.length ? results.length + (results.length === 1 ? " question found" : " questions found")
        : "No matching questions. Try a shorter phrase such as “swap request” or “pagsusulit”, or clear the search to browse all topics."}
    </p>
    {results.map(questionCard)}
  </>;

  return <>
    <Tabs value={tab} onValueChange={next => { setTab(next); setSelected(undefined); }}
      className="min-h-0 min-w-0 flex-1 gap-0">
      <div className="shrink-0 space-y-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-700">
        <label htmlFor={id} className="sr-only">Search frequently asked questions</label>
        <div ref={searchField} className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <Input id={id} type="search" placeholder="Search for help…" value={query}
            onChange={event => { setQuery(event.target.value); setSelected(undefined); }}
            className="min-h-10 rounded-xl border-slate-200 bg-white pl-9 dark:border-slate-700 dark:bg-slate-900" />
        </div>
        <TabsList aria-label="FAQ views" className="w-full bg-slate-100 dark:bg-slate-800">
          <TabsTrigger value="suggested" className="rounded-lg data-[state=active]:bg-blue-600 data-[state=active]:text-white dark:data-[state=active]:bg-blue-600 dark:data-[state=active]:text-white">Suggested</TabsTrigger>
          <TabsTrigger value="all" className="rounded-lg data-[state=active]:bg-blue-600 data-[state=active]:text-white dark:data-[state=active]:bg-blue-600 dark:data-[state=active]:text-white">All Topics</TabsTrigger>
        </TabsList>
      </div>
      <div key={tab} ref={scrollArea} data-help-scroll className={scrollClass + " px-3 py-2"}>
        <TabsContent value="suggested">
          {searching ? searchContent : suggested.map(questionCard)}
        </TabsContent>
        <TabsContent value="all">
          {searching ? searchContent : faqCategories.map(category => <section key={category.title} aria-label={category.title}>
            <h2 className="px-3 pb-1 pt-3 text-xs font-bold text-slate-600 dark:text-slate-300">{category.title}</h2>
            {category.questions.map(questionCard)}
          </section>)}
        </TabsContent>
      </div>
    </Tabs>
    <footer data-help-footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-3 py-2 dark:border-slate-700">
      <Button variant="ghost" type="button" size="sm" className="mr-auto text-blue-700 dark:text-blue-300" onClick={onGuide}>Read the swap guide</Button>
      <Button type="button" size="sm" className="bg-blue-600 text-white hover:bg-blue-700" onClick={onPractice}>
        <GraduationCap aria-hidden="true" /> Practice a Skill Swap
      </Button>
    </footer>
  </>;
}

function FeatureGuidance({ feature }: { feature: StudentFeature }) {
  const availability = useStudentFeatureAvailability(feature);
  if (availability === "checking") {
    return <p role="status">Checking {feature === "evidence" ? "photo attachments" : "self-service deletion"}…</p>;
  }
  if (feature === "evidence") {
    if (availability === "enabled") {
      return <p>You can optionally attach one JPEG, PNG, or WebP image up to 5 MiB. Only authorized administrators can review the attachment.</p>;
    }
    return <p>{availability === "disabled" ? "Photo attachments are turned off." : "Knoxite could not check whether photo attachments are available."}</p>;
  }
  if (availability === "enabled") {
    return <p>Open Account Security and select Delete Account under the Danger Zone. Type DELETE and verify your identity to confirm permanent account deletion. Some historical exchange and moderation records may be kept.</p>;
  }
  if (availability === "disabled") return <p>Self-service account deletion is turned off. Read the Privacy Notice for privacy-request guidance.</p>;
  if (availability === "cannotVerifyIdentity") return <p>Knoxite cannot verify your identity for self-service deletion on this account. Read the Privacy Notice for privacy-request guidance.</p>;
  return <p>Knoxite could not check self-service deletion for your account. Try again later or read the Privacy Notice for privacy-request guidance.</p>;
}
