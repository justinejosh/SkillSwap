import { test, expect, Page } from "@playwright/test";
import { formatAssessmentQuestionText, syntheticAssessmentPrefix } from "../../src/app/lib/assessmentQuestionText";

test("question presentation recognizes authored keys while retaining technical text", () => {
  for (const [source, expected] of [
    ["html-css-fundamentals-B09: Does @media (max-width: 600px) include 600px?", "Does @media (max-width: 600px) include 600px?"],
    ["python-basics-B03: What does values[1:3] return?", "What does values[1:3] return?"],
    ["javascript-fundamentals-A07: What does const do?", "What does const do?"],
    ["sql-fundamentals-A10: SELECT name FROM users WHERE name IS NULL", "SELECT name FROM users WHERE name IS NULL"],
    ["future-skill-2040-A123: What is <label for=\"name\">?", "What is <label for=\"name\">?"],
    ["CSS: What does specificity mean?", "CSS: What does specificity mean?"],
    ["What is the difference between HTML and CSS?", "What is the difference between HTML and CSS?"],
    ["lambda x: x + 1", "lambda x: x + 1"],
    ["skill-name-C01: Unknown tier", "skill-name-C01: Unknown tier"],
    ["skill-name-B01:", "skill-name-B01:"],
  ]) expect(formatAssessmentQuestionText(source)).toBe(expected);
  expect(formatAssessmentQuestionText(syntheticAssessmentPrefix + "\nhtml-css-fundamentals-B09: What is CSS?")).toBe("What is CSS?");
});

