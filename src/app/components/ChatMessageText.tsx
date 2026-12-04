import { Fragment } from "react";

const candidate = /(?:[a-z][a-z\d+.-]*:[^\s<>]+|(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+(?:com|org|net|edu|gov|io|ph|dev|app|info|me)(?![\w-])(?:[/?#][^\s<>]*)?)/gi;

function safeUrl(value: string) {
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : "https://" + value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password
      && value.indexOf("\\") === -1 && (!/^[a-z][a-z\d+.-]*:/i.test(value) || /^https?:\/\//i.test(value))
      ? url.href : null;
  } catch { return null; }
}

export function ChatMessageText({ content }: { content: string }) {
  const parts = [];
  let cursor = 0;
  for (const match of content.matchAll(candidate)) {
    const start = match.index!;
    if (start && /[\w@./-]/.test(content[start - 1])) continue;
    let value = match[0].replace(/[.,!?;:'"’”]+$/u, "");
    while (value.endsWith(")") && (value.match(/\)/g)?.length || 0) > (value.match(/\(/g)?.length || 0))
      value = value.slice(0, -1);
    const href = safeUrl(value);
    if (!href) continue;
    parts.push(<Fragment key={start}>{content.slice(cursor, start)}<a href={href} target="_blank"
      rel="noopener noreferrer" className="underline underline-offset-2 focus-visible:outline-2">{value}</a></Fragment>);
    cursor = start + value.length;
  }
  return <>{parts}{content.slice(cursor)}</>;
}
