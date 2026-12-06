export const practiceSteps = [
  "Find a compatible student",
  "Send a swap request",
  "Swap request accepted",
  "Review your agreement",
  "Coordinate through Chat",
  "Teach and learn with your partner",
  "Session confirmations",
  "Rate your swap partner",
] as const;

const sampleMessage = "Can we meet Tuesday after class? Let’s take turns demonstrating and practicing. I’ll bring a sample presentation.";

type PracticeState = {
  step: number;
  request: "choose" | "draft" | "pending" | "accepted";
  note: string;
  sessions: number;
  termsAccepted: boolean;
  approval: "draft" | "waiting" | "active";
  messageDraft: string;
  sentMessage: string | null;
  conducted: number;
  confirmed: number;
  ownConfirmation: boolean;
  rating: number;
  comment: string;
  review: "draft" | "waiting" | "complete";
};

export const initialPractice: PracticeState = {
  step: 0,
  request: "choose",
  note: "Hi Mika! I saw we have matching skills. Would you be interested in swapping?",
  sessions: 1,
  termsAccepted: false,
  approval: "draft",
  messageDraft: sampleMessage,
  sentMessage: null,
  conducted: 0,
  confirmed: 0,
  ownConfirmation: false,
  rating: 0,
  comment: "",
  review: "draft",
};

export type PracticeAction =
  | { type: "next" | "previous" | "restart" | "choose" | "cancel-request" | "send-request" |
      "accept-request" | "approve" | "revise" | "partner-approve" | "send-message" | "conduct" |
      "confirm" | "partner-confirm" | "review" | "partner-review" }
  | { type: "note" | "message" | "comment"; text: string }
  | { type: "sessions" | "rating"; value: number }
  | { type: "terms"; checked: boolean };

export function canAdvancePractice(state: PracticeState) {
  switch (state.step) {
    case 0: return state.request !== "choose";
    case 1: return state.request === "pending" || state.request === "accepted";
    case 2: return state.request === "accepted";
    case 3: return state.approval === "active";
    case 4: return state.sentMessage !== null;
    case 5: return state.conducted > 0;
    case 6: return state.confirmed === state.sessions;
    default: return false;
  }
}

export function advancePractice(state: PracticeState, action: PracticeAction): PracticeState {
  const { step } = state;
  switch (action.type) {
    case "restart": return initialPractice;
    case "previous": return step > 0 ? { ...state, step: step - 1 } : state;
    case "next": return canAdvancePractice(state) ? { ...state, step: step + 1 } : state;
    case "choose": return step === 0 && (state.request === "choose" || state.request === "draft")
      ? { ...state, step: 1, request: "draft" } : state;
    case "cancel-request": return step === 1 && state.request === "draft" ? { ...state, step: 0 } : state;
    case "note": return step === 1 && state.request === "draft" ? { ...state, note: action.text } : state;
    case "send-request": return step === 1 && state.request === "draft" ? { ...state, request: "pending" } : state;
    case "accept-request": return step === 2 && state.request === "pending" ? { ...state, request: "accepted" } : state;
    case "sessions": return step === 3 && state.approval === "draft" && [1, 2, 3].includes(action.value)
      ? { ...state, sessions: action.value, termsAccepted: action.value === state.sessions && state.termsAccepted } : state;
    case "terms": return step === 3 && state.approval === "draft" ? { ...state, termsAccepted: action.checked } : state;
    case "approve": return step === 3 && state.approval === "draft" && state.termsAccepted
      ? { ...state, approval: "waiting" } : state;
    case "revise": return step === 3 && state.approval === "waiting"
      ? { ...state, approval: "draft", termsAccepted: false } : state;
    case "partner-approve": return step === 3 && state.approval === "waiting" ? { ...state, approval: "active" } : state;
    case "message": return step === 4 && state.sentMessage === null ? { ...state, messageDraft: action.text } : state;
    case "send-message": return step === 4 && state.sentMessage === null && state.messageDraft.trim()
      ? { ...state, sentMessage: state.messageDraft.trim(), messageDraft: "" } : state;
    case "conduct": {
      const canConduct = step === 5 ? state.conducted === 0
        : step === 6 && state.conducted === state.confirmed && state.conducted < state.sessions;
      return canConduct ? { ...state, conducted: state.conducted + 1 } : state;
    }
    case "confirm": return step === 6 && state.conducted > state.confirmed && !state.ownConfirmation
      ? { ...state, ownConfirmation: true } : state;
    case "partner-confirm": return step === 6 && state.ownConfirmation
      ? { ...state, ownConfirmation: false, confirmed: state.confirmed + 1 } : state;
    case "rating": return step === 7 && state.review === "draft" && [1, 2, 3, 4, 5].includes(action.value)
      ? { ...state, rating: action.value } : state;
    case "comment": return step === 7 && state.review === "draft" ? { ...state, comment: action.text } : state;
    case "review": return step === 7 && state.confirmed === state.sessions && state.review === "draft" && state.rating > 0
      ? { ...state, review: "waiting" } : state;
    case "partner-review": return step === 7 && state.review === "waiting" ? { ...state, review: "complete" } : state;
  }
}

export function practiceGuidance(state: PracticeState): string {
  switch (state.step) {
    case 0: return state.request === "pending" || state.request === "accepted"
      ? "You already sent Mika a request. Continue to see its status."
      : "Open Mika’s practice profile or select Request Swap to review the skills you’ll exchange.";
    case 1: return state.request === "draft" ? "Review both skills and the introductory note before sending."
      : "Your request has been sent. Continue to see how a partner responds.";
    case 2: return state.request === "accepted" ? "Open the agreement to plan your exchange."
      : "The receiving student decides whether to accept. Simulate Mika accepting the request.";
    case 3: return state.approval === "active" ? "Both approvals are recorded. Continue to Chat to coordinate."
      : state.approval === "waiting" ? "Your approval is recorded. Simulate Mika approving these same terms."
        : "Choose a session count, review the commitments, and submit your own approval.";
    case 4: return state.sentMessage ? "Mika replied. Continue to practice what happens during a session."
      : "Use Chat to arrange when to meet, how to learn, and what materials to bring.";
    case 5: return state.conducted > 0 ? "Your first practice session is complete. Continue to Swap Tracking."
      : "Shape the session together. Take turns teaching, asking questions, and practicing.";
    case 6: return state.confirmed === state.sessions ? "Both students confirmed every session. You can now review the exchange."
      : state.ownConfirmation ? "Your confirmation is recorded. Mika confirms the same session separately."
        : state.conducted === state.confirmed ? "Simulate completing the next session before confirming it."
          : "Confirm this session after it has taken place. Start with the earliest unconfirmed session.";
    default: return state.review === "complete" ? "Finish to return to the page where you started."
      : state.review === "waiting" ? "Your review is recorded. Mika submits a separate evaluation."
        : "Choose a rating and submit your own review. Both reviews are required to complete the exchange.";
  }
}
