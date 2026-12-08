import { test, expect, Page, devices } from "@playwright/test";

async function fixture(page: Page, role: "USER" | "ADMIN" = "USER") {
  const counts = new Map<string, number>();
  const holds = new Map<string, { after: number; wait: Promise<void>; release: () => void }>();
  const state = { expired: false, failed: false, name: "Private Synthetic Name", role };
  await page.addInitScript(() => {
    localStorage.setItem("knoxite_token", "synthetic-loader-session");
    localStorage.setItem("knoxite_user", JSON.stringify({ id: "loader-student", role: "USER", name: "Private Cached Name" }));
    (localStorage.setItem("knoxite:onboarding:v1:loader-student", "true"));
  });
  await page.route("**/*", async route => {
    const u = new URL(route.request().url());
    if (u.origin === "http://127.0.0.1:5174") return route.continue();
    if (u.origin !== "http://127.0.0.1:5009") return route.abort();
    const p = u.pathname.replace(/\/$/, "");
    const n = (counts.get(p) || 0) + 1; counts.set(p, n);
    const hold = holds.get(p); if (hold && n > hold.after) await hold.wait;
    if (state.expired) return route.fulfill({ status: 401, json: { error: "Synthetic session expired" } });
    if (state.failed && holds.has(p)) return route.fulfill({ status: 503, json: { error: "Synthetic data unavailable" } });
    if (p === "/api/profile") return route.fulfill({ json: { id: "loader-student", role: state.role, name: state.name, email: "student@fixture.test", programId: "program", yearLevelId: "year", avatarUrl: null, offeredSkills: [], wantedSkills: [], metrics: { averageRating: null, completedSwaps: 0 } } });
    if (p === "/api/profile/update") { state.name = route.request().postDataJSON().name; return route.fulfill({ json: {} }); }
    if (p === "/api/auth/session-status") return route.fulfill({ json: { enabled: false } });
    if (p === "/api/auth/providers") return route.fulfill({ json: { google: { enabled: false } } });
    if (p === "/api/auth/recovery-options") return route.fulfill({ json: { emailDeliveryAvailable: false } });
    if (p === "/api/profile/skill-catalog") return route.fulfill({ json: { presets: [] } });
    if (p === "/api/academic-options") return route.fulfill({ json: { programs: [{ id: "program", label: "Synthetic Program", yearLevels: [{ id: "year", name: "1st Year" }] }], yearLevels: [{ id: "year", name: "1st Year" }] } });
    if (p === "/api/leaderboard") return route.fulfill({ json: { topMentors: [], viewer: { eligible: false } } });
    if (p === "/api/analytics/me") return route.fulfill({ json: { metrics: { completedSwaps: 0, averageRating: null }, skills: [], exchanges: [] } });
    if (p === "/api/admin/dashboard-data") return route.fulfill({ json: { recentUsers: [], stats: { totalUsers: 0, reportedIssues: 0 } } });
    if (p === "/api/admin/users") return route.fulfill({ json: { users: [], total: 0, page: 1, pageSize: 20 } });
    if (p === "/api/admin/peer-evaluations") return route.fulfill({ json: { reviews: [], total: 0, page: 1, pageSize: 20 } });
    if (p === "/api/admin/academic-programs") return route.fulfill({ json: { programs: [], departments: [], yearLevels: [] } });
    if (p === "/api/admin/integrity/signals") return route.fulfill({ json: { users: [], signals: [] } });
    if (p === "/api/auth/methods") return route.fulfill({ json: { hasPassword: true, googleEnabled: false, googleLinked: false } });
    if (p === "/api/forum/posts/fixture") return route.fulfill({ json: { id: "fixture", title: "Synthetic discussion", content: "Fixture body", category: "General", author: { id: "peer", name: "Synthetic peer" }, comments: [] } });
    if (p === "/api/users/fixture/profile") return route.fulfill({ json: { id: "fixture", name: "Synthetic peer", offeredSkills: [], wantedSkills: [], metrics: { averageRating: null, ratingCount: 0, completedSwaps: 0 } } });
    if (p === "/api/swaps/fixture" || p.startsWith("/api/assessments/")) return route.fulfill({ status: 404, json: { error: "Synthetic record unavailable" } });
    return route.fulfill({ json: [] });
  });
  function hold(path: string, after = 0) {
    let release!: () => void; const wait = new Promise<void>(resolve => { release = resolve; });
    holds.set(path, { after, wait, release }); return release;
  }
  return { state, counts, hold };
}

