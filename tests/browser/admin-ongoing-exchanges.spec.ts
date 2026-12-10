import { expect, test, type Page } from "@playwright/test";

const path = "/admin-dashboard?section=ongoing";
const endpoint = "/api/admin/ongoing-exchanges";
const student = (name: string, skill: string) => ({ name, skill, avatarUrl: null });
const sample = {
  participants: [student("Mika Reyes", "Python Programming Fundamentals"), student("Andrei Santos", "Web Development")],
  status: "Ongoing",
  agreedAt: "2026-12-06T01:30:00.000Z",
  sessionCount: 3,
  confirmedSessions: 2,
  latestConfirmed: { number: 2, confirmedAt: "2026-12-08T02:30:00.000Z" },
  sessions: [
    { number: 1, requesterConfirmedAt: "2026-12-07T02:00:00.000Z", receiverConfirmedAt: "2026-12-07T02:30:00.000Z" },
    { number: 2, requesterConfirmedAt: "2026-12-08T02:00:00.000Z", receiverConfirmedAt: "2026-12-08T02:30:00.000Z" },
  ],
  upcoming: [{ number: 3, startsAt: "2026-12-18T01:00:00.000Z", endsAt: "2026-12-18T02:00:00.000Z" }],
};
const waiting = {
  ...sample,
  participants: [student("Lia Torres", "Ukulele Basics"), student("Sam Navarro", "Japanese Conversation")],
  agreedAt: null,
  sessionCount: 2,
  confirmedSessions: 0,
  latestConfirmed: null,
  sessions: [{ number: 1, requesterConfirmedAt: "2026-12-08T02:00:00.000Z", receiverConfirmedAt: null }],
  upcoming: [],
};
const exchanges = [sample, waiting, ...Array.from({ length: 10 }, (_, index) => ({
  ...waiting,
  ...(index === 0 ? { sessionCount: 2, confirmedSessions: 2, sessions: sample.sessions, latestConfirmed: sample.latestConfirmed } : {}),
  participants: [student(`Sample Student ${index + 3}`, "Business Writing"),
    student(`Sample Partner ${index + 3}`, "Spreadsheet Analysis for Enrollment and Scheduling")],
}))];

async function mockDirectory(page: Page, theme: string, role = "ADMIN") {
  const state = {
    rows: exchanges, profiles: 0, requests: [] as string[], mutations: [] as string[],
    unavailable: false, adminPending: undefined as Promise<void> | undefined, directoryPending: undefined as Promise<void> | undefined,
  };
  await page.addInitScript(theme => {
    localStorage.setItem("knoxite_token", "fixture-token");
    localStorage.setItem("knoxite_user", JSON.stringify({ id: "fixture", role: "ADMIN", name: "Cached private fixture" }));
    localStorage.setItem("theme_fixture", theme);
    localStorage.setItem("knoxite:onboarding:v1:fixture", "true");
  }, theme);
  await page.route("**/api/**", async route => {
    const u = new URL(route.request().url());
    if (route.request().method() !== "GET") {
      state.mutations.push(u.pathname);
      return route.fulfill({ status: 405 });
    }
    if (u.pathname === "/api/profile") {
      state.profiles++;
      await state.adminPending;
      return route.fulfill({ json: { id: "fixture", role, name: "Synthetic Administrator", avatarUrl: null } });
    }
    if (u.pathname === "/api/auth/session-status") return route.fulfill({ json: { enabled: false } });
    if (u.pathname === "/api/analytics") return route.fulfill({ json: {
      swapMetrics: { activeSwaps: state.rows.length, completedSwaps: 0, pendingSwaps: 0 },
      systemHealth: { totalUsers: 24, totalReviews: 0 },
    } });
    if (u.pathname === "/api/admin/dashboard-data") return route.fulfill({ json: {
      stats: { totalUsers: 25, reportedIssues: 0 }, recentUsers: [],
    } });
    if (u.pathname === endpoint) {
      state.requests.push(u.search);
      await state.directoryPending;
      if (state.unavailable) return route.fulfill({ status: 503, json: { error: "Fixture unavailable" } });
      const query = (u.searchParams.get("search") ?? "").toLowerCase();
      const rows = state.rows.filter(row => row.participants.some(person =>
        person.name.toLowerCase().includes(query) || person.skill.toLowerCase().includes(query)));
      const pageSize = 10;
      const page = Number(u.searchParams.get("page") || "1");
      return route.fulfill({ json: {
        ongoingTotal: state.rows.length, total: rows.length, pageSize, page,
        exchanges: rows.slice((page - 1) * pageSize, page * pageSize),
      } });
    }
    return route.fulfill({ json: [] });
  });
  return state;
}

