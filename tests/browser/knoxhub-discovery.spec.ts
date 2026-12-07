import { test, expect, type Page } from "@playwright/test";

test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

const python = { id: "python", name: "Python Foundations", category: "technology", tier: "NOT_ASSESSED" };
const sql = { id: "sql", name: "SQL Fundamentals", category: "technology", tier: "NOT_ASSESSED" };
const english = { id: "english", name: "Academic English", category: "language", tier: "NOT_ASSESSED" };
const ranked = {
  id: "ranked", name: "Synthetic Ranked", isReciprocal: true, avatarUrl: null,
  offeredSkills: [python], wantedSkills: [sql], matchingOfferedSkills: [python], matchingWantedSkills: [sql],
  matchScore: 88.65, matchDetails: { averageRating: 4.7, ratingCount: 3, uniqueRatingPartners: 2,
    completionRate: 0.855, proximity: { value: 0.8, reason: "Same department, different year level." },
    contributions: { rating: 47, completion: 25.65, proximity: 16 }, missing: [] },
};
type MockListing = Omit<typeof ranked, "matchScore" | "matchDetails"> & { matchScore: number | null; matchDetails: null | {
  averageRating: number | null; ratingCount: number; uniqueRatingPartners: number; completionRate: number | null;
  proximity: { value: number | null; reason: string }; contributions: { rating: number | null; completion: number | null; proximity: number | null }; missing: string[];
} };
const unranked: MockListing = { ...ranked, id: "unranked", name: "Synthetic Unranked", matchScore: null,
  matchDetails: { ...ranked.matchDetails, averageRating: null, ratingCount: 0, uniqueRatingPartners: 0,
    completionRate: null, contributions: { rating: null, completion: null, proximity: 16 } } };
const general = { ...ranked, id: "listing", name: "Synthetic Marketplace", isReciprocal: false,
  offeredSkills: [english], wantedSkills: [], matchingOfferedSkills: [], matchingWantedSkills: [], matchScore: null, matchDetails: null };

async function mockDiscovery(page: Page, theme: string, listings: MockListing[] = [ranked, unranked, general], withTrends = true) {
  await page.addInitScript((theme) => {
    localStorage.setItem("knoxite_token", "synthetic-directory-session");
    localStorage.setItem("knoxite_user", JSON.stringify({ id: "viewer", role: "USER" }));
    localStorage.setItem("theme_viewer", theme);
  }, theme);
  let requests = 0;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/profile") return route.fulfill({ json: { id: "viewer", role: "USER", offeredSkills: [sql], wantedSkills: [python] } });
    if (path === "/api/auth/session-status") return route.fulfill({ json: { enabled: false } });
    if (path === "/api/matches/hub") {
      requests++;
      const skillTrends = withTrends ? [
        { key: python.id, name: python.name, category: python.category, offered: 9, wanted: 3, total: 12 },
        { key: sql.id, name: sql.name, category: sql.category, offered: 4, wanted: 6, total: 10 },
        { key: english.id, name: english.name, category: english.category, offered: 0, wanted: 4, total: 4 },
        ...Array.from({ length: 16 }, (_, i) => ({ key: `skill-${i}`, name: `Synthetic topic ${i + 1}`, category: "technology", offered: 1, wanted: 1, total: 2 })),
      ] : [];
      return route.fulfill({ json: { listings, skillTrends } });
    }
    return route.fulfill({ json: [] });
  });
  return () => requests;
}