test("initial authentication uses anonymous placeholders and an expired session never reveals private UI", async ({ page }) => {
  const f = await fixture(page); const release = f.hold("/api/profile");
  await page.goto("/dashboard");
  const loading = page.getByRole("status", { name: "Checking your session...", exact: true });
  await expect(loading).toHaveAttribute("data-loading-layout", "dashboard");
  await expect(loading.locator('[data-slot="skeleton"]').first()).toBeVisible();
  await expect(page.getByTitle("Account Menu")).toHaveCount(0);
  await expect(page.getByText(/Private (Cached|Synthetic) Name/)).toHaveCount(0);
  f.state.expired = true; release();
  await expect(page).toHaveURL(/\/login$/); await expect(page.locator('[data-loading-layout]')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("knoxite_token"))).toBeNull();
});

for (const item of [
  { route: "/dashboard", path: "/api/swaps", after: 0, layout: "dashboard", label: "Loading dashboard..." },
  { route: "/knox-hub", path: "/api/matches/hub", after: 0, layout: "hub", label: "Loading matches..." },
  { route: "/my-skills", path: "/api/profile", after: 1, layout: "skills", label: "Loading your skills..." },
  { route: "/profile", path: "/api/profile", after: 1, layout: "profile", label: "Loading your profile..." },
  { route: "/chat", path: "/api/swaps", after: 0, layout: "messages", label: "Loading conversations..." },
]) test(`${item.route} retains its header with responsive reduced-motion placeholders until data arrives`, async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const f = await fixture(page); const release = f.hold(item.path, item.after);
  try {
    await page.goto(item.route); const loading = page.getByRole("status", { name: item.label, exact: true });
    await expect(loading).toHaveAttribute("data-loading-layout", item.layout);
    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("header button").first()).toBeVisible();
    for (const width of [320, 375, 390, 430, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      for (const dark of [false, true]) {
        await page.evaluate(dark => document.documentElement.classList.toggle("dark", dark), dark);
        const shape = loading.locator('[data-slot="skeleton"]').first(); await expect(shape).toBeVisible();
        expect(await shape.evaluate(el => getComputedStyle(el).animationName)).toBe("none");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        if (width === 390 || (item.route === "/my-skills" && width === 1280))
          await page.screenshot({ path: info.outputPath(`loading-${width === 1280 ? "desktop-" : ""}${dark ? "dark" : "light"}.png`), animations: "disabled" });
      }
    }
    release(); await expect(loading).toHaveCount(0);
    if (item.route === "/chat") await expect(page.getByRole("heading", { name: "No active conversations" })).toBeVisible();
    if (item.route === "/profile") await expect(page.getByLabel("Display Name", { exact: true })).toHaveValue("Private Synthetic Name");
    expect(f.counts.get("/api/auth/session-status")).toBe(1);
  } finally { release(); }
});

