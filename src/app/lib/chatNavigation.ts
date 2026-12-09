import { useLocation } from "react-router";

export function chatHistoryIndex(): number | undefined {
  const index = window.history.state?.idx;
  return Number.isSafeInteger(index) && index >= 0 ? index : undefined;
}

export function useChatEntryState() {
  const { pathname, search, hash } = useLocation();
  return { chatOrigin: { href: pathname + search + hash, index: chatHistoryIndex() } };
}