for (const theme of ["light", "dark"]) {
  test(`KnoxHub opens the directory and filters locally in ${theme}`, async ({ page }, info) => {
    const requests = await mockDiscovery(page, theme);
    await page.goto("/knox-hub");
    const supply = page.getByRole("region", { name: "Skill Supply and Demand" });
    await expect(supply).toBeVisible();
    await expect(page.locator("html")).toHaveClass(theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b).*$/);
    await page.screenshot({ fullPage: true, path: info.outputPath("initial.png") });

    const all = supply.getByRole("button", { name: "All Active Skills", exact: true });
    const compatible = supply.getByRole("button", { name: "Compatible Matches", exact: true });
    const skill = supply.getByRole("button", { name: /Python Foundations/ });
    const englishSkill = supply.getByRole("button", { name: /Academic English/ });
    const directory = page.getByRole("region", { name: "Active student profiles" });
    await expect(all).toHaveAttribute("aria-pressed", "true");
    await expect(directory.getByRole("article")).toHaveCount(3);
    await expect(directory.getByRole("status")).toHaveText("3 students found");
    await expect(supply.getByRole("button", { pressed: false, name: /teaching listings?/i })).toHaveCount(6);
    await expect(skill).toContainText("9 teaching listings");
    await expect(skill).toContainText("3 learners");
    await expect(supply.getByRole("status")).toHaveText("Showing 1–6 of 19 active skills");
    await skill.focus();
    const scrollBefore = await page.evaluate(() => scrollY);
    await page.keyboard.press("Enter");
    await expect(skill).toBeFocused();
    await expect(skill).toHaveAttribute("aria-pressed", "true");
    await expect(directory.getByRole("status")).toHaveText("2 students found");
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
    await page.screenshot({ fullPage: true, path: info.outputPath("selected.png") });
    await skill.press("Enter");
    await expect(directory.getByRole("article")).toHaveCount(3);

    await englishSkill.click();
    await expect(directory.getByRole("status")).toHaveText("1 student found");
    await compatible.click();
    const matches = page.getByRole("region", { name: "Recommended Skill Partners" });
    await expect(compatible).toHaveAttribute("aria-pressed", "true");
    await expect(matches.getByRole("status")).toHaveText("0 matches found");
    await expect(matches.getByRole("heading", { name: "No hub listings match your filter" })).toBeVisible();
    await matches.getByRole("button", { name: "Clear student skill filter" }).click();
    await expect(compatible).toHaveAttribute("aria-pressed", "true");
    await expect(matches.getByRole("article")).toHaveCount(2);
    await matches.getByRole("article", { name: "Synthetic Ranked compatible match" }).getByRole("button", { name: "Why this recommendation?" }).click();
    await expect(matches.getByText("25.7/30 pts", { exact: true })).toBeVisible();
    await page.screenshot({ fullPage: true, path: info.outputPath("compatible.png") });
    const missing = matches.getByRole("article", { name: "Synthetic Unranked compatible match" });
    await missing.getByRole("button", { name: "Why this recommendation?" }).click();
    await expect(missing.getByText("No validated ratings yet.")).toBeVisible();
    await expect(missing.getByText("Not enough completion evidence.")).toBeVisible();
    await expect(missing.getByText("16/20 pts", { exact: true })).toBeVisible();
    await expect(missing.getByText(/\/50 pts|\/30 pts|Total recommendation score/)).toHaveCount(0);

    await skill.click();
    const pages = supply.getByRole("navigation", { name: "Skill pages" });
    await pages.getByRole("button", { name: "4", exact: true }).click();
    await expect(supply.getByRole("status")).toHaveText("Showing 19–19 of 19 active skills");
    await expect(pages.getByRole("button", { name: "Next page" })).toBeDisabled();
    await expect(matches.getByRole("button", { name: "Clear student skill filter" })).toBeVisible();
    await pages.getByRole("button", { name: "Previous page" }).click();
    await expect(supply.getByRole("status")).toHaveText("Showing 13–18 of 19 active skills");
    await supply.getByLabel("Category").selectOption("language");
    await expect(supply.getByRole("status")).toHaveText("Showing 1–1 of 1 active skills");
    await supply.getByLabel("Supply status").selectOption("balanced");
    await expect(supply.getByText("No active skills match these filters.")).toBeVisible();
    await supply.getByRole("button", { name: "Clear filters", exact: true }).click();
    await supply.getByRole("searchbox", { name: "Search skills" }).fill("SQL");
    await expect(supply.getByRole("status")).toHaveText("Showing 1–1 of 1 active skills");
    await expect(matches.getByRole("article")).toHaveCount(2);
    expect(requests()).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await supply.getByRole("button", { name: "Clear filters", exact: true }).click();
    await page.setViewportSize({ width: 768, height: 900 });
    expect(await skill.evaluate(card => getComputedStyle(card.parentElement!).gridTemplateColumns.split(" ").length)).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("KnoxHub keeps viewport alignment as a recommendation adds a vertical scrollbar", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Classic scrollbar measurement requires a desktop viewport");
  await mockDiscovery(page, "light", [ranked], false);
  await page.goto("/knox-hub");
  await page.getByRole("button", { name: "Compatible Matches", exact: true }).click();
  const card = page.getByRole("article", { name: "Synthetic Ranked compatible match" });
  const toggle = card.locator("button[aria-expanded]");
  await expect(toggle).toBeVisible();
  const pageHeight = await page.evaluate(() => {
    const main = document.querySelector("main")!;
    return Math.ceil(main.getBoundingClientRect().bottom + scrollY) + 16;
  });
  await page.setViewportSize({ width: 1440, height: pageHeight });
  const bounds = () => page.evaluate(() => ({
    header: document.querySelector("header")!.getBoundingClientRect().left,
    main: document.querySelector("main")!.getBoundingClientRect().left,
    card: document.querySelector("article")!.getBoundingClientRect().left,
    scrollbarSpace: innerWidth - document.documentElement.clientWidth,
    overflow: document.documentElement.scrollHeight > innerHeight,
    y: scrollY,
  }));
  await expect.poll(async () => (await bounds()).overflow).toBe(false);
  await toggle.focus();
  const before = await bounds();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect.poll(async () => (await bounds()).overflow).toBe(true);
  const expanded = await bounds();
  console.log("KnoxHub scrollbar measurements", JSON.stringify({ before, expanded }));
  await expect(toggle).toBeFocused();
  for (const element of ["header", "main", "card", "y"] as const) {
    expect(Math.abs(expanded[element] - before[element]), element).toBeLessThan(1);
  }
  await page.keyboard.press("Space");
  await expect.poll(async () => (await bounds()).overflow).toBe(false);
  expect(await bounds()).toEqual(before);
});

test("KnoxHub renders the four supplied academic similarity contributions and removes profiles on session loss", async ({ page }) => {
  const values = [
    [20, 1, "Same department and year level."],
    [16, 0.8, "Same department, different year level."],
    [12, 0.6, "Different department, same year level."],
    [8, 0.4, "Different department and year level."],
  ] as const;
  const peers = values.map(([points, value, reason]) => ({ ...ranked, id: `peer-${points}`, name: `Synthetic peer ${points}`, matchScore: 70 + points,
    matchDetails: { ...ranked.matchDetails, proximity: { value, reason }, contributions: { ...ranked.matchDetails.contributions, proximity: points } } }));
  await mockDiscovery(page, "light", peers, false);
  await page.goto("/knox-hub");
  for (const [points, , reason] of values) {
    const card = page.getByRole("article", { name: `Synthetic peer ${points} compatible match` });
    await card.getByRole("button", { name: "Why this recommendation?" }).click();
    await expect(card.getByText(`${points}/20 pts`, { exact: true })).toBeVisible();
    await expect(card.getByText(reason, { exact: true })).toBeVisible();
  }
  await page.evaluate(() => {
    localStorage.removeItem("knoxite_token");
    window.dispatchEvent(new Event("knoxite-session-ended"));
  });
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("article")).toHaveCount(0);
});