async function fixture(page: Page, inactive = false, wantedOnly = false) {
  await page.addInitScript(() => {
    localStorage.setItem("knoxite_token", "synthetic-session");
    localStorage.setItem("knoxite_user", JSON.stringify({ id: "owner", role: "USER" }));
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:5174") return route.continue();
    if (url.origin !== "http://127.0.0.1:5009") return route.abort();
    const skill = { id: "skill", name: "Synthetic supported skill", category: "technology", offeringId: "offering", tier: "NOT_ASSESSED", basicAvailable: false, advancedAvailable: false, activeBasicAttemptId: "resume" };
    if (url.pathname === "/api/profile") return route.fulfill({ json: { id: "owner", name: "Synthetic", role: "USER", offeredSkills: wantedOnly ? [] : [skill], wantedSkills: wantedOnly ? [skill] : [] } });
    if (url.pathname === "/api/profile/skill-catalog") return route.fulfill({ json: { presets: [] } });
    if (url.pathname === "/api/auth/session-status") return route.fulfill({ json: { enabled: false } });
    if (url.pathname === "/api/assessments/attempts/resume") return route.fulfill({ json: { id: "resume", offeringId: "offering", offeringActive: !inactive, skillName: skill.name, level: "BASIC", status: "IN_PROGRESS", tier: "NOT_ASSESSED", assessmentVersion: 1, passingPercent: 80, expiresAt: new Date(Date.now() + 120_000).toISOString(), score: null, questions: [{ id: "q", prompt: "Synthetic question", options: [{ id: "a", text: "Synthetic choice" }] }] } });
    if (url.pathname === "/api/assessments/offerings/offering") return route.fulfill({ json: { offeringId: "offering", isActive: !inactive, skillName: skill.name, tier: "NOT_ASSESSED", attempts: [{ id: "resume", level: "BASIC", status: "IN_PROGRESS", attemptNumber: 1, earnedPoints: null, possiblePoints: null, startedAt: new Date().toISOString() }], levels: ["BASIC", "ADVANCED"].map((level) => ({ level, supported: level === "BASIC", eligible: !inactive && level === "BASIC", reason: inactive ? "Restore this teaching skill before starting or resuming assessments." : level === "BASIC" ? "Resume your current attempt." : "Assessment is unavailable for this skill and level.", activeAttemptId: level === "BASIC" ? "resume" : null, nextEligibleAt: null, passingPercent: level === "BASIC" ? 80 : null, questionCount: level === "BASIC" ? 10 : null })) } });
    return route.fulfill({ json: {} });
  });
}
test("My Skills resumes a pinned attempt even without a currently published bank", async ({ page }) => {
  await fixture(page); await page.goto("/my-skills");
  await page.getByRole("link", { name: "Resume Assessment", exact: true }).click();
  await expect(page).toHaveURL(/\/assessments\/resume$/);
  await expect(page.getByRole("radio", { name: "Synthetic choice" })).toBeEnabled();
});
test("removed-skill attempt stays readable with history and disabled submission", async ({ page }) => {
  await fixture(page, true); await page.goto("/assessments/resume");
  await expect(page.getByText(/This teaching skill was removed/)).toBeVisible();
  await expect(page.getByRole("radio", { name: "Synthetic choice" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Submit Assessment" })).toBeDisabled();
  await page.goto("/assessments/offerings/offering");
  await expect(page.getByRole("heading", { name: "Your assessment history" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Resume assessment", exact: true })).toBeDisabled();
});
test("missing Advanced bank is clearly unavailable and wanted skills have no assessments", async ({ page }) => {
  await fixture(page, false, true); await page.goto("/assessments/offerings/offering");
  await expect(page.getByRole("button", { name: "Take Advanced Assessment" })).toHaveCount(0);
  await expect(page.getByText("Advanced → Verified", { exact: true })).toHaveCount(0);
  await page.goto("/my-skills"); await page.getByRole("tab", { name: /Want to Learn/ }).click();
  await expect(page.getByText("Synthetic supported skill")).toBeVisible();
  await expect(page.getByRole("button", { name: /Assessment/ })).toHaveCount(0);
});

for (const theme of ["light", "dark"]) {
  test(`assessment toolbar, answers and test disclosure stay readable in ${theme}`, async ({ page }, info) => {
    await page.clock.install();
    await fixture(page);
    await page.route("**/api/assessments/attempts/resume", route => route.fulfill({ json: {
      id: "resume", offeringId: "offering", skillName: "JavaScript Fundamentals", level: "BASIC",
      status: "IN_PROGRESS", tier: "NOT_ASSESSED", assessmentVersion: 1, passingPercent: 80,
      learningOutcomes: `${syntheticAssessmentPrefix}. SQL1: Internal version notes`,
      expiresAt: new Date(Date.now() + 600_000).toISOString(), score: null,
      questions: Array.from({ length: 10 }, (_, i) => ({
        id: `q${i}`, prompt: `SYNTHETIC TESTING ONLY — NOT SUBJECT-REVIEWED\nfuture-skill-${i % 2 ? "A" : "B"}${String(10 - i).padStart(2, "0")}: Question text ${i + 1}`,
        options: [{ id: `a${i}`, text: "First answer" }, { id: `b${i}`, text: "Second answer " + "long-technical-value".repeat(8) }],
      })),
    } }));
    await page.goto("/assessments/resume");
    await page.evaluate(dark => document.documentElement.classList.toggle("dark", dark), theme === "dark");
    await expect(page.getByRole("note")).toContainText("Test content has not been subject-reviewed");
    await expect(page.getByText(/SQL1|Learning outcomes for version/)).toHaveCount(0);
    await expect(page.locator("fieldset")).toHaveCount(10);
    await expect(page.locator("legend").first()).toHaveText("Question 1Question text 1");
    await expect(page.locator("legend").last()).toHaveText("Question 10Question text 10");
    await expect(page.locator("legend").filter({ hasText: "future-skill" })).toHaveCount(0);
    await expect(page.locator("legend").filter({ hasText: "SYNTHETIC TESTING ONLY" })).toHaveCount(0);
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    const first = page.locator("fieldset").first();
    await first.getByRole("radio", { name: "First answer", exact: true }).check();
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    await first.getByRole("radio", { name: "First answer", exact: true }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(first.getByRole("radio").nth(1)).toBeChecked();
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    await page.getByRole("button", { name: "Submit Assessment", exact: true }).scrollIntoViewIfNeeded();
    await expect(page.getByRole("timer")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`assessment-${theme}.png`) });
    await expect(page.getByRole("timer")).toHaveClass(/text-blue-800/);
    await page.clock.fastForward(301_000);
    await expect(page.getByRole("timer")).toHaveClass(/text-amber-800/);
    await page.clock.fastForward(240_000);
    await expect(page.getByRole("timer")).toHaveClass(/text-red-800/);
    let posts = 0;
    await page.route("**/api/assessments/attempts/resume/submit", route => {
      posts++;
      return route.fulfill({ status: 503, json: { error: "Synthetic submission unavailable" } });
    });
    const launch = page.getByRole("button", { name: "Submit Assessment", exact: true });
    const confirmation = page.getByRole("alertdialog", { name: "Submit assessment?" });
    await launch.press("Enter");
    await expect(confirmation).toContainText("9 unanswered");
    expect(posts).toBe(0);
    await confirmation.getByRole("button", { name: "Review answers" }).click();
    await expect(launch).toBeFocused();
    await expect(first.getByRole("radio").nth(1)).toBeChecked();
    expect(posts).toBe(0);
    await launch.click();
    const submission = page.waitForRequest(request => request.url().endsWith("/attempts/resume/submit"));
    await confirmation.getByRole("button", { name: "Submit assessment", exact: true }).click();
    expect((await submission).postDataJSON()).toEqual({ answers: [{ questionId: "q0", optionId: "b0" }] });
    await expect(confirmation.getByRole("alert")).toBeVisible();
    await confirmation.getByRole("button", { name: "Review answers" }).click();
    await expect(first.getByRole("radio").nth(1)).toBeChecked();
    expect(posts).toBe(1);

  });
}

 test("restricted Advanced attempts retain history and Verified tiers without exposing questions", async ({page})=>{
  await fixture(page);
  await page.route("**/api/assessments/attempts/restricted",route=>route.fulfill({json:{id:"restricted",offeringId:"offering",offeringActive:true,skillName:"Synthetic supported skill",level:"ADVANCED",status:"IN_PROGRESS",tier:"VERIFIED",assessmentRestricted:true,restrictionReason:"Advanced assessments are temporarily unavailable pending academic content review and authorization.",assessmentVersion:3,passingPercent:80,expiresAt:new Date(Date.now()+60000).toISOString(),score:null,questions:[]}}));
  await page.goto("/assessments/restricted");await expect(page.getByRole("status",{name:"Assessment access restriction"})).toContainText("academic content review");await expect(page.getByRole("radio")).toHaveCount(0);await expect(page.getByRole("button",{name:"Submit Assessment",exact:true})).toHaveCount(0);await expect(page.getByText("Verified",{exact:true})).toBeVisible();
});

test("temporary Advanced restriction preserves unexpired answer drafts without extending the deadline",async({page})=>{
  await fixture(page);await page.goto("/assessments/resume");
  const result=await page.evaluate(async()=>{
    const drafts=await import(String("/src/app/lib/assessmentDraft.ts"));
    const active={id:"held-advanced",status:"IN_PROGRESS",expiresAt:new Date(Date.now()+60000).toISOString(),questions:[{id:"q",options:[{id:"a"}]}]};
    drafts.saveAssessmentDraft(active,{q:"a"});const key="knoxite-assessment-draft:owner:held-advanced";const before=sessionStorage.getItem(key);
    const restricted={...active,assessmentRestricted:true,questions:[]};drafts.saveAssessmentDraft(restricted,{});
    const preserved=sessionStorage.getItem(key)===before;const hidden=drafts.restoreAssessmentDraft(restricted);const resumed=drafts.restoreAssessmentDraft(active);
    drafts.saveAssessmentDraft({...restricted,expiresAt:new Date(Date.now()-1).toISOString()},{});
    return{preserved,hidden,resumed,expiredCleared:sessionStorage.getItem(key)===null};
  });
  expect(result).toEqual({preserved:true,hidden:{},resumed:{q:"a"},expiredCleared:true});
});


test("Basic-only eligibility omits Advanced even when old metadata advertises it", async ({page})=>{
  await fixture(page);
  await page.route("**/api/assessments/offerings/offering",route=>route.fulfill({json:{offeringId:"offering",isActive:true,skillName:"Synthetic supported skill",tier:"NOT_ASSESSED",advancedAssessmentsEnabled:false,attempts:[],levels:[{level:"BASIC",supported:true,eligible:true,reason:"Assessment available",activeAttemptId:null,passingPercent:80,questionCount:10},{level:"ADVANCED",supported:true,eligible:true,reason:"Old advertised upgrade",activeAttemptId:"old-advanced",passingPercent:80,questionCount:6,learningOutcomes:"Hidden advanced preview"}]}}));
  await page.goto("/assessments/offerings/offering");
  await expect(page.getByRole("heading",{name:"Basic → Amateur",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Start assessment",exact:true})).toBeEnabled();
  await expect(page.getByRole("button",{name:/Advanced|Verified|Resume Assessment/})).toHaveCount(0);
  await expect(page.getByText("Hidden advanced preview",{exact:true})).toHaveCount(0);
  await expect(page.getByText("Advanced → Verified",{exact:true})).toHaveCount(0);
});

for (const { theme, skillName, outcome, topic } of [
  { theme: "light", skillName: "SQL Fundamentals", outcome: `SQL1: Internal objective. SQL2: ${"Long curriculum text. ".repeat(50)}`, topic: "SELECT queries" },
  { theme: "dark", skillName: "Java Programming Fundamentals", outcome: "JAVA1: Internal objective. JAVA2: Array objectives.", topic: "Arrays" },
]) {
  test(`Basic overview separates curriculum metadata for ${skillName} in ${theme}`, async ({ page }, info) => {
    await fixture(page);
    await page.addInitScript(value => localStorage.setItem("theme_owner", value), theme);
    await page.route("**/api/assessments/offerings/offering", route => route.fulfill({ json: {
      offeringId: "offering", skillName, tier: "NOT_ASSESSED", attempts: [],
      levels: [{ level: "BASIC", supported: true, eligible: true, reason: "Assessment available.",
        activeAttemptId: null, passingPercent: 80, questionCount: 10, learningOutcomes: outcome }],
    } }));
    await page.goto("/assessments/offerings/offering");
    await expect(page.getByRole("heading", { name: skillName })).toBeVisible();
    await expect(page.locator("html")).toHaveClass(theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b).*$/);
    await page.screenshot({ path: info.outputPath("overview.png"), fullPage: true });
    await expect(page.getByText("Topics to review", { exact: true })).toBeVisible();
    await expect(page.getByText(topic, { exact: true })).toBeVisible();
    await expect(page.getByText(/SQL[12]|JAVA[12]|Learning outcomes/)).toHaveCount(0);
    const format = page.getByRole("group", { name: "Assessment format" });
    await expect(format).toContainText("10");
    await expect(format).toContainText("80%");
    await expect(format).toContainText("Basic");
    await expect(page.getByText(/24-hour cooldown/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Start assessment" })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("empty curriculum metadata and unavailable Basic assessments have accurate overviews", async ({ page }) => {
  await fixture(page);
  let supported = true;
  await page.route("**/api/assessments/offerings/offering", route => route.fulfill({ json: {
    offeringId: "offering", skillName: "Future teaching skill", tier: "NOT_ASSESSED", attempts: [],
    levels: [{ level: "BASIC", supported, eligible: supported, reason: supported ? "Assessment available." : "Assessment is unavailable for this skill and level.",
      activeAttemptId: null, passingPercent: supported ? 80 : null, questionCount: supported ? 10 : null, learningOutcomes: "" }],
  } }));
  await page.goto("/assessments/offerings/offering");
  await expect(page.getByText("Check your understanding of the fundamentals for this skill.")).toBeVisible();
  await expect(page.getByText("Topics to review", { exact: true })).toHaveCount(0);
  supported = false;
  await page.reload();
  await expect(page.getByText("Assessment is unavailable for this skill and level.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start assessment" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Assessment format" })).toHaveCount(0);
});


test("About badges preserves the assessment overview geometry, scroll and focus", async ({ page }, info) => {
  await fixture(page);
  await page.setViewportSize({ width: 390, height: 475 });
  await page.goto("/assessments/offerings/offering");
  const trigger = page.getByRole("button", { name: "About badges", exact: true });
  const header = page.locator("header");
  await trigger.focus();
  const before = await header.boundingBox();
  const scroll = await page.evaluate(() => scrollY);
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "About badges", exact: true });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await expect(dialog).toContainText("Amateur");
  await expect(dialog.getByText(/Verified/)).toHaveCount(0);
  await expect.poll(async () => (await header.boundingBox())?.width).toBe(before?.width);
  expect((await header.boundingBox())?.x).toBe(before?.x);
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  await page.screenshot({ path: info.outputPath("about-badges.png") });
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
});

for (const expiry of [false, true]) {
  test(`assessment confirmation ${expiry ? "cannot submit after expiry" : "submits once and reconciles a lost acknowledgement"}`, async ({ page }, info) => {
    const start = new Date("2026-12-08T08:00:00Z");
    await page.clock.install({ time: start });
    await fixture(page);
    const attempt = { id: "resume", offeringId: "offering", skillName: "Synthetic assessment", level: "BASIC",
      status: "IN_PROGRESS", tier: "NOT_ASSESSED", expiresAt: new Date(+start + 300_000).toISOString(),
      passingPercent: 80, score: null, questions: [{ id: "q", prompt: "Synthetic question", options: [{ id: "a", text: "Synthetic answer" }] }] };
    let posts = 0;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/assessments/attempts/resume", route => route.fulfill({ json: posts ? { ...attempt, status: "PASSED", tier: "AMATEUR", score: 100, earnedPoints: 1, possiblePoints: 1, questions: [] } : attempt }));
    await page.route("**/api/assessments/attempts/resume/submit", async route => {
      posts++;
      expect(route.request().postDataJSON()).toEqual({ answers: [{ questionId: "q", optionId: "a" }] });
      await pending;
      await route.fulfill({ status: 503, json: { error: "Synthetic lost response" } });
    });
    try {
      await page.goto("/assessments/resume");
      await page.getByRole("radio", { name: "Synthetic answer" }).check();
      await page.getByRole("button", { name: "Submit Assessment", exact: true }).press("Enter");
      const dialog = page.getByRole("alertdialog", { name: "Submit assessment?" });
      await expect(dialog).toContainText("answered 1 of 1 questions");
      expect(posts).toBe(0);
      const submit = dialog.getByRole("button", { name: "Submit assessment", exact: true });
      await page.screenshot({ path: info.outputPath("confirm-assessment.png") });
      if (expiry) {
        await page.clock.fastForward(300_100);
        await expect(dialog.getByRole("status")).toHaveText("This attempt has expired.");
        await expect(submit).toBeDisabled();
        await dialog.getByRole("button", { name: "Review answers" }).click();
        await expect(page.getByRole("radio", { name: "Synthetic answer" })).toBeChecked();
        expect(posts).toBe(0);
      } else {
        await submit.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
        await expect(dialog.getByRole("button", { name: "Submitting…" })).toBeDisabled();
        await expect.poll(() => posts).toBe(1);
        release();
        await expect(page.getByRole("heading", { name: "Assessment Passed" })).toBeVisible();
        await expect(dialog).toHaveCount(0);
        expect(posts).toBe(1);
      }
    } finally { release(); }
  });
}
