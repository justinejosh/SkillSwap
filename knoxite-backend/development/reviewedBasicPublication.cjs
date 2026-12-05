const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const catalog = require("../config/skill-catalog.json");
const { validateBankInput } = require("../dist/services/bankValidation.js");

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const expected = catalog.skills.filter(skill => skill.priority || skill.category === "technology");
const requireSafe = (condition, message) => {
  if (!condition) throw Object.assign(new Error(message), { operatorMessage: message });
};

function loadPlan(manifestFile, sourceDir) {
  const bytes = fs.readFileSync(manifestFile);
  const manifest = JSON.parse(bytes);
  const target = new URL(manifest.apiBase);
  requireSafe(target.protocol === "https:" && target.pathname === "/api" && !target.username &&
    !target.password && !target.search && !target.hash, "Use the approved HTTPS backend /api URL.");
  requireSafe(expected.length === 15 && Array.isArray(manifest.banks) && manifest.banks.length === 15,
    "The manifest must identify all 15 reviewed Basic banks.");
  const directory = fs.realpathSync(sourceDir);
  const plans = expected.map(skill => {
    const matches = manifest.banks.filter(bank => bank.key === skill.key);
    requireSafe(matches.length === 1, "Missing or duplicate canonical skill in the manifest.");
    const review = matches[0];
    requireSafe([review.reviewer, review.qualification, review.evidence, review.approval].every(value =>
      typeof value === "string" && value.trim().length >= 4 && value.length <= 500 &&
      !/synthetic|fixture|placeholder|unreviewed|not.reviewed/i.test(value)) &&
      /^\d{4}-\d{2}-\d{2}$/.test(review.date) && Number.isFinite(Date.parse(review.date)) &&
      review.date <= new Date().toISOString().slice(0, 10), "Provide actual dated review evidence and publication approval.");
    const sourcePath = path.join(directory, skill.key + ".json");
    requireSafe(fs.realpathSync(sourcePath) === sourcePath, "Reviewed source cannot be a redirected file.");
    const sourceBytes = fs.readFileSync(sourcePath);
    requireSafe(digest(sourceBytes) === review.sha256, "A source does not match the reviewed hash.");
    const source = JSON.parse(sourceBytes);
    requireSafe(source.presetKey === skill.key && source.basic?.level === "BASIC" &&
      source.basic.questionCount === 10 && source.basic.items?.length === 10 && source.basic.passingPercent === 80 &&
      !/SYNTHETIC TESTING ONLY/i.test(JSON.stringify(source.basic)), "A source is not an approved 10-question Basic payload.");
    const body = validateBankInput({ ...source.basic, skillId: skill.key });
    const notes = [`Reviewer: ${review.reviewer}`, `Qualification: ${review.qualification}`, `Review date: ${review.date}`,
      `Private evidence reference: ${review.evidence}`, `Publication approval reference: ${review.approval}`,
      `Reviewed file SHA-256: ${review.sha256}`].join("\n");
    return { skill, body, notes };
  });
  return { target: target.href, approvalHash: digest(bytes), plans };
}

function fingerprint(body) {
  const { questionCount, passingPercent, durationMinutes, learningOutcomes } = body;
  const items = body.items.map(item => ({
    kind: item.kind, prompt: item.prompt, competency: item.competency, rubric: item.rubric, points: item.points,
    options: item.options.map(({ text, isCorrect }) => ({ text, isCorrect })).sort((a, b) => a.text.localeCompare(b.text)),
  })).sort((a, b) => a.prompt.localeCompare(b.prompt));
  return digest(JSON.stringify({ questionCount, passingPercent, durationMinutes, learningOutcomes, items }));
}

async function checkRemote(call, plans) {
  const [catalogResponse, banks] = await Promise.all([call("GET", "/profile/skill-catalog"), call("GET", "/admin/assessments")]);
  return plans.map(plan => {
    const preset = catalogResponse.presets.find(entry => entry.key === plan.skill.key);
    requireSafe(preset && !preset.conflict && preset.skillId && preset.name === plan.skill.name &&
      preset.category === plan.skill.category, "The target is missing an unambiguous canonical skill. No writes were attempted.");
    const body = { ...plan.body, skillId: preset.skillId };
    const bank = banks.find(candidate => candidate.skillId === preset.skillId && candidate.level === "BASIC");
    requireSafe(!bank || (bank.title === body.title && bank.versions.length <= 1), "An existing bank has a different title or version history.");
    const current = bank?.versions[0];
    requireSafe(!current || ["DRAFT", "PUBLISHED"].includes(current.status) && fingerprint(body) === fingerprint(current) &&
      (!current.validationNotes && !current.validatedAt && !current.validatedById ||
        current.validationNotes === plan.notes && !!current.validatedAt && !!current.validatedById) &&
      (current.status !== "PUBLISHED" || !!current.validatedAt), "An existing Basic version or review differs from the manifest.");
    return { ...plan, body, current };
  });
}

async function publish(call, plans) {
  const work = await checkRemote(call, plans);
  for (const item of work) {
    if (item.current?.status === "PUBLISHED") continue;
    const version = item.current ?? await call("POST", "/admin/assessments/versions", { ...item.body, requireEmptyBank: true });
    const versionPath = "/admin/assessments/versions/" + encodeURIComponent(version.id);
    if (!item.current?.validatedAt)
      await call("POST", versionPath + "/validate", { validationNotes: item.notes, onlyIfUnvalidated: true });
    await call("POST", versionPath + "/publish", { requiredValidationNotes: item.notes });
  }
  requireSafe((await checkRemote(call, plans)).every(item => item.current?.status === "PUBLISHED"),
    "Confirm the final publication inventory before releasing it.");
}

async function main() {
  const [mode, manifest, directory, approval] = process.argv.slice(2);
  requireSafe(["check-files", "dry-run", "apply"].includes(mode) && manifest && directory,
    "Use check-files, dry-run or apply followed by the private manifest path and reviewed source directory.");
  const plan = loadPlan(manifest, directory);
  if (mode === "check-files") {
    console.log(`${plan.plans.length} Basic sources verified. Manifest SHA-256: ${plan.approvalHash}`);
    return;
  }
  requireSafe(mode !== "apply" || approval === plan.approvalHash, "Apply requires the approved manifest SHA-256 from the dry run.");
  const token = process.env.KNOXITE_ASSESSMENT_ADMIN_TOKEN;
  requireSafe(token, "Set an authorized administrator session credential in the process environment.");
  async function call(method, endpoint, body) {
    const response = await fetch(plan.target + endpoint, { method, redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    requireSafe(response.ok, `Operation stopped with HTTP ${response.status}. Re-run dry-run before attempting another apply.`);
    return response.json();
  }
  if (mode === "dry-run") {
    for (const item of await checkRemote(call, plan.plans)) console.log(`${item.skill.key}: ${item.current?.status ?? "READY TO IMPORT"}`);
  } else {
    await publish(call, plan.plans);
    console.log("Verified 15 Basic banks are published.");
  }
  console.log("Manifest SHA-256: " + plan.approvalHash);
}

module.exports = { checkRemote, publish };
if (require.main === module) main().catch(error => {
  console.error(error.operatorMessage || "Publication preparation stopped. Review private inputs and the authorized target.");
  process.exitCode = 1;
});
