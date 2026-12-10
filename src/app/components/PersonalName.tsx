import type { ReactNode } from "react";

export function PersonalName({ children }: { children: ReactNode }) {
  return <span className="knoxite-person-name">{children}</span>;
}

export function NoticeTitle({ kind, title }: { kind: string; title: string }) {
  const prefix = "New message from ";
  return kind === "message" && title.startsWith(prefix)
    ? <>{prefix}<PersonalName>{title.slice(prefix.length)}</PersonalName></>
    : title;
}