for (const theme of ["light", "dark"]) {
  test(`ongoing exchanges support oversight without edits in ${theme} mode`, async ({ page }, info) => {
    const desktop = info.project.name === "desktop";
    const browserErrors: string[] = [];
    page.on("pageerror", error => browserErrors.push(error.message));
    page.on("console", message => { if (message.type() === "error") browserErrors.push(message.text()); });
    await page.setViewportSize(desktop ? { width: 1440, height: 960 } : { width: 390, height: 844 });
    const state = await mockDirectory(page, theme);
    const gate = Promise.withResolvers<void>();
    state.directoryPending = gate.promise;
    await page.goto("/admin-dashboard");
    const metric = page.locator(".admin-metric").filter({ has: page.getByRole("heading", { name: "Ongoing Swaps", exact: true }) });
    await expect(metric.getByText("12", { exact: true })).toBeVisible();
    await expect(metric.getByRole("link")).toHaveCount(0);
    await expect(metric.getByRole("button")).toHaveCount(0);
    const menu = page.getByRole("button", { name: "Administrator navigation", exact: true });
    if (await menu.isVisible()) await menu.click();
    await page.getByRole("navigation", { name: "Admin navigation" }).getByRole("link", { name: "Ongoing Exchanges", exact: true }).press("Enter");
    await expect(page).toHaveURL(/section=ongoing/);
    const loading = page.getByRole("status", { name: "Loading ongoing exchanges..." });
    try {
      await expect(loading).toHaveAttribute("data-loading-layout", "admin-exchanges");
      await expect(page.getByText("Mika Reyes & Andrei Santos")).toHaveCount(0);
    } finally { gate.resolve(); }
    await expect(loading).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Ongoing Exchanges", exact: true })).toBeVisible();
    await expect(page.getByRole("status").getByText("12 ongoing exchanges")).toBeVisible();
    await expect(page.locator("html")).toHaveClass(theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b).*$/);
    const list = page.getByRole("list", { name: "Confirmed ongoing exchanges" });
    const exchange = list.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Mika Reyes & Andrei Santos" }) });
    await expect(exchange.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "2 of 3 sessions");
    await expect(exchange).toContainText("Latest confirmed · Session 2");
    await expect(exchange).toContainText("Agreement confirmed");
    await expect(exchange.getByText("In Progress", { exact: true })).toBeVisible();
    await expect(list.getByText(/Next scheduled|Not scheduled/)).toHaveCount(0);
    await expect(list.getByRole("listitem").nth(1).getByText("In Progress", { exact: true })).toBeVisible();
    const awaitingReviews = list.getByRole("listitem").nth(2);
    await expect(awaitingReviews.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "2 of 2 sessions");
    await expect(awaitingReviews.getByText("Awaiting Reviews", { exact: true })).toBeVisible();
    await expect(list.getByText("Completed", { exact: true })).toHaveCount(0);
    await expect(list.getByRole("listitem").nth(1)).toContainText("0 of 2");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`directory-${theme}.png`), animations: "disabled" });

    const search = page.getByRole("searchbox", { name: "Participant or skill" });
    await search.fill("Mika");
    await search.press("Enter");
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await page.getByRole("button", { name: "Clear search" }).click();
    await search.fill("Spreadsheet");
    await search.press("Enter");
    await expect(page).toHaveURL(/q=Spreadsheet/);
    await expect(list.getByRole("listitem")).toHaveCount(10);
    await expect(list.getByRole("heading", { name: "Sample Student 3 & Sample Partner 3" })).toBeVisible();
    await expect(exchange).toHaveCount(0);
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(page).not.toHaveURL(/q=/);
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    await expect(exchange).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await expect(page).not.toHaveURL(/page=2/);

    await search.fill("Web Development");
    await search.press("Enter");
    await expect(list.getByRole("listitem")).toHaveCount(1);
    const details = exchange.getByRole("button", { name: "View details for Mika Reyes & Andrei Santos" });
    await details.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    await details.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Mika Reyes & Andrei Santos", exact: true });
    await expect(dialog.getByText("Both students confirmed")).toHaveCount(2);
    await expect(dialog.getByRole("heading", { name: "Upcoming schedule" })).toHaveCount(0);
    await expect(dialog.getByText("In Progress", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`details-${theme}.png`), animations: "disabled" });
    await dialog.getByRole("button", { name: "Close", exact: true }).press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(details).toBeFocused();
    await expect(search).toHaveValue("Web Development");
    await expect(page).toHaveURL(/q=Web\+Development/);
    expect(await page.evaluate(() => scrollY)).toBe(before);

    const count = state.requests.length;
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect.poll(() => state.requests.length).toBe(count + 1);
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await page.setViewportSize({ width: desktop ? 820 : 320, height: 780 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(state.mutations).toEqual([]);
    expect(state.profiles).toBe(1);
    expect(browserErrors).toEqual([]);
  });
}

test("direct loading, empty results and retry have distinct states", async ({ page }) => {
  const state = await mockDirectory(page, "light");
  const gate = Promise.withResolvers<void>();
  state.adminPending = gate.promise;
  state.unavailable = true;
  await page.goto(path);
  try {
    const session = page.getByRole("status", { name: "Checking your session..." });
    await expect(session).toHaveAttribute("data-loading-layout", "admin-exchanges");
    await expect(page.getByText("Cached private fixture")).toHaveCount(0);
    await expect(page.getByRole("button")).toHaveCount(0);
    expect(state.requests).toHaveLength(0);
  } finally { gate.resolve(); }
  await expect(page.getByRole("alert")).toContainText("Couldn’t load ongoing exchanges.");
  await expect(page.getByRole("heading", { name: "No ongoing exchanges" })).toHaveCount(0);
  state.unavailable = false;
  state.rows = [];
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No ongoing exchanges" })).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Participant or skill" });
  await search.fill("unmatched");
  await search.press("Enter");
  await expect(page.getByRole("heading", { name: "No matching exchanges" })).toBeVisible();
});

test("a verified student never requests admin exchange data", async ({ page }) => {
  const state = await mockDirectory(page, "dark", "USER");
  await page.goto(path);
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(state.requests).toHaveLength(0);
  await expect(page.getByRole("heading", { name: "Ongoing Exchanges", exact: true })).toHaveCount(0);
});
