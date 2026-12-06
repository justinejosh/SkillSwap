import { expect, test, type Page } from "@playwright/test";

async function studentFixture(page: Page, theme: "light" | "dark") {
  const requests: string[] = [];
  await page.addInitScript(theme => {
    localStorage.setItem("knoxite_token", "synthetic-faq-session");
    localStorage.setItem("knoxite:onboarding:v1:faq-student", "true");
    localStorage.setItem("theme_faq-student", theme);
  }, theme);
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:5174") return route.continue();
    if (url.origin !== "http://127.0.0.1:5009") return route.abort();
    requests.push(route.request().method() + " " + url.pathname);
    if (url.pathname === "/api/profile") return route.fulfill({ json: {
      id: "faq-student", name: "Synthetic Student", role: "USER", department: "BSCS", yearLevel: 2,
      offeredSkills: [{ id: "python", name: "Python Programming Fundamentals", tier: "NOT_ASSESSED" }],
      wantedSkills: [{ id: "javascript", name: "JavaScript Fundamentals" }], metrics: { completedSwaps: 0 },
    } });
    if (url.pathname === "/api/auth/session-status") return route.fulfill({ json: { enabled: false } });
    if (url.pathname === "/api/auth/methods") return route.fulfill({ json: { hasPassword: true, googleLinked: false } });
    if (url.pathname === "/api/profile/skill-catalog") return route.fulfill({ json: { presets: [] } });
    if (url.pathname === "/api/account/deletion") return route.fulfill({ json: { enabled: false } });
    return route.fulfill({ json: [] });
  });
  return requests;
}

const helpTrigger = (page: Page) => page.getByRole("button", { name: "How Knoxite Works" });

for (const theme of ["light", "dark"] as const) {
  test(`assistant answers questions locally in ${theme}`, async ({ page }, info) => {
    const requests = await studentFixture(page, theme);
    await page.goto("/dashboard");
    await helpTrigger(page).click();
    const entry = page.getByRole("button", { name: "Knoxite Assistant" });
    await entry.focus();
    await page.keyboard.press("Enter");
    const assistant = page.getByRole("dialog", { name: "Knoxite Assistant" });
    const search = assistant.getByRole("searchbox");
    await expect(search).toBeFocused();
    await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*\bdark\b).*$/);
    await expect(assistant.getByRole("heading", { name: "Suggested questions" })).toBeVisible();
    await assistant.screenshot({ path: info.outputPath("suggested.png"), animations: "disabled" });

    await search.fill("  PaAnO MaG i-CONFIRM? ");
    const confirmation = assistant.getByRole("button", { name: "How do I confirm a session?" });
    await confirmation.focus();
    await page.keyboard.press("Space");
    await expect(confirmation).toHaveAttribute("aria-expanded", "true");
    await expect(assistant.getByText(/Your partner confirms it separately/)).toBeVisible();
    const related = assistant.getByRole("button", { name: "When can I rate my partner and finish the exchange?" });
    await related.click();
    const expanded = assistant.getByRole("button", { name: "When can I rate my partner and finish the exchange?" });
    await expect(expanded).toBeFocused();
    await expect(expanded).toHaveAttribute("aria-expanded", "true");
    await expect(assistant.getByRole("region", { name: "Leaderboards" })).toBeVisible();

    await search.fill("AsSeSsMeNt");
    await expect(assistant.getByRole("button", { name: "Are skill assessments required?" })).toBeVisible();
    await search.fill("PAGSUSULIT");
    await assistant.getByRole("button", { name: "Are skill assessments required?" }).click();
    await expect(assistant.getByText(/Basic assessments are optional/)).toBeVisible();
    await expect(assistant.getByRole("link", { name: "Open My Skills" })).toHaveAttribute("href", "/my-skills");

    await search.fill("EBIDENSYA");
    await assistant.getByRole("button", { name: "How do I report a student?" }).click();
    await expect(assistant.getByText(/If Supporting Evidence is available/)).toBeVisible();
    await expect(assistant.getByText(/text-only report/)).toBeVisible();
    await search.fill("tanggalin ang account");
    await assistant.getByRole("button", { name: "How do I delete my account?" }).click();
    await expect(assistant.getByText(/If it is absent, self-service deletion is unavailable/)).toBeVisible();
    await expect(assistant.getByRole("link", { name: "Read the Privacy Notice" })).toHaveAttribute("href", "/privacy");
    expect(await assistant.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await assistant.screenshot({ path: info.outputPath("answer.png"), animations: "disabled" });

    await search.fill("zzzunknownxyz");
    await expect(assistant.getByRole("status")).toContainText("No matching questions");
    await expect(confirmation).toHaveCount(0);
    await assistant.getByRole("button", { name: "Back to Help" }).click();
    await expect(entry).toBeFocused();
    await entry.click();
    await assistant.getByRole("button", { name: "Read the swap guide" }).click();
    await expect(page.getByText("How to complete a skill swap", { exact: true })).toBeFocused();
    await expect(page.getByRole("list", { name: "Skill swap steps" })).toBeVisible();
    await entry.click();
    await page.keyboard.press("Escape");
    await expect(assistant).toBeHidden();
    await expect(helpTrigger(page)).toBeFocused();
    expect(requests.filter(request => /^(?!GET )|auth\/methods|account\/deletion|chat\/conversation|\/api\/reports/.test(request))).toEqual([]);

    await helpTrigger(page).click();
    await entry.click();
    await search.fill("tanggalin ang account");
    await assistant.getByRole("button", { name: "How do I delete my account?" }).click();
    const capabilities = page.waitForResponse(response => new URL(response.url()).pathname === "/api/account/deletion" && response.ok());
    await assistant.getByRole("link", { name: "Open Account Security" }).click();
    expect(await (await capabilities).json()).toEqual({ enabled: false });
    await expect(page).toHaveURL(/\/security$/);
    await expect(page.getByRole("heading", { name: "Account Security" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete Account", exact: true })).toHaveCount(0);
  });
}

test("assistant launches the existing isolated practice tutorial from KnoxHub", async ({ page }) => {
  await studentFixture(page, "light");
  await page.goto("/knox-hub");
  await helpTrigger(page).click();
  await page.getByRole("button", { name: "Knoxite Assistant" }).click();
  await page.getByRole("dialog", { name: "Knoxite Assistant" }).getByRole("button", { name: "Practice a skill swap" }).click();
  await expect(page).toHaveURL(/\/practice\/skill-swap$/);
  await expect(page.getByRole("heading", { name: "Find a compatible student" })).toBeVisible();
  await page.getByRole("button", { name: "Skip practice" }).click();
  await expect(helpTrigger(page)).toBeFocused();
});
