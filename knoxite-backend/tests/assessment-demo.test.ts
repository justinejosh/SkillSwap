import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { validateBankInput } from "../services/bankValidation";
import { deletedAccountEmail } from "../services/deletedAccounts";

const demo = require(resolve(process.cwd(), "development/assessmentDemo.cjs"));
test("Basic-only integration preparation accepts only the exact disabled recovery-3 target", () => {
  const environment = { NODE_ENV: "development", KNOXITE_SYNTHETIC_SANDBOX: "true", ADVANCED_ASSESSMENTS_ENABLED: "false", DATABASE_URL: "mysql://fixture:synthetic@127.0.0.1:3313/knoxite_sandbox_recovery_3_dev" };
  const allowed = (branch = "integration/defense-release", root = "C:/KNOXITE/SkillSwap-Integration", env = environment, profile = "recovery-3") => demo.integrationBasicTarget(branch, root, { environment: env }, profile);
  assert.equal(allowed(), true);
  assert.equal(allowed("dev-justine"), false); assert.equal(allowed(undefined, "C:/KNOXITE/SkillSwap"), false);
  for (const change of [{ NODE_ENV: "production" }, { KNOXITE_SYNTHETIC_SANDBOX: "false" }, { ADVANCED_ASSESSMENTS_ENABLED: "true" }, { DATABASE_URL: "mysql://fixture:synthetic@remote.example:3313/knoxite_sandbox_recovery_3_dev" }, { DATABASE_URL: "mysql://fixture:synthetic@127.0.0.1:3311/knoxite_sandbox_recovery_1_dev" }]) assert.equal(allowed(undefined, undefined, { ...environment, ...change }), false);
  assert.equal(allowed(undefined, undefined, undefined, "recovery-1"), false);
});
test("Recovery-3 Basic preparation recognizes only exact credential-free deletion records as synthetic placeholders", () => {
  const id = "synthetic-deleted-user";
  const row = { id, email: deletedAccountEmail(id), role: "USER", passwordHash: null, accountDeletion: { userId: id } };
  assert.equal(demo.isSyntheticAssessmentUser({ email: "classmate@fixture.test" }), true);
  assert.equal(demo.isSyntheticAssessmentUser(row, true), true);
  assert.equal(demo.isSyntheticAssessmentUser(row), false);
  for (const change of [
    { email: "unverified@ordinary.invalid" }, { email: deletedAccountEmail("another-user") },
    { role: "ADMIN" }, { passwordHash: "synthetic-active-password" }, { accountDeletion: null },
    { accountDeletion: { userId: "another-user" } },
  ]) assert.equal(demo.isSyntheticAssessmentUser({ ...row, ...change }, true), false);
});
test("catalog initialization may append only canonical rows and must retain every old identity", () => {
  const old = [{ id: "old", name: "Historical skill", category: "other" }], added = { id: "new", name: "Python", category: "technology" }, presets = [{ name: "Python", category: "technology" }];
  assert.deepEqual(demo.catalogAdditions(old, [...old, added], presets), ["new"]);
  assert.throws(() => demo.catalogAdditions(old, [added], presets));
  assert.throws(() => demo.catalogAdditions(old, [{ ...old[0], name: "changed" }], presets));
  assert.throws(() => demo.catalogAdditions(old, [...old, { ...added, name: "arbitrary" }], presets));
});
test("Advanced retirement preflight accepts only owned explicitly synthetic published versions", () => {
  const version = { id: "advanced", status: "PUBLISHED", createdById: "admin", validatedById: "admin", validationNotes: "NOT an academic subject-expert review" };
  const bank = { level: "ADVANCED", title: demo.LABEL + " fixture", versions: [version] };
  assert.deepEqual(demo.advancedRetirements([bank], "admin"), ["advanced"]);
  assert.deepEqual(demo.advancedRetirements([{ ...bank, level: "BASIC" }], "admin"), []);
  assert.throws(() => demo.advancedRetirements([{ ...bank, title: "unknown historical bank" }], "admin"));
  assert.throws(() => demo.advancedRetirements([bank], "different-admin"));
});
test("the sandbox expansion adds eight distinct skills", () => {
  assert.equal(new Set([...demo.KEYS, ...demo.EXPANDED_KEYS]).size, 15);
  for (const key of ["sql-fundamentals", "java-programming-fundamentals", "microsoft-excel-fundamentals"]) {
    assert.ok(demo.EXPANDED_KEYS.includes(key));
  }
});
for (const { keys, skills, expectedQuestions } of [
  { keys: demo.KEYS, skills: 7, expectedQuestions: 112 },
  { keys: demo.EXPANDED_KEYS, skills: 8, expectedQuestions: 128 },
]) test(`sandbox demonstration prepares ${skills * 2} labelled compatible payloads without approving draft sources`, () => {
  const drafts = demo.loadDrafts(keys); assert.equal(drafts.length, skills);
  let questions = 0;
  for (const draft of drafts) for (const level of ["BASIC", "ADVANCED"]) {
    const body = demo.payloadFor(draft, `synthetic-canonical-${draft.presetKey}`, level);
    const valid = validateBankInput(body); questions += valid.items.length;
    assert.ok(body.title.startsWith(demo.LABEL)); assert.ok(body.learningOutcomes.startsWith(demo.LABEL));
    assert.ok(body.items.every((i: any) => i.prompt.startsWith(demo.LABEL)));
    assert.equal(draft.review.status, "NOT_REVIEWED"); assert.equal(draft.review.reviewer, null);
    assert.equal(draft.basic.skillId, "REPLACE_WITH_CANONICAL_SKILL_UUID");
    const notes = demo.validationNotes(body, "recovery-1");
    assert.match(notes, /NOT an academic subject-expert review/); assert.match(notes, /Real-student publication remains unauthorized/);
  }
  assert.equal(questions, expectedQuestions);
});
test("repeat preparation reuses exact content despite database question ordering", () => {
  const body = demo.payloadFor(demo.loadDrafts()[0], "canonical", "BASIC");
  const notes = demo.validationNotes(body, "recovery-1");
  const version = { ...structuredClone(body), id: "version", createdById: "admin", validatedById: "admin", validatedAt: new Date(), validationNotes: notes, status: "PUBLISHED" };
  version.items.reverse(); version.items.forEach((i: any) => i.options.reverse());
  const banks = [{ skillId: body.skillId, level: body.level, title: body.title, versions: [version] }];
  assert.equal(demo.existingVersion(banks, body, "admin", notes).id, "version");
  assert.equal(demo.existingVersion([], body, "admin", notes), null);
});
test("sandbox preparation refuses different, retired, duplicated or unlabelled historical banks", () => {
  const body = demo.payloadFor(demo.loadDrafts()[0], "canonical", "BASIC");
  const notes = demo.validationNotes(body, "recovery-1");
  const version = { ...structuredClone(body), id: "version", createdById: "admin", status: "DRAFT" };
  const bank = { skillId: body.skillId, level: body.level, title: body.title, versions: [version] };
  for (const altered of [
    { ...bank, title: "Historical subject-reviewed bank" },
    { ...bank, versions: [version, version] },
    { ...bank, versions: [{ ...version, status: "RETIRED" }] },
    { ...bank, versions: [{ ...version, createdById: "someone-else" }] },
    { ...bank, versions: [{ ...version, learningOutcomes: "different" }] },
    { ...bank, versions: [{ ...version, validatedById: "admin", validatedAt: new Date(), validationNotes: "different evidence" }] },
    { ...bank, versions: [{ ...version, status: "PUBLISHED" }] },
  ]) assert.throws(() => demo.existingVersion([altered], body, "admin", notes));
});
test("demonstration command rejects unsupported operations before sandbox access", async () => {
  await assert.rejects(demo.run("production"), /prepare or check/);
  await assert.rejects(demo.run("reset"), /prepare or check/);
});
