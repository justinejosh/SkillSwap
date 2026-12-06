type FaqPage = "/" | "/my-skills" | "/knox-hub" | "/notification" | "/chat" | "/leaderboard" | "/security" | "/privacy" | "/dashboard";
type Faq = {
  id: string;
  question: string;
  answer: string;
  aliases: string[];
  links?: { label: string; to: FaqPage }[];
  related?: string[];
  suggested?: boolean;
};

export const faqCategories: { title: string; questions: Faq[] }[] = [
  { title: "Getting started", questions: [
    { id: "start", question: "How do I start a skill swap?", suggested: true,
      answer: "Add skills you can teach and want to learn in My Skills. Find a compatible student on Dashboard or KnoxHub, then choose Request Swap. Once the request is accepted, both of you review and approve the agreement before the exchange begins.",
      aliases: ["getting started", "first exchange", "paano magsimula", "paano mag swap", "simulan ang palitan"],
      links: [{ label: "Open KnoxHub", to: "/knox-hub" }], related: ["skills", "requests"] },
  ] },
  { title: "My Skills and assessments", questions: [
    { id: "skills", question: "How do I add or manage my skills?",
      answer: "In My Skills, choose Can Teach or Want to Learn and select Add Skill. Use the remove control on a skill card to remove that entry. Add both kinds of skills so Knoxite can look for compatible students.",
      aliases: ["edit skills", "remove skill", "magdagdag ng kasanayan", "dagdag skill", "gusto matutunan"],
      links: [{ label: "Open My Skills", to: "/my-skills" }], related: ["matching", "assessment"] },
    { id: "assessment", question: "Are skill assessments required?", suggested: true,
      answer: "Basic assessments are optional and available for selected teaching skills. In My Skills, open About skills and View available assessments to check the list. Missing assessments do not affect your ability to exchange skills, your match score, or leaderboard eligibility.",
      aliases: ["basic assessment", "skill badge", "amateur", "verified badge", "pagsusulit", "kailangan ba ng exam", "wala assessment"],
      links: [{ label: "Open My Skills", to: "/my-skills" }], related: ["matching", "leaderboard"] },
  ] },
  { title: "Matching and WRMR", questions: [
    { id: "matching", question: "What makes a student compatible?",
      answer: "A compatible student teaches something you want to learn and wants to learn something you can teach. General student listings are for browsing. Look for Compatible match before requesting a swap.",
      aliases: ["reciprocal matching", "matchmaking", "hanap ka swap", "magkatugmang kasanayan", "walang match"],
      links: [{ label: "Open KnoxHub", to: "/knox-hub" }], related: ["unranked", "score"] },
    { id: "unranked", question: "Why am I unranked?", suggested: true,
      answer: "A match is unranked when some of the evidence needed for a match score is missing. You can still appear as a compatible match and request or accept a swap.",
      aliases: ["no ranking", "no match score", "bakit unranked", "walang rank", "hindi ranked"], related: ["score", "leaderboard"] },
    { id: "score", question: "How is my match score calculated?",
      answer: "WRMR uses peer ratings (50%), exchange completion (30%), and academic similarity (20%). Ratings and completion are averaged per partner first, then across partners. The score is a share of the maximum possible score.",
      aliases: ["wrmr", "score weights", "academic proximity", "match percent", "paano kinukuwenta ang score"], related: ["unranked", "leaderboard"] },
  ] },
  { title: "Requests and agreements", questions: [
    { id: "requests", question: "Where do I accept or check a swap request?",
      answer: "Open Notifications and choose Swap Requests. Incoming shows requests you can accept or decline. Sent shows requests you sent, and History shows past requests. Accepting opens the agreement stage.",
      aliases: ["incoming request", "pending request", "withdraw request", "tanggapin ang request", "may nag request", "pa accept"],
      links: [{ label: "Open Notifications", to: "/notification" }], related: ["agreement", "start"] },
    { id: "agreement", question: "How do we agree on the session plan?",
      answer: "Open the Skill Swap Agreement for the exchange. Review the skills, proposed session count, and commitments. Each student must independently approve the same version. Saving a revised proposal clears earlier approvals, so review and approve the new terms.",
      aliases: ["change session count", "pending approval", "partner proposal", "kasunduan", "paano mag approve", "hinihintay ang approval"],
      links: [{ label: "Open Dashboard", to: "/dashboard" }], related: ["chat", "confirm"] },
  ] },
  { title: "Chat and notifications", questions: [
    { id: "chat", question: "Can I message a previous swap partner?", suggested: true,
      answer: "Chat is available through an accepted skill exchange, including while you discuss the agreement. Completed and cancelled exchanges appear under Past Exchanges as read-only conversations. A new conversation requires a separate accepted exchange.",
      aliases: ["historical conversation", "read only", "past exchanges", "closed chat", "dating ka swap", "di makapag message", "lumang chat"],
      links: [{ label: "Open Chat", to: "/chat" }], related: ["requests", "confirm"] },
    { id: "notifications", question: "Where can I find exchange updates?",
      answer: "Open Notifications and select Activity for updates such as approvals, confirmations, and messages. Use Swap Requests to check incoming and sent requests.",
      aliases: ["alerts", "unread", "abisong swap", "nasaan ang notifications"],
      links: [{ label: "Open Notifications", to: "/notification" }], related: ["requests", "chat"] },
  ] },
  { title: "Session confirmation and reviews", questions: [
    { id: "confirm", question: "How do I confirm a session?", suggested: true,
      answer: "After a session takes place, open Swap Tracking for the exchange and confirm the next session in order. Your partner confirms it separately. The shared progress only advances once both confirmations are recorded.",
      aliases: ["session tracking", "mark complete", "kumpirmahin ang session", "tapos na session", "paano i-confirm"],
      links: [{ label: "Open Dashboard", to: "/dashboard" }], related: ["review", "agreement"] },
    { id: "review", question: "When can I rate my partner and finish the exchange?",
      answer: "Submit your peer evaluation once both students have confirmed every agreed session. If your review is recorded first, the exchange waits for your partner’s review. It is complete when both reviews are recorded.",
      aliases: ["peer evaluation", "submit review", "rating stars", "give feedback", "magbigay ng rating", "kailan tapos ang swap"], related: ["confirm", "leaderboard"] },
  ] },
  { title: "Leaderboards", questions: [
    { id: "leaderboard", question: "How do I qualify for the leaderboard?",
      answer: "Leaderboards require validated completed exchanges with at least two distinct partners and reliable rating and completion evidence. Top Mentors compares partner-balanced ratings. Most Active compares distinct partners, then completion. Repeat exchanges with one partner do not add a distinct partner.",
      aliases: ["top mentors", "most active", "leaderboard eligibility", "ranggo", "paano mapasama sa leaderboard"],
      links: [{ label: "Open Leaderboard", to: "/leaderboard" }], related: ["score", "review"] },
  ] },
  { title: "Safety and account security", questions: [
    { id: "report", question: "How do I report a student?", suggested: true,
      answer: "Use Report Concern on the student’s profile or a supported exchange screen. Choose a reason and describe what happened. You can submit a text-only report. If Supporting Evidence is available, you can attach one JPEG, PNG, or WebP image up to 5 MiB for authorized administrators to review.",
      aliases: ["photo evidence", "screenshot attachment", "i report", "ireport", "magsumbong", "ulat", "ebidensya", "larawan"],
      related: ["safety"] },
    { id: "safety", question: "How do I leave an unsafe exchange?",
      answer: "In Swap Tracking, choose Cancel Exchange and use the safety concern option. You can leave immediately without waiting for approval. The report is private and the partner receives a cancellation notice without the report details. If an attachment fails, you can still cancel with a text-only report.",
      aliases: ["protected cancellation", "harassment", "cancel swap", "kanselahin", "hindi ligtas", "panliligalig", "unsafe partner"],
      links: [{ label: "Open Dashboard", to: "/dashboard" }], related: ["report"] },
    { id: "security", question: "Where do I manage account security?",
      answer: "Open Account Security from the Dashboard account menu. There you can check your sign-in methods and active sessions, manage notification sound, and update your password if your account supports it.",
      aliases: ["change password", "active sessions", "google sign in", "seguridad", "palitan password", "mga naka login"],
      links: [{ label: "Open Account Security", to: "/security" }], related: ["delete"] },
    { id: "delete", question: "How do I delete my account?", suggested: true,
      answer: "Self-service deletion is available only if Account Security shows Delete Account in the Danger Zone. If it is absent, self-service deletion is unavailable. When available, it requires typing DELETE and confirming your identity. Historical exchange or moderation records may be retained.",
      aliases: ["permanent deletion", "danger zone", "tanggalin ang account", "burahin account", "paano mag delete ng account"],
      links: [{ label: "Open Account Security", to: "/security" }, { label: "Read the Privacy Notice", to: "/privacy" }], related: ["security"] },
  ] },
];

export const faqQuestions = faqCategories.flatMap(category => category.questions);

const stopWords = new Set(["a", "an", "ang", "ako", "are", "ba", "can", "do", "does", "how", "i", "in", "is", "ko", "mag", "me", "my", "na", "ng", "of", "paano", "sa", "the", "to", "what", "when", "where", "why", "you"]);

function words(value: string) {
  return (value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(word => !stopWords.has(word));
}

const searchIndex = faqQuestions.map(question => ({
  question,
  terms: [question.question, ...question.aliases].map(words),
}));

export function searchFaq(query: string) {
  const tokens = [...new Set(words(query))];
  if (!tokens.length) return [];
  return searchIndex.map(({ question, terms }) => {
    const vocabulary = terms.flat();
    const matched = tokens.filter(token => vocabulary.some(word => word === token || (token.length >= 3 && word.startsWith(token)))).length;
    const exact = terms.some(phrase => phrase.join(" ") === tokens.join(" "));
    return { question, score: exact ? matched + 100 : matched };
  }).filter(result => result.score > 0).sort((first, second) => second.score - first.score).map(result => result.question);
}
