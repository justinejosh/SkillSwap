import assert from "node:assert/strict";
import test from "node:test";
import { accountDeletionSettings, deletedAccountEmail, identityFingerprint, isDeletedAccountEmail } from "../services/deletedAccounts";
import { aggregateMetrics, MetricOutcome } from "../services/userMetrics";
import { safetyDecision } from "../services/safetyCancellation";
import { wrmr } from "../services/wrmr";
import { leaderboardEligibility } from "../services/leaderboards";

const now = new Date("2026-01-01T00:00:00Z");
const completed = (receiverId: string): MetricOutcome => ({
  requesterId: "student", receiverId, status: "COMPLETED", integrityVerified: true,
  requesterApprovedAt: now, receiverApprovedAt: now, completedAt: now, sessions: 1,
  requesterSessions: 1, receiverSessions: 1,
  reviews: [
    { reviewerId: "student", revieweeId: receiverId, rating: 5, isValidated: true },
    { reviewerId: receiverId, revieweeId: "student", rating: 5, isValidated: true },
  ],
});
const cancelled = (cancellation?: MetricOutcome["cancellation"]): MetricOutcome => ({
  ...completed("new-partner"), status: "CANCELLED", completedAt: null, requesterSessions: 0, receiverSessions: 0,
  reviews: [], cancellation,
});

test("neutral cancellations change neither completion nor evidence counts, WRMR, or leaderboard eligibility", () => {
  const rounds = Array.from({ length: 9 }, (_, index) => completed("partner-" + index));
  const before = aggregateMetrics(["student"], rounds).get("student")!;
  for (const decision of [
    { requesterEligible: false, receiverEligible: false },
    safetyDecision("PROTECTED", true),
    safetyDecision("INSUFFICIENT_EVIDENCE", true),
    safetyDecision("MISCONDUCT_CONFIRMED", true),
  ]) {
    const after = aggregateMetrics(["student", "new-partner"], [...rounds, cancelled(decision)]);
    assert.deepEqual(after.get("student"), before);
    assert.equal(after.get("student")!.completionRate, 1);
    assert.deepEqual(wrmr(before.averageRating, before.completionRate, 0.5), wrmr(after.get("student")!.averageRating, after.get("student")!.completionRate, 0.5));
  }
  const noEvidence = aggregateMetrics(["student"], [cancelled(safetyDecision("INSUFFICIENT_EVIDENCE", true))]).get("student")!;
  assert.equal(noEvidence.completionRate, null);
  assert.equal(noEvidence.uniqueConcludedPartners, 0);
  assert.equal(leaderboardEligibility(noEvidence).eligible, false);

  const ordinary = aggregateMetrics(["student"], [...rounds, cancelled()]).get("student")!;
  assert.equal(ordinary.rawCompletionRate, .9);
  assert.equal(ordinary.uniqueConcludedPartners, 10);
  const attributable = aggregateMetrics(["student", "new-partner"], [cancelled(safetyDecision("MISCONDUCT_CONFIRMED", true))]);
  assert.equal(attributable.get("new-partner")!.completionRate, 0);
  assert.equal(attributable.get("student")!.completionRate, null);
});

test("deletion requires approved configuration while keyed identity restrictions keep their independent configuration", () => {
  const key = "synthetic-only-fingerprint-key-".repeat(2);
  assert.equal(accountDeletionSettings({}).enabled, false);
  assert.throws(() => accountDeletionSettings({ ACCOUNT_DELETION_ENABLED: "true" }), /fingerprint/);
  assert.throws(() => accountDeletionSettings({ ACCOUNT_DELETION_ENABLED: "true", ACCOUNT_DELETION_FINGERPRINT_KEY: key }), /privacy reference/);
  assert.equal(accountDeletionSettings({ ACCOUNT_DELETION_FINGERPRINT_KEY: key }).fingerprintKey, key);
  assert.equal(isDeletedAccountEmail(deletedAccountEmail("old-user")), true);
  assert.equal(identityFingerprint(key, "EMAIL", " Student@fixture.invalid "), identityFingerprint(key, "EMAIL", "student@fixture.invalid"));
  assert.notEqual(identityFingerprint(key, "GOOGLE", "Student"), identityFingerprint(key, "GOOGLE", "student"));
  assert.notEqual(identityFingerprint(key, "EMAIL", "student"), identityFingerprint(key, "GOOGLE", "student"));
});
