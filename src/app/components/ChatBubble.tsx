import type { ReactNode } from "react";

export function ChatBubble({ own, children, meta }: { own: boolean; children: ReactNode; meta?: ReactNode }) {
  return <div className={`flex ${own ? "justify-end" : "justify-start"}`}>
    <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 shadow-2xs md:max-w-[65%] ${
      own ? "rounded-br-sm bg-blue-600 text-white" : "rounded-bl-sm bg-slate-200/90 dark:bg-slate-800"
    }`}>
      <p className="whitespace-pre-wrap text-sm font-normal leading-relaxed [overflow-wrap:anywhere]">{children}</p>
      {meta && <span className={`mt-1 block text-[10px] font-medium ${own ? "text-right text-blue-100" : "text-slate-600 dark:text-slate-400"}`}>{meta}</span>}
    </div>
  </div>;
}
