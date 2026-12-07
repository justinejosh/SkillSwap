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
    if (url.pathname === "/api/reports/capabilities") return route.fulfill({ json: { imageEvidenceEnabled: false } });
    if (url.pathname === "/api/account/deletion") return route.fulfill({ json: { enabled: false } });
    return route.fulfill({ json: [] });
  });
  return requests;
}

const helpTrigger = (page: Page) => page.getByRole("button", { name: "Help & Support" });
const assistantEntry = (page: Page) => page.getByRole("menuitem", { name: "Knoxite Assistant" });

for (const theme of ["light", "dark"] as const) {
  test(`assistant answers questions locally in ${theme}`, async ({ page }, info) => {
    const requests = await studentFixture(page, theme);
    await page.goto("/dashboard");
    await helpTrigger(page).click();
    const menu = page.getByRole("menu", { name: "Help & Support" });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await menu.screenshot({ path: info.outputPath("help-menu.png"), animations: "disabled" });
    const entry = assistantEntry(page);
    await entry.focus();
    await page.keyboard.press("Enter");
    const assistant = page.getByRole("dialog", { name: "Knoxite Assistant" });
    const search = assistant.getByRole("searchbox");
    await expect(search).toBeFocused();
    await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*\bdark\b).*$/);
    const capture = (name: string) => assistant.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });
    await expect(assistant.getByRole("tab", { name: "Suggested" })).toHaveAttribute("aria-selected", "true");
    await capture("suggested");
    const bounds = await assistant.boundingBox();
    const allTopics = assistant.getByRole("tab", { name: "All Topics" });
    await assistant.getByRole("tab", { name: "Suggested" }).press("ArrowRight");
    await expect(allTopics).toHaveAttribute("aria-selected", "true");
    await expect(assistant.getByRole("region", { name: "Getting started" })).toBeVisible();
    expect(await assistant.boundingBox()).toEqual(bounds);
    await expect(assistant.getByRole("region", { name: "Skill Matching and Rankings" })).toBeVisible();
    await expect(assistant).not.toContainText(/\bWRMR\b/i);
    await capture("all-topics");
    await search.fill("wrmr");
    await assistant.getByRole("button", { name: "How is my recommendation score calculated?" }).click();
    await expect(assistant.getByText(/student ratings \(50%\).*exchange completion \(30%\).*academic similarity \(20%\)/)).toBeVisible();
    await expect(assistant.getByText(/giving each partner equal weight/)).toBeVisible();
    await expect(assistant.getByText(/does not predict whether a swap will succeed/)).toBeVisible();
    await expect(assistant).not.toContainText(/\bWRMR uses\b/i);
    await capture("match-score");
    await search.fill("walang rank");
    await assistant.getByRole("button", { name: "Why am I not yet ranked?" }).click();
    await expect(assistant.getByText(/not enough information to calculate a recommendation score/)).toBeVisible();
    await capture("unranked");

    await search.fill("  PaAnO MaG i-CONFIRM? ");
    const confirmation = assistant.getByRole("button", { name: "How do I confirm a session?" });
    await confirmation.focus();
    await page.keyboard.press("Space");
    await expect(confirmation).toHaveAttribute("aria-expanded", "true");
    await expect(assistant.getByText(/Your partner confirms it separately/)).toBeVisible();
    expect(await assistant.boundingBox()).toEqual(bounds);
    await capture("expanded-answer");
    const related = assistant.getByRole("button", { name: "When can I rate my partner and finish the exchange?" });
    await related.click();
    const expanded = assistant.getByRole("button", { name: "When can I rate my partner and finish the exchange?" });
    await expect(expanded).toBeFocused();
    await expect(expanded).toHaveAttribute("aria-expanded", "true");
    await expect(assistant.getByRole("region", { name: "Leaderboards" })).toBeVisible();

    await capture("related-question");
    await search.fill("AsSeSsMeNt");
    await expect(assistant.getByRole("button", { name: "Are skill assessments required?" })).toBeVisible();
    await search.fill("PAGSUSULIT");
    await assistant.getByRole("button", { name: "Are skill assessments required?" }).click();
    await expect(assistant.getByText(/Basic assessments are optional/)).toBeVisible();
    await expect(assistant.getByRole("link", { name: "Open My Skills" })).toHaveAttribute("href", "/my-skills");

    await search.fill("EBIDENSYA");
    await assistant.getByRole("button", { name: "How do I report a student?" }).click();
    await expect(assistant.getByText(/Photo attachments are turned off/)).toBeVisible();
    await expect(assistant.getByText(/text-only report/)).toBeVisible();
    await capture("reporting-disabled");
    await search.fill("tanggalin ang account");
    await assistant.getByRole("button", { name: "How do I delete my account?" }).click();
    await expect(assistant.getByText(/Self-service account deletion is turned off/)).toBeVisible();
    await expect(assistant.getByRole("link", { name: "Read the Privacy Notice" })).toHaveAttribute("href", "/privacy");
    expect(await assistant.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await capture("deletion-disabled");

    await search.fill("zzzunknownxyz");
    await expect(assistant.getByRole("status")).toContainText("No matching questions");
    await expect(confirmation).toHaveCount(0);
    await capture("empty-results");
    await assistant.getByRole("button", { name: "Read the swap guide" }).click();
    await expect(page.getByText("How to complete a skill swap", { exact: true })).toBeFocused();
    await expect(page.getByRole("list", { name: "Skill swap steps" })).toBeVisible();
    const guide = page.getByRole("dialog", { name: "How Knoxite Works" });
    await guide.screenshot({ path: info.outputPath("guide-expanded.png"), animations: "disabled" });
    await guide.getByRole("button", { name: "Open Knoxite Assistant" }).click();
    await expect(search).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(assistant).toBeHidden();
    await expect(helpTrigger(page)).toBeFocused();
    await helpTrigger(page).click();
    await menu.getByRole("menuitem", { name: "How Knoxite Works" }).click();
    await expect(guide.getByRole("button", { name: "Skill matching" })).toHaveAttribute("aria-expanded", "false");
    await expect(guide.getByRole("button", { name: "How to complete a skill swap" })).toHaveAttribute("aria-expanded", "false");
    await guide.screenshot({ path: info.outputPath("guide-collapsed.png"), animations: "disabled" });
    await guide.getByRole("button", { name: "Skill matching" }).click();
    await expect(guide).toContainText("Recommendation scores consider student ratings (50%)");
    await expect(guide).not.toContainText(/\bWRMR\b/i);
    await guide.screenshot({ path: info.outputPath("guide-matching.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(helpTrigger(page)).toBeFocused();
    expect(requests.filter(request => /^(?!GET )|auth\/methods|chat\/conversation|GET \/api\/reports$/.test(request))).toEqual([]);
    expect(requests.filter(request => /\/reports\/capabilities|\/account\/deletion/.test(request))).toEqual(["GET /api/reports/capabilities", "GET /api/account/deletion"]);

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
  await assistantEntry(page).click();
  await page.getByRole("dialog", { name: "Knoxite Assistant" }).getByRole("button", { name: "Practice a Skill Swap" }).click();
  await expect(page).toHaveURL(/\/practice\/skill-swap$/);
  await expect(page.getByRole("heading", { name: "Find a compatible student" })).toBeVisible();
  await page.getByRole("button", { name: "Skip practice" }).click();
  await expect(helpTrigger(page)).toBeFocused();
});

test("short viewport scrolls only Help content and keeps controls in bounds", async ({ page }, info) => {
  await page.setViewportSize(info.project.name === "mobile" ? { width: 320, height: 380 } : { width: 1024, height: 410 });
  await studentFixture(page, "dark");
  await page.goto("/dashboard");
  await helpTrigger(page).click();
  await assistantEntry(page).click();
  const dialog = page.getByRole("dialog", { name: "Knoxite Assistant" });
  await dialog.getByRole("tab", { name: "All Topics" }).click();
  const body = dialog.locator("[data-help-scroll]");
  const header = dialog.locator('[data-slot="dialog-header"]');
  const footer = dialog.locator("[data-help-footer]");
  const search = dialog.getByRole("searchbox");
  const tabs = dialog.getByRole("tablist");
  const controls = [header, search, tabs, footer, dialog];
  await dialog.screenshot({ path: info.outputPath("short-viewport.png"), animations: "disabled" });
  const initial = await Promise.all(controls.map(locator => locator.boundingBox()));
  for (const box of initial) {
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  if (info.project.name === "mobile") {
    const touch = await page.context().newCDPSession(page);
    const content = (await body.boundingBox())!;
    const x = content.x + content.width / 2;
    const y = content.y + content.height - 10;
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: content.y + 10 }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => body.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
    await touch.detach();
  }
  await body.hover();
  await page.mouse.wheel(0, 420);
  await expect.poll(() => body.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
  expect(await dialog.evaluate(node => ({ outerScroll: node.scrollTop, pageScroll: window.scrollY, widthFits: node.scrollWidth <= node.clientWidth })))
    .toEqual({ outerScroll: 0, pageScroll: 0, widthFits: true });
  expect(await Promise.all(controls.map(locator => locator.boundingBox()))).toEqual(initial);
  await expect(footer.getByRole("button", { name: "Practice a Skill Swap" })).toBeInViewport();
  await dialog.getByRole("tab", { name: "Suggested" }).click();
  await expect.poll(() => body.evaluate(node => node.scrollTop)).toBe(0);
  expect(await dialog.boundingBox()).toEqual(initial.at(-1));
  await footer.getByRole("button", { name: "Read the swap guide" }).click();
  const guide = page.getByRole("dialog", { name: "How Knoxite Works" });
  expect(await guide.boundingBox()).toEqual(initial.at(-1));
  await expect(guide.getByRole("button", { name: "Open Knoxite Assistant" })).toBeInViewport();
});
for (const theme of ["light", "dark"] as const) {
  test(`assistant reflects enabled and unavailable capabilities in ${theme}`, async ({ page }, info) => {
    await studentFixture(page, theme);
    let photoAvailable = true;
    let deletionMethod = "password";
    await page.route("**/api/reports/capabilities", route => photoAvailable
      ? route.fulfill({ json: { imageEvidenceEnabled: true } })
      : route.fulfill({ status: 503, json: { error: "Synthetic capability interruption" } }));
    await page.route("**/api/account/deletion", route => route.fulfill({ json: {
      enabled: true, method: deletionMethod,
    } }));
    await page.goto("/dashboard");
    await helpTrigger(page).click();
    await assistantEntry(page).click();
    const panel = page.getByRole("dialog", { name: "Knoxite Assistant" });
    const report = panel.getByRole("button", { name: "How do I report a student?" });
    const deletion = panel.getByRole("button", { name: "How do I delete my account?" });
    await report.click();
    await expect(panel.getByText(/optionally attach one JPEG, PNG, or WebP image up to 5 MiB/)).toBeVisible();
    await panel.screenshot({ path: info.outputPath("reporting-enabled.png"), animations: "disabled" });
    await deletion.click();
    await expect(panel.getByText(/select Delete Account under the Danger Zone/)).toBeVisible();
    await expect(panel.getByText(/Some historical exchange and moderation records may be kept/)).toBeVisible();
    await panel.screenshot({ path: info.outputPath("deletion-enabled.png"), animations: "disabled" });
    deletionMethod = "unavailable";
    await deletion.click();
    await deletion.click();
    await expect(panel.getByText(/cannot verify your identity for self-service deletion/)).toBeVisible();
    photoAvailable = false;
    await report.click();
    await expect(panel.getByText(/could not check whether photo attachments are available/)).toBeVisible();
    await expect(panel.getByText(/You can submit a text-only report/)).toBeVisible();
    await expect(panel.getByText(/Photo attachments are turned off/)).toHaveCount(0);
  });
}