test("profile background refresh keeps the authorized form visible without a new skeleton", async ({ page }) => {
  const f = await fixture(page); await page.goto("/profile");
  await expect(page.getByLabel("Display Name", { exact: true })).toHaveValue("Private Synthetic Name");
  const release = f.hold("/api/profile", 2);
  try {
    await page.getByLabel("Display Name", { exact: true }).fill("Updated Synthetic Name");
    await page.getByRole("button", { name: "Save Profile Configuration", exact: true }).click();
    await expect(page.getByText("Profile updated.", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Display Name", { exact: true })).toHaveValue("Updated Synthetic Name");
    await expect(page.locator('[data-loading-layout]')).toHaveCount(0);
  } finally { release(); }
});

test("loading conversations resolves to an error and retry, rather than a false empty state", async ({ page }) => {
  const f = await fixture(page); const release = f.hold("/api/swaps");
  await page.goto("/chat"); await expect(page.getByRole("status", { name: "Loading conversations..." })).toBeVisible();
  f.state.failed = true; release();
  await expect(page.getByRole("heading", { name: "Unable to load conversations" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("Synthetic data unavailable");
  await expect(page.getByRole("heading", { name: "No active conversations" })).toHaveCount(0);
  await expect(page.locator('[data-loading-layout]')).toHaveCount(0);
  f.state.failed = false; await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No active conversations" })).toBeVisible();
});

test.describe("Android Chrome skeleton navigation", () => {
  test.use({ viewport: devices["Pixel 7"].viewport, userAgent: devices["Pixel 7"].userAgent, deviceScaleFactor: devices["Pixel 7"].deviceScaleFactor, isMobile: true, hasTouch: true });
  test("the real header remains usable while page data is pending", async ({ page }) => {
    const f = await fixture(page); const release = f.hold("/api/profile", 1);
    try {
      await page.goto("/my-skills"); await expect(page.getByRole("status", { name: "Loading your skills..." })).toBeVisible();
      await page.getByTitle("Back to Dashboard").tap(); await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByTitle("Account Menu")).toBeVisible(); expect(f.counts.get("/api/auth/session-status")).toBe(1);
    } finally { release(); }
  });
});


test("dashboard keeps its verified shell and separates failed data from empty results", async ({ page }) => {
  const f = await fixture(page);
  const release = f.hold("/api/swaps");
  try {
    await page.goto("/dashboard");
    await expect(page.getByRole("status", { name: "Loading dashboard..." })).toBeVisible();
    f.state.failed = true;
    release();
    await expect(page.getByTitle("Account Menu")).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "load active swaps" })).toBeVisible();
    await expect(page.getByText("No direct matches found right now")).toBeVisible();
    await expect(page.getByText("You don't have any active swaps yet")).toHaveCount(0);
    f.state.failed = false;
    await page.getByRole("button", { name: "Retry loading active swaps" }).click();
    await expect(page.getByText("You don't have any active swaps yet")).toBeVisible();
    await expect(page.locator("[data-loading-layout]")).toHaveCount(0);
  } finally { release(); }
});


test("a hung session check becomes retryable without revealing the protected dashboard", async ({ page }) => {
  await page.clock.install();
  const f = await fixture(page);
  const release = f.hold("/api/profile");
  try {
    await page.goto("/dashboard");
    await expect.poll(() => f.counts.get("/api/profile")).toBe(1);
    await expect(page.getByRole("status", { name: "Checking your session..." })).toBeVisible();
    await page.clock.fastForward(16000);
    await expect(page.getByRole("alert")).toHaveText("The session check timed out. Please retry.");
    await expect(page.getByTitle("Account Menu")).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("knoxite_token"))).toBe("synthetic-loader-session");
    release();
    await page.getByRole("button", { name: "Retry session check" }).click();
    await expect(page.getByTitle("Account Menu")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Active Swaps" })).toBeVisible();
  } finally { release(); }
});

