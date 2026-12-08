import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import { createApp } from "../app";
import { loadConfig } from "../lib/config";
import { compareMentors } from "../services/leaderboards";

test("mentor ranking uses full precision, distinct validated partners, then stable ID", () => {
  const rows = [
    { id: "a-fewer", rating: 4.71, uniqueRatingPartners: 2, reviews: 40 },
    { id: "b-diverse", rating: 4.71, uniqueRatingPartners: 3, reviews: 3 },
    { id: "c-tied", rating: 4.71, uniqueRatingPartners: 3, reviews: 20 },
    { id: "z-higher", rating: 4.74, uniqueRatingPartners: 2, reviews: 2 },
  ];
  assert.equal(rows[0].rating.toFixed(1), rows[3].rating.toFixed(1));
  const expected = ["z-higher", "b-diverse", "c-tied", "a-fewer"];
  assert.deepEqual([...rows].sort(compareMentors).map(row => row.id), expected);
  assert.deepEqual([...rows].reverse().sort(compareMentors).map(row => row.id), expected);
});
import { googleTestEnvironment } from "./googleFixture";

test("both leaderboards exclude legacy malformed addresses without changing metrics or leaking email", async () => {
  const config = loadConfig({ ...googleTestEnvironment(), GOOGLE_SIGN_IN_ENABLED: "false", INSTITUTION_EMAIL_DOMAINS: "student.fatima.edu.ph" });
  const candidates = [
    { id: "valid", email: "aasample1234lag@student.fatima.edu.ph" },
    { id: "wide", email: "ccsample1234lag@student.fatima.edu.ph" },
    { id: "wide-z", email: "ddsample1234lag@student.fatima.edu.ph" },
    { id: "invalid", email: "legacylag@student.fatima.edu.ph" },
    { id: "new", email: "bbsample1234lag@student.fatima.edu.ph" },
  ].map((u) => ({ ...u, name: "Synthetic " + u.id, avatarUrl: null, bio: "", program: null, yearLevel: null, yearLevelId: null, offeringLinks: [], wantedSkills: [] }));
  const outcomes = candidates.filter((u) => u.id !== "new").flatMap((u) => (
    u.id === "valid" ? ["partner-one", "partner-one", "partner-one", "partner-two"] :
    u.id === "wide-z" ? ["partner-one", "partner-one", "partner-two", "partner-three"] :
    ["wide", "wide-z"].includes(u.id) ? ["partner-one", "partner-two", "partner-three"] :
    ["partner-one", "partner-two"]
  ).map((partner) => ({
    requesterId: u.id, receiverId: partner, status: "COMPLETED", integrityVerified: true,
    requesterApprovedAt: new Date(), receiverApprovedAt: new Date(), completedAt: new Date(),
    sessions: 1, requesterSessions: 1, receiverSessions: 1,
    reviews: [{ reviewerId: partner, revieweeId: u.id, rating: 5, isValidated: true }, { reviewerId: u.id, revieweeId: partner, rating: 5, isValidated: true }],
  })));
  const db: any = {
    authSession: { findFirst: async () => ({ id: "session", user: { id: "valid", email: candidates[0].email, role: "USER", isSuspended: false, emailVerifiedAt: new Date(), tokenVersion: 0 } }) },
    user: { findMany: async () => candidates }, swap: { findMany: async () => outcomes },
  };
  const server = createApp(db, config).listen(0, "127.0.0.1"); await once(server, "listening");
  try {
    const token = jwt.sign({ tokenVersion: 0 }, config.jwtSecret, { subject: "valid", jwtid: "session", issuer: "knoxite-api", audience: "knoxite", expiresIn: "5m" });
    for (const path of ["/api/leaderboard", "/api/leaderboard/swaps"]) {
      const r = await fetch(`http://127.0.0.1:${(server.address() as any).port}${path}`, { headers: { Authorization: `Bearer ${token}` } });
      assert.equal(r.status, 200); const body: any = await r.json();
      const rows = Array.isArray(body) ? body : body.topMentors;
      assert.deepEqual(rows.map((u: any) => u.id), ["wide", "wide-z", "valid"]);
      assert.equal(rows[2].uniqueCompletedPartners, 2);
      assert.ok(!JSON.stringify(body).includes("@student.fatima.edu.ph"));
      if (Array.isArray(body)) { assert.equal(rows[2].totalSwaps, 4); assert.equal(rows[0].completionRate, 1); }
      else {
        assert.deepEqual(rows.map((u: any) => [u.rating, u.uniqueRatingPartners, u.reviews]), [
          [5, 3, 3], [5, 3, 4], [5, 2, 4],
        ]);
        assert.equal(body.policy.minimumCompletedPartners, 2);
      }
    }
  } finally { server.close(); await once(server, "close"); }
});
