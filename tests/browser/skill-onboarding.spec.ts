import { expect, test } from "@playwright/test";

test("skill setup is account-scoped, retains choices on failure and saves both sides together", async ({ page }, info) => {
  const account = { id: "setup-student", name: "Élena Dela Peña", email: "student@example.invalid", role: "USER" };
  await page.addInitScript(({ user, theme }) => {
    localStorage.setItem("theme_setup-student", theme);
    localStorage.setItem("knoxite_token", "synthetic-session");
    localStorage.setItem("knoxite_user", JSON.stringify(user));
    if (!localStorage.getItem("knoxite:skill-onboarding:v1:setup-student")) {
      localStorage.setItem("knoxite:skill-onboarding-pending:v1:" + encodeURIComponent(user.email), "true");
    }
  }, { user: account, theme: info.project.name === "mobile" ? "dark" : "light" });
  let saves = 0;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/profile") return route.fulfill({ json: { ...account, offeredSkills: [], wantedSkills: [] } });
    if (path === "/api/profile/skill-catalog") return route.fulfill({ json: { presets: [
      { key: "python", name: "Python Programming Foundations", category: "technology" },
      { key: "draw", name: "Sketching and Drawing for Beginners", category: "creative" },
    ] } });
    if (path === "/api/profile/skills/onboarding") {
      expect(route.request().postDataJSON()).toEqual({ teach: ["python"], learn: ["draw"] });
      if (++saves === 1) return route.fulfill({ status: 503, json: { error: "Try saving your skills again." } });
      return route.fulfill({ status: 201, json: { message: "Skills saved." } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/onboarding$/);
  const capture = (step: string) => page.screenshot({ path: info.outputPath(step + ".png"), animations: "disabled" });
  await expect(page.getByRole("heading", { name: /Welcome to Knoxite/ }).locator(".knoxite-person-name")).toHaveCSS("text-transform", "uppercase");
  await expect(page.getByRole("complementary", { name: "Exchange chat dock" })).toHaveCount(0);
  await expect(page.locator("html")).toHaveCSS("color-scheme", info.project.name === "mobile" ? "dark" : "light");
  await capture("onboarding-welcome");
  await page.getByRole("button", { name: "Get Started" }).click();
  await page.getByRole("button", { name: "Technology", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sketching and Drawing for Beginners" })).toHaveCount(0);
  await page.getByRole("button", { name: "Python Programming Foundations" }).click();
  await expect(page.getByRole("button", { name: "Python Programming Foundations" })).toHaveClass(/bg-blue-100/);
  await capture("onboarding-teach");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Python Programming Foundations" })).toBeDisabled();
  await page.getByRole("searchbox", { name: "Search skills you want to learn" }).fill("Drawing");
  await page.getByRole("button", { name: "Sketching and Drawing for Beginners" }).click();
  await expect(page.getByRole("button", { name: "Sketching and Drawing for Beginners" })).toHaveClass(/bg-emerald-100/);
  await capture("onboarding-learn");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("button", { name: "Sketching and Drawing for Beginners" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Continue" }).click();
  await capture("onboarding-confirm");
  await page.getByRole("button", { name: "Hop in to Knoxite" }).click();
  await expect(page.getByRole("alert")).toHaveText("Try saving your skills again.");
  for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize(info.project.use.viewport!);
  await page.screenshot({ path: info.outputPath("skill-setup.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Hop in to Knoxite" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(saves).toBe(2);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/dashboard$/);
});
test("direct onboarding enforces the verified account and its role", async ({ page }) => {
  let role: "USER" | "ADMIN" = "USER";
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/profile") return route.fulfill({ json: {
      id: "existing", name: "Existing Synthetic Account", role, email: "existing@example.invalid", offeredSkills: [], wantedSkills: [],
    } });
    if (path === "/api/auth/session-status") return route.fulfill({ json: { enabled: false } });
    return route.fulfill({ json: [] });
  });
  await page.goto("/onboarding?preview=1");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: /Welcome to Knoxite/ })).toHaveCount(0);
  await page.evaluate(() => {
    localStorage.setItem("knoxite_token", "synthetic-existing");
    localStorage.setItem("knoxite:skill-onboarding-pending:v1:someone-else%40example.invalid", "true");
  });
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/knox-hub");
  await expect(page).toHaveURL(/\/knox-hub$/);
  role = "ADMIN";
  await page.goto("/onboarding?preview=1");
  await expect(page).toHaveURL(/\/admin-dashboard$/);
  await expect(page.getByRole("heading", { name: /Welcome to Knoxite/ })).toHaveCount(0);
});
