import { createContext, useContext, type Dispatch, type SetStateAction } from "react";
import type { ChatSummary } from "./StudentNotifications";

type ChatWorkspace = {
  openChat: (summary: ChatSummary) => void;
  drafts: Record<string, string>;
  setDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  sending: string[];
  setSending: Dispatch<SetStateAction<string[]>>;
  inFlight: Set<string>;
  attempts: Map<string, string>;
};

export const ChatWorkspaceContext = createContext<ChatWorkspace | null>(null);
export const useChatWorkspace = () => useContext(ChatWorkspaceContext);
