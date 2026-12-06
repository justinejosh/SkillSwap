import { useState } from "react";
import { api } from "@/app/lib/api";
import { Button } from "@/app/components/ui/button";
import { AdminConfirm } from "./AdminUI";

const outcomes = {
  PROTECTED: { label: "Protected cancellation", effect: "Exclude both participants." },
  MISCONDUCT_CONFIRMED: { label: "Misconduct confirmed", effect: "Exclude the reporter. Count an eligible cancellation for the responsible participant." },
  INSUFFICIENT_EVIDENCE: { label: "Insufficient evidence", effect: "Exclude both participants without a finding of misconduct." },
  MALICIOUS_REPORT: { label: "Deliberately malicious report", effect: "Exclude the reported student. Count an eligible cancellation for the reporter." },
};

type Outcome = keyof typeof outcomes;
type Message = { id: string; senderId: string; content: string; createdAt: string };
type Evidence = { messages: Message[]; hasOlder: boolean; decisionReason?: string; requestMessage?: string | null };

export function SafetyReportReview({ report, busy, action }: {
  report: { id: string; status: string; reporter: { id: string }; safetyCancellation: { outcome: Outcome | null } };
  busy: boolean;
  action: (work: () => Promise<unknown>, message: string) => Promise<void>;
}) {
  const [outcome, setOutcome] = useState<Outcome>("PROTECTED");
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState<Evidence>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const previous = report.safetyCancellation.outcome;
  const decision = outcomes[outcome];

  async function load(older = false) {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const messages = evidence?.messages ?? [];
      const cursor = older && messages.length ? "?before=" + encodeURIComponent(messages[messages.length - 1].id) : "";
      const response = await api<Evidence>(`/admin/reports/${report.id}/safety-evidence${cursor}`);
      setEvidence(older ? { ...response, messages: [...messages, ...response.messages] } : response);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not load exchange evidence.");
    } finally { setLoading(false); }
  }

  return <div className="space-y-3 text-sm">
    <p>{previous ? outcomes[previous].label + ". " + outcomes[previous].effect : "Safety cancellation under review. Both participants’ affected metrics are on hold."}</p>
    {error && <p role="alert">{error}</p>}
    <Button size="sm" variant="outline" disabled={loading} onClick={() => evidence ? setEvidence(undefined) : void load()}>
      {loading ? "Loading evidence…" : evidence ? "Hide exchange evidence" : "Inspect exchange evidence"}
    </Button>
    {evidence && <div className="space-y-2">
      {evidence.requestMessage && <p className="whitespace-pre-wrap break-words">Original request · {evidence.requestMessage}</p>}
      {evidence.decisionReason && <p className="whitespace-pre-wrap break-words">Private decision reason · {evidence.decisionReason}</p>}
      {!evidence.messages.length && <p>No exchange messages.</p>}
      {!!evidence.messages.length && <ol aria-label="Exchange messages, newest first" className="max-h-64 space-y-2 overflow-y-auto">
        {evidence.messages.map(message => <li key={message.id} className="whitespace-pre-wrap break-words">
          <span className="font-semibold">{message.senderId === report.reporter.id ? "Reporter" : "Other participant"}</span>
          {" · "}{new Date(message.createdAt).toLocaleString()}<p>{message.content}</p>
        </li>)}
      </ol>}
      {evidence.hasOlder && <Button size="sm" variant="outline" disabled={loading} onClick={() => void load(true)}>Load older messages</Button>}
    </div>}
    {report.status === "PENDING" && <>
      <label className="block">Safety finding
        <select className="ml-2 max-w-full" value={outcome} onChange={event => setOutcome(event.target.value as Outcome)}>
          {Object.entries(outcomes).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
        </select>
      </label>
      <p>{decision.effect} Eligible cancellations must still meet exchange integrity rules. Account sanctions follow the existing moderation process.</p>
      <label className="block">Private decision reason
        <textarea className="mt-2 w-full" maxLength={250} value={reason} onChange={event => setReason(event.target.value)} />
      </label>
      <AdminConfirm label="Record Safety Decision" disabled={busy || !reason.trim()} title="Record this safety decision?"
        description={decision.effect}
        onConfirm={() => action(() => api(`/admin/reports/${report.id}/safety-decision`, {
          method: "PATCH", body: JSON.stringify({ outcome, reason }),
        }), "Safety decision recorded.")} />
    </>}
  </div>;
}
