import { createContext, useContext, type Dispatch, type SetStateAction, type MouseEvent } from "react";
import type { ChatSummary, Notice } from "./StudentNotifications";

export type ChatTarget = Pick<ChatSummary, "swapId" | "partner">;
type ChatWorkspace = {
  openChat: (target: ChatTarget, beforeExpand?: () => Promise<void>) => void;
  drafts: Record<string, string>;
  setDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  sending: string[];
  setSending: Dispatch<SetStateAction<string[]>>;
  inFlight: Set<string>;
  attempts: Map<string, string>;
};

export const ChatWorkspaceContext = createContext<ChatWorkspace | null>(null);
export const useChatWorkspace = () => useContext(ChatWorkspaceContext);

export function useOpenNotificationChat() {
  const workspace = useChatWorkspace();
  return (notice: Notice, event: MouseEvent<HTMLAnchorElement>) => {
    if (!workspace || !notice.floatingChat || !notice.swapId || !notice.href.startsWith("/chat?") ||
        event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const params = new URLSearchParams(notice.href.slice(6));
    const partnerId = params.get("partnerId");
    if (!partnerId || params.get("swapId") !== notice.swapId) return;
    event.preventDefault();
    workspace.openChat({ swapId: notice.swapId, partner: { id: partnerId, name: "Swap partner", avatarUrl: null } });
  };
}
