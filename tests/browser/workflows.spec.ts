import { test, expect, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const catalog = JSON.parse(
  readFileSync(resolve("knoxite-backend/config/academic-catalog.json"), "utf8"),
);
const draftDepartments = JSON.parse(
  readFileSync(
    resolve("knoxite-backend/config/provisional-departments.json"),
    "utf8",
  ),
);
const skillPresets = JSON.parse(readFileSync(resolve("knoxite-backend/config/skill-catalog.json"), "utf8")).skills;
async function fixture(page: Page, initialTier = "NOT_ASSESSED") {
  const state = {
    tier: initialTier,
    basicDismissed: false,
    advancedDismissed: false,
    offered: [] as any[],
    wanted: [] as any[],
    level: "BASIC",
    result: null as any,
    submits: [] as any[],
    matches: [] as any[],
    requests: [] as any[],
  };
  const programs = catalog.programs.map((p: any, i: number) => ({
    ...p,
    id: `program-${i}`,
    yearLevels: catalog.yearLevels.map((y: any) => ({ ...y, id: y.code })),
  }));
  const profile = () => ({
    id: "owner",
    name: "Synthetic Student",
    role: "USER",
    email: "syntheticlag@fixture.example",
    avatarUrl: null,
    bio: "Synthetic portfolio",
    programId: programs[3].id,
    yearLevelId: "YEAR_1",
    program: programs[3],
    yearLevel: { id: "YEAR_1", name: "1st Year" },
    department: null,
    offeredSkills: state.offered.map((s) => ({
      ...s,
      tier: state.tier,
      basicPromptDismissed: state.basicDismissed,
      advancedPromptDismissed: state.advancedDismissed,
    })),
    wantedSkills: state.wanted,
    metrics: { averageRating: null, ratingCount: 0, completedSwaps: 0 },
  });
  const availability = () => ({
    offeringId: "offering",
    skillName: "Fixture Supported",
    tier: state.tier,
    levels: [
      {
        level: "BASIC",
        supported: true,
        eligible: state.tier === "NOT_ASSESSED",
        reason:
          state.tier === "NOT_ASSESSED"
            ? "Assessment available."
            : "This tier has already been earned.",
        passingPercent: 80,
        questionCount: 10,
        durationMinutes: 20,
        learningOutcomes: "Synthetic foundational reasoning outcomes.",
        attemptCount: 0,
        activeAttemptId: null,
        nextEligibleAt: null,
      },
      {
        level: "ADVANCED",
        supported: true,
        eligible: state.tier === "AMATEUR",
        reason:
          state.tier === "AMATEUR"
            ? "Assessment available."
            : "Earn Amateur for this skill first.",
        passingPercent: 80,
        questionCount: 5,
        learningOutcomes: "Synthetic applied scenario reasoning outcomes.",
        attemptCount: 0,
        activeAttemptId: null,
        nextEligibleAt: null,
      },
    ],
    attempts: [],
  });
  const attempt = () =>
    state.result || {
      id: "attempt",
      offeringId: "offering",
      skillName: "Fixture Supported",
      level: state.level,
      tier: state.tier,
      status: "IN_PROGRESS",
      assessmentVersion: 1,
      learningOutcomes:
        state.level === "BASIC"
          ? "Synthetic foundational reasoning outcomes."
          : "Synthetic applied scenario reasoning outcomes.",
      passingPercent: 80,
      expiresAt: new Date(Date.now() + 1200000).toISOString(),
      score: null,
      advancedPromptDismissed: state.advancedDismissed,
      questions: Array.from(
        { length: state.level === "BASIC" ? 10 : 5 },
        (_, i) => ({
          id: `question-${i}`,
          kind: state.level === "BASIC" ? "MULTIPLE_CHOICE" : "APPLIED_CHOICE",
          prompt: `Synthetic fixture prompt ${i + 1}`,
          points: 1,
          options: [
            { id: `a-${i}`, text: `Choice A ${i + 1}` },
            { id: `b-${i}`, text: `Choice B ${i + 1}` },
          ],
        }),
      ),
    };
  await page.addInitScript(() => {
    localStorage.setItem("knoxite_token", "synthetic-session");
    localStorage.setItem(
      "knoxite_user",
      JSON.stringify({ id: "owner", name: "Synthetic Student", role: "USER" }),
    );
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:5174") {
      await route.continue();
      return;
    }
    if (url.origin !== "http://127.0.0.1:5009") {
      await route.abort();
      return;
    }
    const path = url.pathname.replace(/^\/api/, "");
    const method = route.request().method();
    const body = route.request().postDataJSON();
    let data: any = {};
    if (path === "/profile") data = profile();
    else if (path === "/profile/skill-catalog") data = { presets: skillPresets.map((p: any) => ({ ...p, skillId: `canonical-${p.key}` })) };
    else if (path.endsWith("academic-options"))
      data = { programs, yearLevels: programs[0].yearLevels,registrationPolicy:{available:true,noticeVersion:"DRAFT_CI_NOTICE_v1",approved:false} };
    else if (path === "/profile/skills/offer" && method === "POST") {
      const selected = skillPresets.find((p: any) => p.key === body.presetKey);
      const supported = selected?.name === "Python Programming Fundamentals";
      const skill = {
        id: "skill",
        offeringId: "offering",
        name: selected.name,
        category: selected.category,
        tier: state.tier,
        basicAvailable: supported,
        basicStartEligible: supported,
        advancedAvailable: supported,
      };
      if (!state.offered.length) state.offered.push(skill);
      data = {
        skill,
        created: true,
        offering: {
          id: "offering",
          tier: state.tier,
          basicAvailable: supported,
        basicStartEligible: supported,
          basicPromptDismissed: state.basicDismissed,
        },
      };
    } else if (path === "/profile/skills/want" && method === "POST") {
      state.wanted.push({
        id: "wanted",
        name: body.name,
        category: body.category,
      });
      data = { message: "Saved" };
    } else if (path.endsWith("/prompts")) {
      if (body.level === "BASIC") state.basicDismissed = true;
      else state.advancedDismissed = true;
      data = { message: "Dismissed" };
      if (state.result)
        state.result.advancedPromptDismissed = state.advancedDismissed;
    } else if (path === "/assessments/offerings/offering")
      data = availability();
    else if (path === "/assessments/offerings/offering/attempts") {
      state.level = body.level;
      state.result = null;
      data = attempt();
    } else if (path === "/assessments/attempts/attempt/submit") {
      state.submits.push(body);
      const passed = state.level === "BASIC";
      if (passed) state.tier = "AMATEUR";
      state.result = {
        ...attempt(),
        questions: [],
        status: passed ? "PASSED" : "FAILED",
        tier: state.tier,
        score: passed ? 80 : 60,
        earnedPoints: passed ? 8 : 3,
        possiblePoints: passed ? 10 : 5,
      };
      data = state.result;
    } else if (path === "/assessments/attempts/attempt") data = attempt();
    else if (path === "/users/peer/profile")
      data = {
        ...profile(),
        id: "peer",
        name: "Synthetic Peer",
        offeredSkills: Array.from({ length: 12 }, (_, i) => ({
          id: `offered-${i}`,
          name: `Teaching topic ${i + 1}`,
          category: "academic",
          tier: i === 0 ? "VERIFIED" : "NOT_ASSESSED",
        })),
        wantedSkills: Array.from({ length: 12 }, (_, i) => ({
          id: `wanted-${i}`,
          name: `Learning topic ${i + 1}`,
          category: "academic",
        })),
      };
    else if (path === "/swaps/request" && method === "POST") {
      state.requests.push(body);
      data = { id: "synthetic-request", status: "PENDING" };
    } else if ((path === "/matches" || path === "/matches/hub")) data = state.matches;
    else if (["/swaps", "/swap-requests"].includes(path)) data = [];
    else {
      await route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ error: "Unknown synthetic endpoint" }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(data),
    });
  });
  return state;
}
async function addSkill(page: Page, name: string) {
  await page.getByRole("button", { name: "Add Skill", exact: true }).click();
  await page.getByLabel("Choose a Skill", { exact: true }).fill(name);
  await page.getByRole("option", { name, exact: true }).click();
  await page.getByRole("button", { name: "Save Skill", exact: true }).click();
}
test("saving a supported offering allows postponing the optional assessment without a start", async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto("/my-skills");
  await addSkill(page, "Python Programming Fundamentals");
  await expect(page.getByRole("dialog")).toContainText(
    "Skill saved",
  );
  expect(state.offered).toHaveLength(1);
  const starts = [] as string[];
  page.on("request", request => { if (request.method() === "POST" && request.url().includes("/assessments/")) starts.push(request.url()); });
  await page.getByRole("dialog", { name: "Skill saved" }).getByRole("button", { name: "Maybe later" }).click();
  expect(starts).toHaveLength(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(state.basicDismissed).toBe(true);
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Take Assessment", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
for (const action of ["Close", "Escape", "View assessment"]) {
  test(`optional assessment invitation ${action} preserves the skill without starting an attempt`, async ({ page }, info) => {
    const state = await fixture(page);
    const posts: string[] = [];
    page.on("request", request => { if (request.method() === "POST" && request.url().includes("/assessments/")) posts.push(request.url()); });
    await page.goto("/my-skills");
    await addSkill(page, "Python Programming Fundamentals");
    const invitation = page.getByRole("dialog", { name: "Skill saved" });
    await expect(invitation).toBeVisible();
    if (action === "View assessment") await page.screenshot({ path: info.outputPath("optional-assessment.png") });
    if (action === "Escape") await page.keyboard.press("Escape");
    else await invitation.getByRole("button", { name: action, exact: true }).click();
    await expect(invitation).toHaveCount(0);
    expect(state.offered).toHaveLength(1);
    if (action === "View assessment") {
      await expect(page.getByRole("button", { name: "Start assessment" })).toBeEnabled();
      await expect(page.getByText("20 min", { exact: true })).toBeVisible();
    } else {
      expect(state.basicDismissed).toBe(true);
      await expect(page.getByRole("link", { name: "Take Assessment", exact: true })).toBeVisible();
    }
    expect(posts).toHaveLength(0);
  });
}
test("unsupported teaching skills remain available without invented assessments", async ({
  page,
}) => {
  await fixture(page);
  await page.goto("/my-skills");
  await addSkill(page, "SQL Fundamentals");
  await expect(page.getByRole("status")).toContainText(
    "No assessment has been published for this skill.",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Take Assessment", exact: true }),
  ).toHaveCount(0);
});
test("Basic pass ends at Amateur while an authorized internal Advanced attempt retains secure result behavior", async ({
  page,
}) => {
  const state = await fixture(page);
  state.offered.push({
    id: "skill",
    offeringId: "offering",
    name: "Fixture Supported",
    category: "technology",
    basicAvailable: true,
    advancedAvailable: true,
  });
  await page.goto("/assessments/offerings/offering");
  await page
    .getByRole("button", { name: "Start assessment", exact: true })
    .click();
  await expect(page.getByRole("radio")).toHaveCount(20);
  for (let i = 1; i <= 10; i++)
    await page
      .getByRole("radio", { name: `Choice A ${i}`, exact: true })
      .check();
  await page.getByRole("button", { name: "Submit Assessment", exact: true }).press("Enter");
  const confirmation = page.getByRole("alertdialog", { name: "Submit assessment?" });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "Submit assessment", exact: true }).click();
  await expect(page.getByRole("status").filter({ has: page.getByRole("heading", { name: "Assessment Passed" }) })).toContainText(/Badge earned.*Amateur/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Take Advanced Assessment", exact: true })).toHaveCount(0);
  expect(Object.keys(state.submits[0])).toEqual(["answers"]);
  await expect(
    page.getByText("8/10 points (80.0%)", { exact: false }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/assessments/offerings/offering");
  await expect(page.getByRole("button", { name: "Take Advanced Assessment", exact: true })).toHaveCount(0);
  // The retained implementation is exercised through an explicitly enabled internal fixture,
  // without bringing a student upgrade entry point back into the defense interface.
  state.level = "ADVANCED"; state.result = null;
  await page.goto("/assessments/attempt");
  await expect(
    page.getByText("Advanced assessment format: applied scenario choices", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Synthetic applied scenario reasoning outcomes.", {
      exact: false,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByText("no hands-on performance is observed", { exact: false }),
  ).toBeVisible();
  for (let i = 1; i <= 5; i++)
    await page
      .getByRole("radio", { name: `Choice A ${i}`, exact: true })
      .check();
  await page.getByRole("button", { name: "Submit Assessment", exact: true }).press("Enter");
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "Submit assessment", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Passing threshold not reached", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("status").filter({ has: page.getByRole("heading", { name: "Passing threshold not reached" }) })).toContainText(/Current badge.*Amateur/);
  expect(state.tier).toBe("AMATEUR");
});
test("portfolio contains complete lists, truthful empty metrics and badge meanings", async ({
  page,
}) => {
  await fixture(page);
  await page.goto("/students/peer");
  await expect(
    page.getByRole("heading", { name: "Synthetic Peer" }),
  ).toBeVisible();
  await expect(
    page.getByText("Teaching topic 12", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Learning topic 12", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("No reviews yet", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Help & Support", exact: true }).click(); await page.getByRole("menuitem", { name: "How Knoxite Works" }).click(); await page.getByRole("dialog", { name: "How Knoxite Works" }).getByRole("button", { name: "Skill badges and assessments" }).click();
  await expect(
    page.getByText("Basic knowledge assessment passed, demonstrating foundational familiarity, not formal certification.", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("BSCS", { exact: false })).toBeVisible();
  await expect(
    page.getByLabel(
      "Historical Verified: previously passed a Knoxite Advanced assessment for this skill. This retained result is not formal certification.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByText("syntheticlag@fixture.example", { exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("registration uses server-configured college programs and program year levels", async ({
  page,
}) => {
  await fixture(page);
  await page.goto("/signup");
  const program = page.getByLabel("College program", { exact: true });
  await expect(program.locator("option")).toHaveCount(14);
  await program.selectOption({ label: "BS PHARM" });
  await expect(
    page.getByLabel("Year level", { exact: true }).locator("option"),
  ).toHaveCount(5);
  await expect(
    page.getByText("Senior High School", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Department", { exact: true })).toHaveCount(0);
});

test("server-authoritative roles recover a tampered browser role without a redirect loop", async ({
  page,
}) => {
  await fixture(page);
  await page.addInitScript(() =>
    localStorage.setItem(
      "knoxite_user",
      JSON.stringify({ id: "owner", name: "Synthetic Student", role: "ADMIN" }),
    ),
  );
  await page.goto("/admin/assessments");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Recommended Skill Partners" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("knoxite_user")!).role,
    ),
  ).toBe("USER");
});
test("failed public profile requests show errors rather than fabricated zero metrics", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/api/users/peer/profile", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: "Synthetic profile fetch failure" }),
    }),
  );
  await page.goto("/students/peer");
  await expect(page.getByRole("alert")).toHaveText(
    "Synthetic profile fetch failure",
  );
  await expect(page.getByText("No reviews yet", { exact: true })).toHaveCount(
    0,
  );
});
test("reciprocal match cards show evidence gaps and provide a working public-profile action", async ({
  page,
}) => {
  const state = await fixture(page);
  state.matches.push({
    id: "peer",
    name: "Synthetic Peer",
    avatarUrl: null,
    matchScore: null,
    offeredSkills: [
      { id: "s1", name: "Fixture teaching", tier: "NOT_ASSESSED" },
    ],
    wantedSkills: [{ id: "s2", name: "Fixture learning" }],
    matchingOfferedSkills: [{id:"s1",name:"Fixture teaching"}],
    matchingWantedSkills: [{id:"s2",name:"Fixture learning"}],
    matchDetails: {
      averageRating: null,
      ratingCount: 0,
      completionRate: null,
      proximity: { value: null, reason: "Academic information is incomplete." },
      missing: ["No validated peer ratings", "Incomplete academic information"],
    },
  });
  await page.goto("/knox-hub"); await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();
  await expect(page.getByText("Not yet ranked", { exact: true })).toBeVisible();
  await expect(page.getByText("4.8", { exact: true })).toHaveCount(0);
  await page.getByRole("article").getByRole("button", { name: "Why this recommendation?", exact: true }).click();
  await page.getByRole("link", { name: "View Profile", exact: true }).click();
  await expect(page).toHaveURL(/\/students\/peer$/);
  await expect(
    page.getByRole("heading", { name: "Synthetic Peer" }),
  ).toBeVisible();
});

function unrankedPeer(id = "peer", name = "Synthetic Peer") {
  return {
    id,
    name,
    avatarUrl: null,
    matchScore: null,
    offeredSkills: [
      { id: "teach", name: "Fixture teaching", tier: "NOT_ASSESSED" },
    ],
    wantedSkills: [{ id: "learn", name: "Fixture learning" }],
    matchingOfferedSkills: [
      { id: "teach", name: "Fixture teaching", tier: "NOT_ASSESSED" },
    ],
    matchingWantedSkills: [{ id: "learn", name: "Fixture learning" }],
    matchDetails: {
      averageRating: null,
      ratingCount: 0,
      completionRate: null,
      proximity: { value: null, reason: "Academic information is incomplete." },
      missing: [
        "No validated peer ratings",
        "Completion-rate evidence unavailable",
        "Incomplete academic information",
      ],
    },
  };
}
for (const path of ["/dashboard", "/knox-hub"]) {
  test(`new unranked students can send reciprocal swap requests from ${path}`, async ({
    page,
  }) => {
    const state = await fixture(page);
    // Isolate matching from the separately existing onboarding tour.
    await page.addInitScript(() =>
      (localStorage.setItem("knoxite:onboarding:v1:owner", "true")),
    );
    state.matches.push(unrankedPeer());
    await page.goto(path); if(path==="/knox-hub") await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();
    const group = page.getByRole("region", {
      name: "Skill Partners Not Yet Ranked (1)",
      exact: true,
    });
    await expect(group).toBeVisible();
    const heading = group.getByRole("heading", { name: "Skill Partners Not Yet Ranked (1)", exact: true });
    expect((await heading.boundingBox())!.height).toBeGreaterThan(10);
    await expect(group.getByText("Not yet ranked", { exact: true })).toBeVisible();
    const disclosure = group.getByRole("button", { name: "Why this recommendation?", exact: true });
    await expect(disclosure).toHaveAttribute("aria-expanded", "false");
    await group.getByRole("link", { name: "View Profile", exact: true }).click();
    await page.getByText("Recommendation details", { exact: true }).click();
    await expect(page.locator("[data-match-evidence]")).toContainText("You can still request or accept skill swaps.");
    await page.goBack();
    if (path === "/knox-hub") {
      await expect(page.getByRole("button", { name: "Compatible Matches", exact: true })).toHaveAttribute("aria-pressed", "true");
    }
    await expect(disclosure).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByText("1 match found", { exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Match groups", exact: true })).toHaveCount(0);
    const request = group.getByRole("button", {
      name: "Request Swap",
      exact: true,
    });
    await expect(request).toBeEnabled();
    await request.click();
    expect(state.requests).toHaveLength(0);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Send Swap Request", exact: true })
      .click();
    await expect.poll(() => state.requests.length).toBe(1);
    expect(state.requests[0]).toEqual({
      receiverId: "peer",
      offeredSkillId: "learn",
      wantedSkillId: "teach",
      message: expect.any(String),
    });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(disclosure).toHaveAttribute("aria-expanded", "false");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });
}
test("mixed cohorts keep unranked matches in a separate visible group without assigning zero", async ({
  page,
}) => {
  const state = await fixture(page);
  const peer = unrankedPeer();
  state.matches.push(
    {
      ...unrankedPeer("scored", "Synthetic Scored Peer"),
      matchScore: 81,
      matchDetails: {
        averageRating: 4.5,
        ratingCount: 2,
        completionRate: 0.8,
        proximity: {
          value: 0.6,
          reason: "Different department, same year level.",
        },
        missing: [],
      },
    },
    peer,
  );
  await page.goto("/knox-hub"); await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();
  await expect(
    page.getByRole("region", { name: "Skill Partners Not Yet Ranked (1)" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Ranked Skill Partners (1)" }),
  ).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Match groups" })).toHaveCount(0);
  await expect(page.getByText("2 matches found", { exact: true })).toBeVisible();
  const unranked = page.getByRole("article", {
    name: "Synthetic Peer compatible match",
    exact: true,
  });
  await expect(unranked.getByText("Not yet ranked", { exact: true })).toBeVisible();
  await expect(unranked).not.toContainText("Recommendation Score:");
  await expect(page.getByText("Recommendation Score: 81/100", { exact: true })).toBeVisible();
  expect(
    await page.getByRole("article").first().getAttribute("aria-label"),
  ).toBe("Synthetic Peer compatible match");
});

for (const path of ["/dashboard", "/knox-hub"]) {
  test(`recommendation scores show points with transparent one-partner evidence at ${path}`, async ({ page }) => {
    const state = await fixture(page);
    await page.addInitScript(() => (localStorage.setItem("knoxite:onboarding:v1:owner", "true")));
    state.matches.push(...[
      ["B", 4.8, 0.95, 0.8, 92.5], ["D", 5, 1, 0.6, 92], ["C", 4.2, 0.8, 1, 86],
    ].map(([name, rating, completion, proximity, score]) => ({
      ...unrankedPeer(`fixture-${name}`, `User ${name}`), matchScore: score,
      matchDetails: { averageRating: rating, completionRate: completion, ratingCount: 1,
        uniqueRatingPartners: 1, proximity: { value: proximity, reason: "Synthetic academic fixture." },
        contributions: { rating: Number(rating) * 10, completion: Number(completion) * 30, proximity: Number(proximity) * 20 }, missing: [] },
    })), unrankedPeer());
    await page.goto(path); if(path==="/knox-hub") await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();
    const scored = page.getByRole("region", { name: "Ranked Skill Partners (3)", exact: true });
    await expect(scored.getByRole("article")).toHaveCount(3);
    await expect(scored.getByRole("article").getByRole("heading", { level: 3 })).toHaveText(["User B", "User D", "User C"]);
    for (const label of ["Recommendation Score: 92.5/100", "Recommendation Score: 92/100", "Recommendation Score: 86/100"])
      await expect(scored.getByText(label, { exact: true })).toBeVisible();
    await expect(page.locator("main")).not.toContainText("WRMR");
    const first = scored.getByRole("article").first();
    await first.getByRole("button", { name: "Why this recommendation?", exact: true }).click();
    await expect(first.getByText("Recommendation factors", { exact: true })).toBeVisible();
    const calculation = first.getByRole("region", { name: "Score calculation", exact: true });
    await expect(calculation).toBeHidden();
    await first.getByRole("button", { name: "How is the score calculated?", exact: true }).click();
    for (const points of ["48/50 pts", "28.5/30 pts", "16/20 pts"])
      await expect(calculation.getByText(points, { exact: true })).toBeVisible();
    await expect(page.getByText("How matching works", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Help & Support", exact: true }).click(); await page.getByRole("menuitem", { name: "How Knoxite Works" }).click(); await page.getByRole("dialog", { name: "How Knoxite Works" }).getByRole("button", { name: "Skill matching" }).click();
    const help = page.getByRole("dialog");
    await expect(help).toContainText("student ratings (50%), exchange completion (30%), and academic similarity (20%)");
    await expect(help).toContainText("out of 100 points");
    await expect(help).toContainText("does not predict whether a swap will succeed");
    await page.keyboard.press("Escape");
    await expect(first.getByText("Rated 4.8 out of 5 by 1 exchange partner.", { exact: true })).toBeVisible();
    await expect(first.getByRole("button", { name: "Request Swap", exact: true })).toBeEnabled();
    const unranked = page.getByRole("region", { name: "Skill Partners Not Yet Ranked (1)", exact: true });
    await expect(unranked).not.toContainText("Recommendation Score:");
    await unranked.getByRole("button", { name: "Why this recommendation?", exact: true }).click();
    await expect(unranked.getByRole("button", { name: "Request Swap", exact: true })).toBeEnabled();
    await page.route("**/api/users/fixture-B/profile", route => route.fulfill({ json: { ...state.matches[0], metrics: { averageRating: null, ratingCount: 0, completedSwaps: null } } }));
    await first.getByRole("link", { name: "View Profile", exact: true }).click();
    await page.getByText("Recommendation details", { exact: true }).click();
    await expect(page.locator("[data-match-evidence]")).toContainText("Peer feedback");
    await expect(page.locator("[data-match-evidence]")).toContainText("Peer feedback comes from one swap partner so far.");
  });
  test(`match score rounding and missing values remain distinct at ${path}`, async ({ page }) => {
    const state = await fixture(page);
    await page.addInitScript(() => (localStorage.setItem("knoxite:onboarding:v1:owner", "true")));
    state.matches.push(...[100, 88.76, 88.7, 0, null].map((score, i) => ({
      ...unrankedPeer(`format-${i}`, `Formatting Peer ${i}`), matchScore: score,
    })));
    await page.goto(path); if(path==="/knox-hub") await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();
    const ranked = page.getByRole("region", { name: "Ranked Skill Partners (4)", exact: true });
    await expect(ranked.getByRole("article").getByRole("heading", { level: 3 })).toHaveText(["Formatting Peer 0", "Formatting Peer 1", "Formatting Peer 2", "Formatting Peer 3"]);
    for (const label of ["Recommendation Score: 100/100", "Recommendation Score: 88.8/100", "Recommendation Score: 88.7/100", "Recommendation Score: 0/100"])
      await expect(ranked.getByText(label, { exact: true })).toBeVisible();
    const unranked = page.getByRole("article", { name: "Formatting Peer 4 compatible match", exact: true });
    await expect(unranked.getByText("Not yet ranked", { exact: true })).toBeVisible();
    await expect(unranked).not.toContainText("Recommendation Score:");
    await unranked.getByRole("button", { name: "Why this recommendation?", exact: true }).click();
    await expect(unranked.getByRole("button", { name: "Request Swap", exact: true })).toBeEnabled();
  });
}

test("leaderboard eligibility explains two distinct partners without restricting matches", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/api/leaderboard", (route) =>
    route.fulfill({
      json: {
        topMentors: [],
        viewer: {
          eligible: false,
          reasons: [
            "Complete exchanges with at least two distinct partners for leaderboard eligibility.",
            "Complete exchanges with at least two distinct partners for leaderboard eligibility.",
            "No validated peer rating is available.",
          ],
        },
      },
    }),
  );
  await page.route("**/api/leaderboard/swaps", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto("/leaderboard");
  await expect(page.getByRole("status")).toContainText("two different swap partners");
  await expect(page.getByRole("status")).toContainText("No student rating from a verified exchange yet.");
  expect((await page.getByRole("status").innerText()).match(/Complete exchanges/g)).toHaveLength(1);
  await expect(page.getByRole("status")).toContainText("request swaps");
  await expect(page.getByText("No mentors ranked yet.")).toBeVisible();
  await expect(page.getByText("Your Standing", { exact: true })).toHaveCount(0);
});

test("activity order follows distinct partners rather than larger raw swap totals", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/api/leaderboard", (route) =>
    route.fulfill({
      json: { topMentors: [], viewer: { eligible: false, reasons: [] } },
    }),
  );
  await page.route("**/api/leaderboard/swaps", (route) =>
    route.fulfill({
      json: [
        {
          id: "diverse",
          name: "Diverse Student",
          totalSwaps: 3,
          uniqueCompletedPartners: 3,
          completionRate: 0.75,
        },
        {
          id: "repeat",
          name: "Repeat Student",
          totalSwaps: 100,
          uniqueCompletedPartners: 2,
          completionRate: 1,
        },
      ],
    }),
  );
  await page.goto("/leaderboard");
  await page.getByRole("tab", { name: "Most Active", exact: true }).click();
  const names = page.getByRole("tabpanel").getByRole("heading", { level: 3 });
  await expect(names).toHaveText(["Diverse Student", "Repeat Student"]);
  await expect(
    page.getByText("100", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("3 different students · 75.0% completion", { exact: true })).toBeVisible();
  await expect(page.getByText("2 different students · 100.0% completion", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Help & Support", exact: true }).click(); await page.getByRole("menuitem", { name: "How Knoxite Works" }).click(); await page.getByRole("dialog", { name: "How Knoxite Works" }).getByRole("button", { name: "Ratings and leaderboards" }).click();
  await expect(page.getByRole("dialog")).toContainText("Most Active counts different swap partners first, then compares completion rates.");
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("public portfolios identify provisional colleges without presenting validated proximity", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/api/users/peer/profile", (route) =>
    route.fulfill({
      json: {
        id: "peer",
        name: "Provisional Student",
        bio: "",
        avatarUrl: null,
        program: { id: "p", code: "BSCS", label: "BSCS" },
        yearLevel: { id: "y", name: "1st Year" },
        department: null,
        proposedDepartment: { name: "College of Computer Studies" },
        offeredSkills: [],
        wantedSkills: [],
        metrics: {
          averageRating: null,
          ratingCount: 0,
          uniqueRatingPartners: 0,
          completedSwaps: 0,
        },
      },
    }),
  );
  await page.goto("/students/peer");
  await expect(page.getByText("Proposed college: College of Computer Studies.",{exact:false})).toBeHidden();
  await page.getByText("Academic information pending",{exact:true}).click();
  await expect(
    page.getByText("Proposed college: College of Computer Studies.", {
      exact: false,
    }),
  ).toContainText("does not contribute to academic similarity in recommendation scores");
  await page.getByRole("button", { name: "Help & Support", exact: true }).click(); await page.getByRole("menuitem", { name: "How Knoxite Works" }).click(); await page.getByRole("dialog", { name: "How Knoxite Works" }).getByRole("button", { name: "Ratings and leaderboards" }).click();
  await expect(page.getByRole("dialog")).toContainText("averaged for each swap partner first");
  await page.keyboard.press("Escape");
  await expect(page.locator("main")).not.toContainText("WRMR");
  await expect(
    page.getByText("Department unavailable", { exact: false }),
  ).toBeVisible();
});

test("administrators import the provisional mapping without assigning official validation", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/api/profile", (route) =>
    route.fulfill({
      json: { id: "owner", name: "Synthetic Admin", role: "ADMIN" },
    }),
  );
  let imported = false;
  const mutations: string[] = [];
  await page.route("**/api/admin/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === "POST") {
      mutations.push(path);
      imported = true;
    }
    const programs = catalog.programs.map((p: any) => {
      const department = draftDepartments.departments.find((d: any) =>
        d.programCodes.includes(p.code),
      );
      return {
        ...p,
        id: p.code,
        yearLevels: [],
        mappingVersion: imported ? 1 : 0,
        mappingValidatedAt: null,
        department: imported ? department : null,
      };
    });
    await route.fulfill({
      json: path.endsWith("/academic-programs")
        ? {
            programs,
            departments: draftDepartments.departments.map((d: any) => ({
              ...d,
              id: d.code,
            })),
            yearLevels: [],
            provisionalDraft: draftDepartments,
          }
        : [],
    });
  });
  await page.goto("/admin/assessments?section=academic");
  await page.getByText("Academic maintenance", { exact: true }).click();
  await page
    .getByRole("button", { name: "Review Mappings", exact: true })
    .click();
  await expect(
    page.getByText("College of Computer Studies: BSCS, BSIT", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Import Provisional Mapping", exact: true })
    .click();
  await expect(
  page.getByRole("status").filter({
    hasText: "Provisional mapping imported",
  }),
).toContainText("no official validation");
  const nursingRow = page
  .getByRole("table", { name: "Academic program directory" })
  .getByRole("row")
  .filter({ has: page.getByRole("cell", { name: "BSN", exact: true }) });

await expect(nursingRow).toContainText("College of Nursing");
await expect(nursingRow).toContainText("Provisional");
await expect(nursingRow).toContainText("Excluded from WRMR");
  expect(mutations).toEqual([
    "/api/admin/academic-programs/provisional-mapping",
  ]);
});

test("archived duplicate colleges are excluded from the official department selector", async ({ page }) => {
  await fixture(page);
  await page.route("**/api/profile", (route) => route.fulfill({ json: { id: "owner", name: "Synthetic Admin", role: "ADMIN" } }));
  await page.route("**/api/admin/**", (route) => route.fulfill({
    json: new URL(route.request().url()).pathname.endsWith("/academic-programs") ? {
      programs: [], yearLevels: [], departments: [
        { id: "cas", code: "CAS", name: "College of Arts and Sciences", isActive: true },
        { id: "old-cas", code: "COLLEGE_ARTS_SCIENCES", name: "College of Arts and Sciences", isActive: false },
        { id: "ccs", code: "CCS", name: "College of Computer Studies", isActive: false },
        { id: "kept-ccs", code: "COLLEGE_COMPUTER_STUDIES", name: "College of Computer Studies", isActive: true },
      ],
    } : [],
  }));
  await page.goto("/admin/assessments?section=academic");
  await page.getByRole("button", { name: "Change Department", exact: true }).click();
  const options = page.getByRole("combobox", { name: /^Official department/ }).locator("option");
  await expect(options).toHaveText(["Select confirmed department", "College of Arts and Sciences", "College of Computer Studies"]);
});

test("private administrator review records a neutral disposition without account penalties", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/api/profile", (route) =>
    route.fulfill({
      json: { id: "owner", name: "Synthetic Admin", role: "ADMIN" },
    }),
  );
  let opened = false,
    closed = false;
  const mutations: string[] = [];
  await page.route("**/api/admin/integrity/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (method !== "GET") {
      mutations.push(`${method} ${path}`);
      if (method === "POST") opened = true;
      if (method === "PATCH") closed = true;
    }
    let response: any = method === "POST" ? { id: "review", status: "PENDING" } : { message: "Saved" };
    if (method === "GET" && path.endsWith("/signals"))
      response = {
        users: [
          { id: "a", name: "Student A" },
          { id: "b", name: "Student B" },
        ],
        signals: [
          {
            userIds: ["a", "b"],
            completedExchanges: 20,
            reciprocalFiveStarExchanges: 20,
            fastestGapMs: 60000,
            medianGapMs: 120000,
            firstCompletedAt: "2026-11-01",
            lastCompletedAt: "2026-11-07",
          },
        ],
      };
    if (method === "GET" && path.endsWith("/reviews"))
      response = opened
        ? [
            {
              id: "review",
              status: closed ? "DISMISSED" : "PENDING",
              details: {
                revision: 1,
                userIds: ["a", "b"],
                events: [
                  {
                    at: "2026-11-07",
                    action: "OPENED",
                    notes: "Independent evidence needed",
                  },
                ],
              },
            },
          ]
        : [];
    await route.fulfill({ json: response });
  });
  await page.goto("/admin/integrity");
  await expect(
    page.getByText("not findings of misconduct", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "View evidence", exact: true }).click();
  await page
    .getByLabel("Review notes")
    .fill("Independent evidence needed");
  await page
    .getByRole("button", { name: "Start review", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("No account");
  await expect(page.getByRole("dialog", { name: "Observed evidence" })).toBeHidden();
  await expect(page.locator("#integrity-case-review")).toBeFocused();
  await page
    .getByLabel("Review outcome", { exact: true })
    .selectOption("NO_ACTION");
  await page
    .getByLabel("Review notes")
    .fill("Legitimate repeated learning; no action.");
  await page
    .getByRole("button", { name: "Save review outcome", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Student A and Student B \u00b7 Dismissed",
      exact: true,
    }),
  ).toBeVisible();
  expect(mutations).toEqual([
    "POST /api/admin/integrity/reviews",
    "PATCH /api/admin/integrity/reviews/review",
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("unavailable academic options disable registration until a successful retry", async ({
  page,
}) => {
  await fixture(page);
  let available = false;
  let requests = 0;
  await page.route("**/api/auth/academic-options", async (route) => {
    requests++;
    if (!available) {
      await route.fulfill({
        status: 503,
        json: {
          error:
            "College programs and year levels are temporarily unavailable. Please try again later.",
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        programs: catalog.programs.map((p: any) => ({
          ...p,
          id: p.code,
          yearLevels: catalog.yearLevels.map((y: any) => ({
            ...y,
            id: y.code,
          })),
        })),
        yearLevels: catalog.yearLevels,
        registrationPolicy:{available:true,noticeVersion:"DRAFT_CI_NOTICE_v1",approved:false},
      },
    });
  });
  await page.goto("/signup");
  const academicError = page.getByRole("alert").filter({ hasText: "College programs and year levels" });
  await expect(academicError).toContainText(
    "temporarily unavailable",
  );
  await expect(
    page.getByLabel("College program", { exact: true }),
  ).toBeDisabled();
  await expect(page.getByLabel("Year level", { exact: true })).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Create account", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel("Full name", { exact: true })
    .fill("Preserved Student Name");
  available = true;
  await page
    .getByRole("button", { name: "Retry Academic Options", exact: true })
    .click();
  await expect(academicError).toHaveCount(0);
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue(
    "Preserved Student Name",
  );
  const program = page.getByLabel("College program", { exact: true });
  await expect(program.locator("option")).toHaveCount(14);
  await program.selectOption({ label: "BSCS" });
  await expect(
    page.getByLabel("Year level", { exact: true }).locator("option"),
  ).toHaveCount(5);
  await expect(
    page.getByRole("button", { name: "Create account", exact: true }),
  ).toBeEnabled();
  expect(requests).toBe(2);
});

test("empty catalog responses never appear as usable registration choices", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/api/auth/academic-options", (route) =>
    route.fulfill({ json: { programs: [], yearLevels: [] } }),
  );
  await page.goto("/signup");
  await expect(page.getByRole("alert").filter({ hasText: "College programs and year levels" })).toContainText("not been configured");
  await expect(
    page.getByRole("button", { name: "Create account", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Retry Academic Options", exact: true }),
  ).toBeVisible();
});


for(const path of ["/dashboard","/knox-hub"]){
  test(`minimal compatible peer header counts matches without a standalone tab at ${path}`,async({page})=>{
    const state=await fixture(page);await page.addInitScript(()=>(localStorage.setItem("knoxite:onboarding:v1:owner", "true")));
    state.matches.push(unrankedPeer("only","Synthetic Only Peer"));await page.goto(path); if(path==="/knox-hub") await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();
    await expect(page.getByRole("heading",{name:path === "/knox-hub" ? "Recommended Skill Partners" : "Compatible Students",exact:true})).toBeVisible();await expect(page.getByText("1 match found",{exact:true})).toBeVisible();await expect(page.getByRole("navigation",{name:"Match groups",exact:true})).toHaveCount(0);
    await expect(page.getByText("Recommendation Score: 0/100",{exact:true})).toHaveCount(0);await page.getByRole("article").getByRole("button",{name:"Why this recommendation?",exact:true}).click();await expect(page.getByRole("button",{name:"Request Swap",exact:true})).toBeEnabled();
    state.matches.push({...unrankedPeer("two","Synthetic Scored Peer"),matchScore:88.7},unrankedPeer("three","Synthetic Third Peer"));await page.reload(); if(path==="/knox-hub") await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();
    await expect(page.getByText("3 matches found",{exact:true})).toBeVisible();await expect(page.getByText("Recommendation Score: 88.7/100",{exact:true})).toBeVisible();
    await expect(page.getByRole("region",{name:"Skill Partners Not Yet Ranked (2)",exact:true}).getByRole("article")).toHaveCount(2);
    await expect(page.getByText("Ranked Matches",{exact:false})).toHaveCount(0);await expect(page.getByText("How matching works",{exact:true})).toHaveCount(0);await page.getByRole("button", { name: "Help & Support", exact: true }).click(); await page.getByRole("menuitem", { name: "How Knoxite Works" }).click(); await page.getByRole("dialog", { name: "How Knoxite Works" }).getByRole("button", { name: "Skill matching" }).click();await expect(page.getByRole("dialog")).toContainText("Recommendation scores consider student ratings");
    for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  });
}

test("supported assessment navigation keeps its destination and shows the empty history on the assessment page",async({page})=>{
  const state=await fixture(page);state.offered.push({id:"skill",offeringId:"offering",name:"Fixture Supported",category:"technology",basicAvailable:true,basicStartEligible:true,hasAssessmentHistory:false,tier:"NOT_ASSESSED"});
  await page.goto("/my-skills");await expect(page.getByRole("link",{name:"Assessment History",exact:true})).toHaveCount(0);await page.getByRole("link",{name:"Take Assessment",exact:true}).press("Enter");await expect(page).toHaveURL(/assessments\/offerings\/offering$/);
  await expect(page.getByRole("heading",{name:"Your assessment history",exact:true})).toBeVisible();await expect(page.getByText("No attempts yet.",{exact:true})).toBeVisible();
  const back=page.getByRole("link",{name:"Back to My Skills",exact:true});await expect(back).toHaveAttribute("data-slot","button");await back.focus();await page.keyboard.press("Enter");await expect(page).toHaveURL(/my-skills$/);
});
for (const path of ["/dashboard", "/knox-hub"]) {
  for (const theme of ["light", "dark"] as const) {
    const cohorts = path === "/knox-hub" ? (["unranked", "ranked", "listings"] as const) : (["unranked", "ranked"] as const);
    for (const cohort of cohorts) {
      test(`expandable match cards pack independently on ${path} in ${theme} (${cohort})`, async ({ page, browserName }, info) => {
        const state = await fixture(page);
        await page.addInitScript(theme => {
          localStorage.setItem("knoxite:onboarding:v1:owner", "true");
          localStorage.setItem("theme_owner", theme);
        }, theme);
        const longSkill = "Foundations of Applied Data Visualization and Interactive Programming ".repeat(2).trim();
        const unranked = Array.from({ length: 3 }, (_, i) => unrankedPeer(
          `unranked-${i}`, i === 2 ? "Synthetic Student With an Unusually Long Name for Narrow Cards" : `Unranked Student ${i + 1}`,
        ));
        const ranked = [99, 94, 88, 80].map((score, i) => ({
          ...unrankedPeer(`ranked-${i}`, `Ranked Student ${i + 1}`), matchScore: score,
        }));
        const general = Array.from({ length: 4 }, (_, i) => ({
          ...unrankedPeer(`listing-${i}`, `Listing Student ${i + 1}`),
          isReciprocal: false,
        }));
        for (const peer of [...unranked, ...ranked, ...general]) {
          peer.offeredSkills[0].name = longSkill;
          peer.matchingOfferedSkills[0].name = longSkill;
        }
        state.matches.push(...ranked, ...unranked, ...(path === "/knox-hub" ? general : []));
        await page.goto(path, { waitUntil: "domcontentloaded" });
        if (path === "/knox-hub") {
          await page.getByRole("region", { name: "Skill Supply and Demand" }).getByRole("button").filter({ has: page.getByText(longSkill, { exact: true }) }).click();
        }
        await expect(page.locator("html")).toHaveClass(theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b).*$/);
        const { label, peers, match } = {
          unranked: { label: "Skill Partners Not Yet Ranked (3)", peers: unranked, match: true },
          ranked: { label: "Ranked Skill Partners (4)", peers: ranked, match: true },
          listings: { label: "Student Skills (4)", peers: general, match: false },
        }[cohort];
        const mobile = info.project.name === "mobile";
        const group = page.getByRole("region", { name: label, exact: true });
        if (peers === unranked) {
          const heading = group.getByRole("heading", { name: label, exact: true });
          await expect(heading).toBeVisible();
          expect((await heading.boundingBox())!.height).toBeGreaterThan(10);
          await expect(group.getByText("These students are not ranked yet — you can still request a skill swap.", { exact: true })).toBeVisible();
          await expect(group.getByTitle("You learn: " + longSkill)).toHaveCount(unranked.length);
        }
        const cards = group.getByRole("article");
        expect(await cards.evaluateAll(nodes => nodes.map(node => node.getAttribute("aria-label"))))
          .toEqual(peers.map(peer => `${peer.name} ${match ? "compatible match" : "student profile"}`));
        if (peers === ranked) {
          expect(await cards.getByText("Recommendation Score:", { exact: false }).allTextContents())
            .toEqual(["Recommendation Score: 99/100", "Recommendation Score: 94/100", "Recommendation Score: 88/100", "Recommendation Score: 80/100"]);
        }
        const toggles = cards.getByRole("button", { name: /^(Why this recommendation\?|Hide recommendation details|View Details|Hide details)$/ });
        const first = toggles.nth(0);
        const second = toggles.nth(1);
        const positions = () => cards.evaluateAll(nodes => nodes.map(node => {
          const { top, bottom, left, right, width, height } = node.getBoundingClientRect();
          return { top, bottom, left, right, width, height };
        }));
        const checkPacking = async (columns: number) => {
          await expect.poll(async () => {
            const bounds = await positions();
            const validOrder = peers !== ranked || bounds.every((card, i) => {
              if (i === 0) return true;
              const previous = bounds[i - 1];
              return card.top > previous.top || (Math.abs(card.top - previous.top) < 1 && card.left > previous.left);
            });
            const validGaps = bounds.every((card, i) => {
              const above = bounds.slice(0, i).reverse().find(candidate => Math.abs(candidate.left - card.left) < 1);
              if (above) return Math.abs(card.top - above.bottom - 16) < 1;
              return i === 0 || (columns > 1 && card.left >= bounds[0].right && Math.abs(card.top - bounds[0].top) < 1);
            });
            return { validOrder, validGaps };
          }).toEqual({ validOrder: true, validGaps: true });
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        };
        const columns = mobile ? 1 : 2;
        await expect(group.getByRole("button", { name: match ? "Why this recommendation?" : "View Details", exact: true })).toHaveCount(peers.length);
        await checkPacking(columns);
        const collapsed = await positions();
        const surfaceLeft = () => page.locator("header.knoxite-student-header, main, aside").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().left));
        const initialSurfaceLeft = await surfaceLeft();
        if (browserName === "chromium" && peers === unranked) await group.screenshot({ path: info.outputPath("collapsed.png"), animations: "disabled" });

        await first.focus();
        await page.keyboard.press("Enter");
        await expect(first).toHaveAttribute("aria-expanded", "true");
        await expect(first).toBeFocused();
        await checkPacking(columns);
        expect(await surfaceLeft()).toEqual(initialSurfaceLeft);
        const firstExpanded = await positions();
        expect(firstExpanded[0].height).toBeGreaterThan(collapsed[0].height);
        expect(firstExpanded[1].height).toBe(collapsed[1].height);
        if (!mobile && peers !== ranked && peers.length > 3) {
          expect(firstExpanded[3].top - firstExpanded[1].top).toBe(collapsed[3].top - collapsed[1].top);
        }
        if (browserName === "chromium" && (peers === unranked || peers === ranked || peers === general)) {
          const file = peers === ranked ? "ranked-first-expanded.png" : peers === general ? "listings-first-expanded.png" : "first-expanded.png";
          await group.screenshot({ path: info.outputPath(file), animations: "disabled" });
        }

        await first.focus();
        const profile = cards.nth(0).getByRole("link", { name: "View Profile" });
        // WebKit defaults to skipping links in sequential focus navigation.
        if (!match && browserName === "webkit") await profile.focus();
        else await page.keyboard.press("Tab");
        if (match) {
          const calculation = cards.nth(0).getByRole("button", { name: /^(How is the score calculated\?|Hide score calculation)$/ });
          await expect(calculation).toBeFocused();
          await page.keyboard.press("Space");
          await expect(calculation).toHaveAttribute("aria-expanded", "true");
          await checkPacking(columns);
          expect(await surfaceLeft()).toEqual(initialSurfaceLeft);
          const calculated = await positions();
          expect(calculated[0].height).toBeGreaterThan(firstExpanded[0].height);
          expect(calculated[0].width).toBe(firstExpanded[0].width);
          expect(calculated[1].height).toBe(firstExpanded[1].height);
          await page.keyboard.press("Space");
          await expect(calculation).toHaveAttribute("aria-expanded", "false");
          await first.focus();
          await page.keyboard.press("Shift+Tab");
          await expect(cards.nth(0).getByRole("button", { name: "Request Swap" })).toBeFocused();
          if (browserName === "webkit") await profile.focus();
          else await page.keyboard.press("Shift+Tab");
          await expect(profile).toBeFocused();
          await page.keyboard.press("Tab");
          await expect(cards.nth(0).getByRole("button", { name: "Request Swap" })).toBeFocused();
          await second.focus();
        } else {
          await expect(cards.nth(0).getByRole("link", { name: "View Profile" })).toBeFocused();
          await expect(cards.getByRole("button", { name: "Request Swap" })).toHaveCount(0);
          await page.keyboard.press("Tab");
        }
        await expect(second).toBeFocused();
        await page.keyboard.press("Space");
        await expect(second).toHaveAttribute("aria-expanded", "true");
        await checkPacking(columns);
        if (browserName === "chromium" && peers === unranked) await group.screenshot({ path: info.outputPath("both-expanded.png"), animations: "disabled" });

        await first.press("Enter");
        await expect(first).toHaveAttribute("aria-expanded", "false");
        await expect(second).toHaveAttribute("aria-expanded", "true");
        await checkPacking(columns);
        if (browserName === "chromium" && peers === unranked) await group.screenshot({ path: info.outputPath("second-expanded.png"), animations: "disabled" });
        await second.press("Enter");
        await expect(second).toHaveAttribute("aria-expanded", "false");
        await expect.poll(async () => (await positions()).map(card => card.height)).toEqual(collapsed.map(card => card.height));
        if (peers === unranked) {
          const original = page.viewportSize()!;
          await first.press("Enter");
          await page.setViewportSize({ width: mobile ? 1280 : 320, height: original.height });
          await checkPacking(mobile ? 2 : 1);
          await expect(first).toHaveAttribute("aria-expanded", "true");
          await page.setViewportSize(original);
          await first.press("Enter");
          await checkPacking(columns);
        }
      });
    }
  }
}

for (const path of ["/dashboard", "/knox-hub"]) test(`recommendation actions fit the actual two-column layout on ${path}`, async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await fixture(page);
  await page.addInitScript(() => localStorage.setItem("knoxite:onboarding:v1:owner", "true"));
  state.matches.push(
    { ...unrankedPeer("ranked-row", "Ranked Fixture"), matchScore: 93 },
    { ...unrankedPeer("ranked-pair", "Other Ranked Fixture"), matchScore: 90 },
    unrankedPeer("unranked-row", "Unranked Fixture"),
    unrankedPeer("unranked-pair", "Other Unranked Fixture"),
  );
  await page.goto(path);
  if (path === "/knox-hub") await page.getByRole("button", { name: "Compatible Matches", exact: true }).click();
  for (const name of ["Ranked Fixture", "Unranked Fixture"]) {
    const card = page.getByRole("article", { name: `${name} compatible match`, exact: true });
    const profile = card.getByRole("link", { name: "View Profile" });
    const swap = card.getByRole("button", { name: "Request Swap" });
    const why = card.getByRole("button", { name: "Why this recommendation?" });
    await expect(why).toBeVisible();
    const bounds = (await card.boundingBox())!;
    const [profileBox, swapBox, whyBox] = await Promise.all([profile.boundingBox(), swap.boundingBox(), why.boundingBox()]);
    if (path === "/dashboard") expect(bounds.width - 34).toBeLessThan(448);
    expect(whyBox!.x - (swapBox!.x + swapBox!.width)).toBeGreaterThanOrEqual(7);
    expect(Math.abs(profileBox!.y - swapBox!.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(whyBox!.y + whyBox!.height / 2 - swapBox!.y - swapBox!.height / 2)).toBeLessThanOrEqual(1);
    expect(bounds.x + bounds.width - whyBox!.x - whyBox!.width).toBeCloseTo(17, 0);
    expect((await card.locator("xpath=../following-sibling::*[1]").boundingBox())!.x).toBeGreaterThan(bounds.x);
  }
  await page.getByRole("region", { name: "Ranked Skill Partners (2)", exact: true })
    .screenshot({ path: info.outputPath(`actions-${path.slice(1)}.png`), animations: "disabled" });
  await page.setViewportSize({ width: 320, height: 700 });
  const card = page.getByRole("article", { name: "Ranked Fixture compatible match", exact: true });
  const swap = await card.getByRole("button", { name: "Request Swap" }).boundingBox();
  const why = await card.getByRole("button", { name: "Why this recommendation?" }).boundingBox();
  expect(why!.y).toBeGreaterThanOrEqual(swap!.y + swap!.height);
});
