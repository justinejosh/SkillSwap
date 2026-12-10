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

const longSkill = { ...python, name: "Advanced Spreadsheet Data Cleaning and Comparative Reporting" };
const scoreExamples = [
  { ...ranked, name: "Synthetic High", matchScore: 100, matchDetails: {
    ...ranked.matchDetails, averageRating: 5, ratingCount: 1, uniqueRatingPartners: 1, completionRate: 1,
    proximity: { value: 1, reason: "Same department and year level." },
    contributions: { rating: 50, completion: 30, proximity: 20 },
  } },
  { ...ranked, id: "moderate", name: "Synthetic Moderate", matchScore: 85, matchDetails: {
    ...ranked.matchDetails, averageRating: 4.5, completionRate: .8,
    contributions: { rating: 45, completion: 24, proximity: 16 },
  } },
  { ...ranked, id: "low", name: "Synthetic Student With A Long Name For Layout Testing", matchScore: 37,
    offeredSkills: [longSkill], matchingOfferedSkills: [longSkill], matchDetails: {
      ...ranked.matchDetails, averageRating: 2, completionRate: .3,
      proximity: { value: .4, reason: "Different department and year level." },
      contributions: { rating: 20, completion: 9, proximity: 8 },
    },
  },
  unranked,
];

async function mockDiscovery(page: Page, theme: string, listings: MockListing[] = [ranked, unranked, general], withTrends = true, beforeListings?: (request: number) => Promise<string | undefined>) {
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
      const error = await beforeListings?.(requests);
      if (error) return route.fulfill({ status: 503, json: { error } });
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
  test(`KnoxHub recommendation card disclosures in ${theme}`, async ({ page, browserName }, info) => {
    const noAcademicInfo = { ...unranked, id: "zero", name: "Synthetic Zero Completion", matchDetails: {
      ...ranked.matchDetails, averageRating: null, ratingCount: 0, uniqueRatingPartners: 0, completionRate: 0,
      proximity: { value: null, reason: "Incomplete academic information." },
      contributions: { rating: null, completion: 0, proximity: null },
    } };
    await mockDiscovery(page, theme, [...scoreExamples, noAcademicInfo], false);
    await page.goto("/knox-hub", { waitUntil: "domcontentloaded" });
    const cardFor = (name: string) => page.getByRole("article", { name: `${name} compatible match`, exact: true });
    await expect(cardFor("Synthetic Moderate").getByRole("button", { name: "Why this recommendation?" })).toHaveAttribute("aria-expanded", "false");
    for (const [peer, screenshot] of scoreExamples.map((peer, index) => [peer, ["high", "moderate", "low", "unranked"][index]] as const)) {
      const card = cardFor(peer.name);
      const expand = card.getByRole("button", { name: "Why this recommendation?", exact: true });
      const calculation = card.getByRole("region", { name: "Score calculation", exact: true });
      await expect(expand).toHaveAttribute("aria-expanded", "false");
      const learn = card.getByText(/^You learn:/);
      const color = await learn.evaluate(line => getComputedStyle(line).color);
      for (const segment of await learn.locator("span").all()) await expect(segment).toHaveCSS("color", color);
      const teach = card.getByText(/^You teach:/);
      const teachColor = await teach.evaluate(line => getComputedStyle(line).color);
      expect(teachColor).not.toBe(color);
      for (const segment of await teach.locator("span").all()) await expect(segment).toHaveCSS("color", teachColor);
      const request = (await card.getByRole("button", { name: "Request Swap" }).boundingBox())!;
      const why = (await expand.boundingBox())!;
      const innerWidth = await card.evaluate(element => parseFloat(getComputedStyle(element).width) - 34);
      if (innerWidth >= 448) expect(Math.abs(why.y - request.y)).toBeLessThanOrEqual(2);
      else expect(why.y).toBeGreaterThanOrEqual(request.y + request.height);
      const cardBounds = (await card.boundingBox())!;
      expect(cardBounds.x + cardBounds.width - why.x - why.width).toBeCloseTo(17, 0);
      await expect(calculation).toBeHidden();
      const width = (await card.boundingBox())!.width;
      if (browserName === "chromium") await card.screenshot({ path: info.outputPath(`${screenshot}-collapsed.png`), animations: "disabled" });
      await expand.press("Enter");
      await expect(card.getByRole("button", { name: "Hide recommendation details" })).toBeFocused();
      await expect(card.getByText("Recommendation factors", { exact: true })).toBeVisible();
      const toggle = card.getByRole("button", { name: "How is the score calculated?", exact: true });
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(calculation).toBeHidden();
      await expect(card.getByText(/\/\d+ pts$/).filter({ visible: true })).toHaveCount(0);
      if (browserName === "chromium") await card.screenshot({ path: info.outputPath(`${screenshot}-expanded.png`), animations: "disabled" });
      await toggle.focus();
      const before = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
      await page.keyboard.press("Space");
      await expect(card.getByRole("button", { name: "Hide score calculation", exact: true })).toBeFocused();
      await expect(calculation).toBeVisible();
      expect(await page.evaluate(() => ({ x: scrollX, y: scrollY }))).toEqual(before);
      expect((await card.boundingBox())!.width).toBeCloseTo(width, 0);
      expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      const bar = calculation.getByRole("img", { name: "Fixed factor weights: Peer ratings 50%, Exchange completion 30%, Academic similarity 20%" });
      await expect(bar.locator("span")).toHaveText(["50%", "30%", "20%"]);
      const distribution = await bar.evaluate(element => Array.from(element.children, segment => segment.getBoundingClientRect().width / element.clientWidth));
      distribution.forEach((portion, index) => expect(portion).toBeCloseTo([.5, .3, .2][index], 2));
      const contributions = peer.matchDetails?.contributions;
      for (const [points, weight] of [[contributions?.rating, 50], [contributions?.completion, 30], [contributions?.proximity, 20]]) {
        if (points != null) await expect(calculation.getByText(`${points}/${weight} pts`, { exact: true })).toBeVisible();
      }
      await expect(calculation).not.toContainText(/\d+\s*\+\s*\d+/);
      if (peer.matchScore === null) {
        await expect(calculation.getByText("Unavailable", { exact: true })).toHaveCount(2);
        await expect(calculation.getByText("Total recommendation score")).toHaveCount(0);
      } else {
        await expect(calculation.getByText(`${peer.matchScore}/100`, { exact: true })).toBeVisible();
      }
      await expect(card.getByRole("button", { name: "Request Swap", exact: true })).toBeEnabled();
      if (browserName === "chromium") await card.screenshot({ path: info.outputPath(`${screenshot}-calculation.png`), animations: "disabled" });
      await card.getByRole("button", { name: "Hide recommendation details" }).press("Enter");
      await expect(calculation).toBeHidden();
    }
    const high = cardFor("Synthetic High");
    await high.getByRole("button", { name: "Why this recommendation?" }).click();
    await expect(high.getByRole("region", { name: "Score calculation" })).toBeVisible();
    await high.getByRole("button", { name: "Hide score calculation" }).click();
    await expect(high.getByText("Rated 5 out of 5 by 1 exchange partner.")).toBeVisible();
    await expect(high.getByRole("region", { name: "Score calculation" })).toBeHidden();
    await expect(cardFor("Synthetic Moderate").getByRole("button", { name: "Why this recommendation?" })).toHaveAttribute("aria-expanded", "false");
    const zero = cardFor("Synthetic Zero Completion");
    await zero.getByRole("button", { name: "Why this recommendation?" }).click();
    await expect(zero.getByText("0% completion rate across eligible exchanges.")).toBeVisible();
    await expect(zero.getByText("Incomplete academic information.", { exact: true })).toBeVisible();
    await zero.getByRole("button", { name: "How is the score calculated?" }).click();
    await expect(zero.getByText("0/30 pts", { exact: true })).toBeVisible();
    await expect(zero.getByText("Unavailable", { exact: true })).toHaveCount(2);
    if (info.project.name === "desktop") {
      await page.setViewportSize({ width: 768, height: 900 });
      expect(await zero.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  });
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
    await expect(supply.getByRole("button", { pressed: false, name: /mentors?\b/i })).toHaveCount(6);
    await expect(skill).toContainText("2 mentors");
    await expect(skill).toContainText("0 learners");
    await expect(englishSkill).toContainText("1 mentor");
    await expect(supply.getByRole("status")).toHaveText("Showing 1–6 of 19 active skills");
    await skill.focus();
    const scrollBefore = await page.evaluate(() => scrollY);
    await page.keyboard.press("Enter");
    const resultsHeading = directory.getByRole("heading", { name: "Active student profiles" });
    await expect(resultsHeading).toBeFocused();
    await expect(skill).toHaveAttribute("aria-pressed", "true");
    await expect(directory.getByRole("status")).toHaveText("2 students found");
    await expect(resultsHeading).toBeInViewport();
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scrollBefore);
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
    const scored = matches.getByRole("article", { name: "Synthetic Ranked compatible match" });
    await scored.getByRole("button", { name: "Why this recommendation?" }).click();
    await scored.getByRole("button", { name: "How is the score calculated?" }).click();
    await expect(matches.getByText("25.7/30 pts", { exact: true })).toBeVisible();
    await page.screenshot({ fullPage: true, path: info.outputPath("compatible.png") });
    const missing = matches.getByRole("article", { name: "Synthetic Unranked compatible match" });
    await missing.getByRole("button", { name: "Why this recommendation?" }).click();
    await expect(missing.getByText("No validated ratings yet.")).toBeVisible();
    await expect(missing.getByText("Not enough completion evidence.")).toBeVisible();
    await missing.getByRole("button", { name: "How is the score calculated?" }).click();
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

test("KnoxHub restores filters and directory scroll after opening a student profile", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockDiscovery(page, "light");
  await page.route("**/api/users/ranked/profile", route => route.fulfill({
    json: { ...ranked, metrics: { averageRating: 4.7, ratingCount: 3, completedSwaps: 5 } },
  }));
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto("/knox-hub");
  const supply = page.getByRole("region", { name: "Skill Supply and Demand" });
  await supply.getByLabel("Category").selectOption("technology");
  await supply.getByRole("searchbox", { name: "Search skills" }).fill("Python");
  await supply.getByRole("button", { name: "Compatible Matches", exact: true }).click();
  await supply.getByRole("button", { name: /Python Foundations/ }).click();
  const profiles = page.getByRole("region", { name: "Recommended Skill Partners" });
  const card = profiles.getByRole("article", { name: "Synthetic Ranked compatible match" });
  await card.getByRole("button", { name: "Why this recommendation?" }).click();
  await card.getByRole("button", { name: "How is the score calculated?" }).click();
  const profile = card.getByRole("link", { name: "View Profile" });
  // Center the action below the sticky header before measuring the departure position.
  await profile.evaluate(link => link.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect.poll(() => profile.evaluate(link =>
    link.getBoundingClientRect().top > document.querySelector("header")!.getBoundingClientRect().bottom,
  )).toBe(true);
  const top = await page.evaluate(() => scrollY);
  expect(top).toBeGreaterThan(0);
  await profile.click();
  await expect(page).toHaveURL(/\/students\//);
  await expect(page.getByRole("heading", { name: ranked.name, exact: true })).toBeVisible();
  await page.goBack();
  await expect(supply.getByLabel("Category")).toHaveValue("technology");
  await expect(supply.getByRole("searchbox", { name: "Search skills" })).toHaveValue("Python");
  await expect(supply.getByRole("button", { name: /Python Foundations/ })).toHaveAttribute("aria-pressed", "true");
  await expect(profiles.getByRole("status")).toHaveText("2 matches found");
  await expect(card.getByRole("button", { name: "Hide score calculation" })).toHaveAttribute("aria-expanded", "true");
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(top);
});

for (const theme of ["light", "dark"]) {
  test(`KnoxHub skill cards wrap long titles and distinguish unavailable counts from zero in ${theme}`, async ({ page }, info) => {
    await mockDiscovery(page, theme, [], false);
    const skills = [
      { ...longSkill, id: "long", offered: null, wanted: 1 },
      { ...sql, offered: 0, wanted: 1 },
      { ...sql, id: "surplus", name: "Drawing", category: "arts", offered: 2, wanted: 1 },
      { ...sql, id: "demand", name: "Web Design", offered: 1, wanted: 2 },
      { ...sql, id: "balanced", name: "Music Theory", category: "arts", offered: 1, wanted: 1 },
      { ...english, id: "unknown-demand", name: "Creative Writing", offered: 0, wanted: null },
    ];
    const listings = skills.flatMap(({ offered, wanted, ...skill }) => [
      ...Array.from({ length: offered ?? 0 }, (_, index) => ({
        ...general, id: `${skill.id}-mentor-${index}`, offeredSkills: [skill], wantedSkills: [],
      })),
      ...Array.from({ length: wanted ?? 0 }, (_, index) => ({
        ...general, id: `${skill.id}-learner-${index}`, offeredSkills: [], wantedSkills: [skill],
      })),
    ]);
    await page.route("**/api/matches/hub?**", route => route.fulfill({ json: {
      listings,
      skillTrends: skills.map(({ id, name, category, offered, wanted }) => ({
        key: id, name, category, offered, wanted, total: (offered ?? 0) + (wanted ?? 0),
      })),
    } }));
    await page.goto("/knox-hub");
    const unknown = page.getByRole("button", { name: new RegExp(longSkill.name) });
    const sqlCard = page.getByRole("button", { name: /SQL Fundamentals/ });
    const balanced = page.getByRole("button", { name: /Music Theory/ });
    const unknownDemand = page.getByRole("button", { name: /Creative Writing/ });
    await expect(unknown).toContainText("Mentor count unavailable");
    await expect(unknown).toContainText("Demand unavailable");
    await expect(sqlCard).toContainText("0 mentors");
    await expect(sqlCard).toContainText("Mentors needed");
    await expect(balanced).not.toContainText("Balanced");
    await expect(balanced).toContainText("1 learner");
    await expect(balanced).toContainText("1 mentor");
    await expect(unknownDemand).toContainText("Learner count unavailable");
    await expect(unknownDemand).toContainText("0 mentors");
    const drawing = page.getByRole("button", { name: /Drawing/ });
    await expect(drawing).not.toContainText("Mentors available");
    await expect(drawing).toContainText("2 mentors");
    await expect(page.getByRole("button", { name: /Web Design/ })).not.toContainText("High Demand");
    for (const width of [320, 430, 820, 1440]) {
      await page.setViewportSize({ width, height: 740 });
      await expect(unknown).toBeVisible();
      expect(await unknown.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (width === 320 || width === 1440) {
        await page.screenshot({ fullPage: true, path: info.outputPath(`skill-cards-${theme}-${width}.png`) });
      }
    }
    const statusFilter = page.getByLabel("Supply status");
    for (const [status, skill] of [["high_demand", "Web Design"], ["mentors_available", "Drawing"], ["balanced", "Music Theory"]]) {
      await statusFilter.selectOption(status);
      await expect(page.getByRole("button", { name: new RegExp(skill) })).toBeVisible();
      await expect(unknown).toHaveCount(0);
    }
    await statusFilter.selectOption("");
    await unknown.focus();
    await expect(unknown).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(unknown).toHaveAttribute("aria-pressed", "true");
  });
}

test("KnoxHub keeps viewport alignment as a recommendation adds a vertical scrollbar", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Classic scrollbar measurement requires a desktop viewport");
  await mockDiscovery(page, "light", [ranked], false);
  await page.goto("/knox-hub");
  await page.getByRole("button", { name: "Compatible Matches", exact: true }).click();
  const card = page.getByRole("article", { name: "Synthetic Ranked compatible match" });
  const toggle = card.getByRole("button", { name: /^(Why this recommendation\?|Hide recommendation details)$/ });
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
    await card.getByRole("button", { name: "How is the score calculated?" }).click();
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

async function observeHubScrolling(page: Page) {
  await page.addInitScript(() => {
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (options) {
      if (this.classList.contains("knoxhub-scroll-target")) {
        document.body.dataset.skillScroll = String(Number(document.body.dataset.skillScroll || 0) + 1);
        document.body.dataset.skillScrollMode = typeof options === "object" ? options.behavior : "";
      }
      original.call(this, options);
    };
  });
  return () => page.locator("body").evaluate(body => Number(body.dataset.skillScroll || 0));
}

for (const theme of ["light", "dark"]) {
  test(`intentional skill selection scrolls once and preserves history in ${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: theme === "dark" ? "reduce" : "no-preference" });
    const countScrolls = await observeHubScrolling(page);
    const requests = await mockDiscovery(page, theme);
    await page.goto("/knox-hub?category=technology");
    const supply = page.getByRole("region", { name: "Skill Supply and Demand" });
    const supplyHeading = supply.getByRole("heading", { name: "Skill Supply & Demand" });
    const results = page.getByRole("region", { name: "Active student profiles" });
    const heading = results.getByRole("heading", { name: "Active student profiles" });
    const filter = results.getByRole("button", { name: "Clear student skill filter" });
    await supply.getByRole("button", { name: /Python Foundations/ }).click();
    await expect(heading).toBeFocused();
    await expect(filter).toContainText(python.name);
    await expect(filter).toBeInViewport();
    await expect(page.locator("body")).toHaveAttribute("data-skill-scroll-mode", theme === "dark" ? "instant" : "smooth");
    expect(await countScrolls()).toBe(1);
    await expect.poll(() => heading.evaluate(element => {
      const header = document.querySelector("header")!.getBoundingClientRect();
      return element.getBoundingClientRect().top >= header.bottom;
    })).toBe(true);
    await results.getByRole("button", { name: "Change skill" }).click();
    await expect(supplyHeading).toBeFocused();
    await expect(supplyHeading).toBeInViewport();
    await expect(filter).toContainText(python.name);
    const next = supply.getByRole("button", { name: "Next page" });
    await next.click();
    expect(await countScrolls()).toBe(2);
    await supply.getByRole("button", { name: /Synthetic topic/ }).first().click();
    await expect(heading).toBeFocused();
    await expect(results.getByRole("heading", { name: "No hub listings match your filter" })).toBeInViewport();
    await expect(page).toHaveURL(/[?&]category=technology/);
    await expect(page).toHaveURL(/[?&]page=2/);
    expect(await countScrolls()).toBe(3);
    await page.goBack();
    await expect(filter).toContainText(python.name);
    await page.goForward();
    await expect(filter).toContainText("Synthetic topic");
    expect(await countScrolls()).toBe(3);
    expect(requests()).toBe(1);
    await page.reload();
    await expect(filter).toContainText("Synthetic topic");
    expect(await countScrolls()).toBe(0);
    await filter.click();
    await expect(filter).toHaveCount(0);
    expect(await countScrolls()).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (info.project.name === "desktop") {
      await page.setViewportSize({ width: 820, height: 880 });
      await next.click();
      await supply.getByRole("button", { name: /Synthetic topic/ }).first().click();
      await expect(heading).toBeFocused();
      await expect(filter).toBeInViewport();
      expect(await countScrolls()).toBe(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  });
}

test("skill selection during a listings refresh waits and reaches the error state", async ({ page }) => {
  const countScrolls = await observeHubScrolling(page);
  const hold = Promise.withResolvers<string>();
  const longName = "Synthetic Student With A Long Display Name For A Narrow Header";
  const requests = await mockDiscovery(page, "light", [{ ...ranked, name: longName }], true,
    count => count === 2 ? hold.promise : Promise.resolve(undefined));
  await page.goto("/knox-hub");
  const directory = page.getByRole("region", { name: "Active student profiles" });
  const skill = page.getByRole("button", { name: /Python Foundations/ });
  try {
    await directory.getByRole("button", { name: "Request Swap" }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Send Swap Request", exact: true }).click();
    await expect.poll(requests).toBe(2);
    await expect(page.locator("header").getByRole("status")).toHaveText(`Swap request sent to ${longName}!`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await skill.click();
    await expect(directory.getByRole("button", { name: "Clear student skill filter" })).toContainText(python.name);
    expect(await countScrolls()).toBe(0);
    hold.resolve("Synthetic listings unavailable");
    const error = page.getByRole("heading", { name: "Unable to load KnoxHub" });
    await expect(error).toBeFocused();
    await expect(error).toBeInViewport();
    expect(await countScrolls()).toBe(1);
    await page.getByRole("button", { name: "Retry listings" }).click();
    await expect(directory.getByRole("button", { name: "Clear student skill filter" })).toBeVisible();
    expect(await countScrolls()).toBe(1);
  } finally { hold.resolve("Synthetic listings unavailable"); }
});

for (const theme of ["light", "dark"]) test(`recommendation pairs align long and short records in ${theme}`, async ({ page }, info) => {
  const long = {
    ...ranked, id: "long-ranked",
    name: "Synthetic Student With A Long Name That Wraps Across Several Words In The Recommendation Directory",
    matchingOfferedSkills: [{ ...python, name: "Advanced Spreadsheet Cleaning, Comparative Reporting, Data Visualization, and Document Formatting" }],
  };
  const longUnranked = { ...unranked, id: "long-unranked", name: long.name + " Without Rating", matchingOfferedSkills: long.matchingOfferedSkills };
  await mockDiscovery(page, theme, [ranked, long, unranked, longUnranked], false);
  await page.goto("/knox-hub");
  const card = (name: string) => page.getByRole("article", { name: `${name} compatible match`, exact: true });
  for (const width of [1440, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const peers of [[ranked, long], [unranked, longUnranked]]) {
      const first = card(peers[0].name), second = card(peers[1].name);
      await expect(first.getByRole("link", { name: "View Profile" })).toBeVisible();
      await expect(second.getByRole("button", { name: "Request Swap" })).toBeVisible();
      if (width >= 820) {
        const verticalOffset = async (target: typeof first, button = true) => {
          const anchor = button ? target.getByRole("button", { name: "Request Swap" }) : target.getByText(/^(Recommendation Score:|Not yet ranked)/);
          return (await anchor.boundingBox())!.y - (await target.boundingBox())!.y;
        };
        await expect.poll(async () => Math.abs(await verticalOffset(first) - await verticalOffset(second))).toBeLessThan(1);
        await expect.poll(async () => Math.abs(await verticalOffset(first, false) - await verticalOffset(second, false))).toBeLessThan(1);
        expect(Math.abs((await first.boundingBox())!.height - (await second.boundingBox())!.height)).toBeLessThan(1);
      }
      expect(await second.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    }
    if (width === 1440 || width === 390) await page.screenshot({ fullPage: true, path: info.outputPath(`recommendation-pairs-${theme}-${width}.png`) });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  const partner = card(long.name);
  const collapsedHeight = (await partner.boundingBox())!.height;
  await card(ranked.name).getByRole("button", { name: "Why this recommendation?" }).click();
  await expect(card(ranked.name).getByRole("button", { name: "Hide recommendation details" })).toHaveAttribute("aria-expanded", "true");
  expect((await partner.boundingBox())!.height).toBeCloseTo(collapsedHeight, 0);
});
for (const theme of ["light", "dark"]) test("KnoxHub sticky header shields the top gap in " + theme, async ({ page }, info) => {
  const discoveries = await mockDiscovery(page, theme);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/knox-hub");
  const header = page.locator(".knoxite-student-header");
  await expect(header).toBeVisible();
  const widths = info.project.name === "mobile" ? [320, 360, 390, 430, 768] : [768, 1024, 1280, 1440, 1920];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 620 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "110%";
      window.scrollTo(0, 240);
    });
    const layout = await header.evaluate(node => {
      const shell = node.parentElement!;
      return {
        width: document.documentElement.scrollWidth,
        top: node.getBoundingClientRect().top,
        gap: parseFloat(getComputedStyle(shell, "::before").height),
        blur: getComputedStyle(shell, "::before").backdropFilter,
      };
    });
    expect(layout.width).toBeLessThanOrEqual(width);
    expect(layout.top).toBeGreaterThanOrEqual(0);
    expect(layout.gap).toBeGreaterThanOrEqual(layout.top - 1);
    expect(layout.blur).toMatch(/blur\(/);
  }
  await page.screenshot({ path: info.outputPath("knoxhub-sticky-" + theme + ".png"), animations: "disabled" });
  await page.setViewportSize({ width: 667, height: 375 });
  expect(await header.evaluate(node => getComputedStyle(node.parentElement!).position)).toBe("relative");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(667);
  expect(discoveries()).toBe(1);
  expect(errors).toEqual([]);
});