type RouteCase = [path: string, shellLayout: string, dataPath?: string, label?: string, dataLayout?: string];
const studentRoutes: RouteCase[] = [
  ["/dashboard", "dashboard", "/api/swaps", "Loading dashboard..."],
  ["/knox-hub", "hub", "/api/matches/hub", "Loading matches..."],
  ["/my-skills", "skills", "/api/profile", "Loading your skills..."],
  ["/community-forum", "forum", "/api/forum/posts", "Loading discussions...", "list"],
  ["/community-forum/fixture", "thread", "/api/forum/posts/fixture", "Loading discussion..."],
  ["/leaderboard", "ranking", "/api/leaderboard", "Loading leaderboard..."],
  ["/chat", "messages", "/api/swaps", "Loading conversations..."],
  ["/chat?swapId=fixture&partnerId=peer", "conversation", "/api/swaps", "Loading conversations..."],
  ["/swap-details/fixture", "exchange", "/api/swaps/fixture", "Loading exchange..."],
  ["/swap-agreement/fixture", "agreement", "/api/swaps/fixture", "Loading swap agreement..."],
  ["/swap-agreement/fixture?view=saved", "saved-agreement", "/api/swaps/fixture", "Loading swap agreement..."],
  ["/students/fixture", "portfolio", "/api/users/fixture/profile", "Loading student portfolio..."],
  ["/profile", "profile", "/api/profile", "Loading your profile..."],
  ["/assessments/offerings/fixture#attempt-history", "assessment", "/api/assessments/offerings/fixture", "Loading assessment..."],
  ["/assessments/fixture", "questions", "/api/assessments/attempts/fixture", "Loading assessment..."],
  ["/calendar?swapId=fixture", "calendar", "/api/sessions", "Loading your calendar..."],
  ["/notification", "notifications", "/api/swap-requests", "Loading swap requests...", "list"],
  ["/achievements", "cards", "/api/analytics/me", "Loading progress..."],
  ["/activity-timeline", "list", "/api/analytics/me", "Loading activity..."],
  ["/report?userId=fixture", "form", "/api/users/fixture/profile", "Loading student profile…", "rows"],
  ["/security", "security", "/api/auth/methods", "Checking your sign-in methods…", "rows"],
  ["/reputation?swapId=fixture", "review", "/api/swaps/fixture", "Loading your review status..."],
];
const adminRoutes: RouteCase[] = [
  ["/admin-dashboard", "admin-overview", "/api/analytics", "Loading administrator data..."],
  ["/admin-dashboard?section=unknown", "admin-overview", "/api/analytics", "Loading administrator data..."],
  ["/admin-dashboard?section=analytics", "admin-analytics", "/api/analytics", "Loading administrator data..."],
  ["/analytics", "admin-analytics", "/api/analytics", "Loading administrator data..."],
  ["/admin-dashboard?section=students", "table", "/api/admin/users", "Loading accounts..."],
  ["/admin-dashboard?section=forum", "table", "/api/forum/posts", "Loading forum threads..."],
  ["/admin-dashboard?section=leaderboard", "table", "/api/leaderboard", "Loading rankings..."],
  ["/admin-dashboard?section=evaluations", "table", "/api/admin/peer-evaluations", "Loading student evaluations..."],
  ["/admin/assessments", "table", "/api/admin/assessments", "Loading administration records..."],
  ["/admin/assessments?section=academic", "table", "/api/admin/academic-programs", "Loading administration records..."],
  ["/admin/assessments?section=reports", "table", "/api/admin/reports", "Loading administration records..."],
  ["/admin/assessments?section=import", "form", "/api/admin/assessment-catalog", "Loading administration records..."],
  ["/admin/integrity", "table", "/api/admin/integrity/signals", "Loading integrity evidence..."],
  ["/security", "security", "/api/auth/methods", "Checking your sign-in methods…", "rows"],
];

for (const [role, routes] of [["USER", studentRoutes], ["ADMIN", adminRoutes]] as const) {
  for (const [path, shellLayout, dataPath, label, dataLayout] of routes) {
    test(`${role} ${path} uses anonymous route loading on direct access and reload`, async ({ page }, info) => {
      if (info.project.name === "mobile") await page.setViewportSize({ width: 320, height: 740 });
      const f = await fixture(page, role);
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      const session = page.getByRole("status", { name: "Checking your session...", exact: true });
      let previousDataRequests = 0;
      for (const reload of [false, true]) {
        const beforeVerification = f.counts.get("/api/profile") ?? 0;
        const verified = f.hold("/api/profile", beforeVerification);
        let data = dataPath && dataPath !== "/api/profile" ? f.hold(dataPath, f.counts.get(dataPath)) : undefined;
        try {
          if (reload) await page.reload({ waitUntil: "domcontentloaded" });
          else await page.goto(path, { waitUntil: "domcontentloaded" });
          await expect(session).toHaveAttribute("data-loading-layout", shellLayout);
          await expect(session).toHaveAttribute("data-loading-phase", "session");
          await expect(session.locator('[data-slot="skeleton"]').filter({ visible: true }).first()).toBeVisible();
          await expect(page.getByText(/Private (Cached|Synthetic) Name/)).toHaveCount(0);
          await expect(page.getByRole("button")).toHaveCount(0);
          await expect(page.getByRole("link")).toHaveCount(0);
          if (dataPath && dataPath !== "/api/profile") expect(f.counts.get(dataPath) ?? 0).toBe(reload ? previousDataRequests : 0);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          await expect.poll(() => f.counts.get("/api/profile")).toBe(beforeVerification + 1);
          if (dataPath === "/api/profile") data = f.hold(dataPath, beforeVerification + 1);
          verified();
          await expect(session).toHaveCount(0);
          if (label) {
            const loading = page.getByRole("status", { name: label, exact: true });
            await expect(loading).toHaveAttribute("data-loading-phase", "data");
            await expect(loading).toHaveAttribute("data-loading-layout", dataLayout ?? shellLayout);
            data?.();
            await expect(loading).toHaveCount(0);
          }
          await expect(page.getByRole("button").or(page.getByRole("link")).first()).toBeVisible();
          expect(errors).toEqual([]);
        } finally { verified(); data?.(); }
        previousDataRequests = dataPath ? (f.counts.get(dataPath) ?? 0) : 0;
      }
    });
  }
}

test("unverified and wrong-role users never see admin controls or request admin records", async ({ page }) => {
  const f = await fixture(page);
  const release = f.hold("/api/profile");
  try {
    await page.goto("/admin-dashboard?section=students");
    await expect(page.getByRole("status", { name: "Checking your session..." })).toHaveAttribute("data-loading-layout", "table");
    await expect(page.getByRole("button", { name: "Administrator navigation" })).toHaveCount(0);
    release();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTitle("Account Menu")).toBeVisible();
    expect(f.counts.get("/api/admin/users")).toBeUndefined();
  } finally { release(); }
});

test("changing accounts removes the old profile until the new session is verified", async ({ page }) => {
  const f = await fixture(page);
  await page.goto("/profile");
  await expect(page.getByLabel("Display Name", { exact: true })).toHaveValue("Private Synthetic Name");
  const release = f.hold("/api/profile", f.counts.get("/api/profile"));
  f.state.name = "Second Synthetic Account";
  try {
    await page.evaluate(() => {
      localStorage.setItem("knoxite_token", "second-fixture-session");
      window.dispatchEvent(new Event("knoxite-session-changed"));
    });
    await expect(page.getByRole("status", { name: "Checking your session..." })).toHaveAttribute("data-loading-layout", "profile");
    await expect(page.getByLabel("Display Name", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Private Synthetic Name", { exact: true })).toHaveCount(0);
    release();
    await expect(page.getByLabel("Display Name", { exact: true })).toHaveValue("Second Synthetic Account");
  } finally { release(); }
});


test("direct practice links keep the practice shape through reload before the expected redirect", async ({ page }) => {
  const f = await fixture(page);
  const release = f.hold("/api/profile");
  const loading = page.getByRole("status", { name: "Checking your session...", exact: true });
  try {
    await page.goto("/practice/skill-swap");
    await expect(loading).toHaveAttribute("data-loading-layout", "exchange");
    await expect.poll(() => f.counts.get("/api/profile")).toBe(1);
    await page.reload();
    await expect(loading).toHaveAttribute("data-loading-layout", "exchange");
    await expect(page.getByRole("button")).toHaveCount(0);
    release();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTitle("Account Menu")).toBeVisible();
  } finally { release(); }
});

test("a stalled page read offers a manual recovery without exposing details or restarting authentication", async ({ page }) => {
  await page.clock.install();
  const f = await fixture(page);
  const release = f.hold("/api/leaderboard");
  try {
    await page.goto("/leaderboard");
    await expect(page.getByRole("status", { name: "Loading leaderboard..." })).toHaveAttribute("data-loading-phase", "data");
    await expect(page.getByRole("button", { name: "Reload page" })).toHaveCount(0);
    await page.clock.fastForward(21_000);
    const retry = page.getByRole("button", { name: "Reload page" });
    await expect(retry).toBeVisible();
    expect(f.counts.get("/api/profile")).toBe(1);
    await Promise.all([
      page.waitForEvent("framenavigated", { predicate: frame => frame === page.mainFrame() }),
      retry.click(),
    ]);
    release();
    await expect(page.getByRole("heading", { name: "Top Mentors", exact: true })).toBeVisible();
  } finally { release(); }
});
