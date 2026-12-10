import { expect, test } from "@playwright/test";

for (const theme of ["light", "dark"]) test("defense palette and editable personal names in " + theme, async ({ page }, info) => {
  const legacy = "Élena Dela Peña 2026";
  const student = { id: "palette", name: legacy, email: "student@example.invalid", role: "USER",
    offeredSkills: [], wantedSkills: [], metrics: { averageRating: null, ratingCount: 0, completedSwaps: 0 }, programId: "program", yearLevelId: "year" };
  const changes: Array<Record<string, string>> = [];
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.addInitScript(({ student, theme }) => {
    localStorage.setItem("knoxite_token", "synthetic-palette");
    localStorage.setItem("knoxite_user", JSON.stringify(student));
    localStorage.setItem("theme_palette", theme);
    localStorage.setItem("knoxite:onboarding:v1:palette", "true");
  }, { student, theme });
  await page.route("**/api/**", route => {
    const p = new URL(route.request().url()).pathname.replace(/\/$/, "");
    if (p === "/api/profile/update") {
      const body = route.request().postDataJSON();
      changes.push(body);
      if (body.name) student.name = body.name;
      return route.fulfill({ json: { message: "Profile updated." } });
    }
    const fixtures: Record<string, unknown> = {
      "/api/profile": student, "/api/auth/session-status": { enabled: false },
      "/api/account/deletion": { enabled: true, hasPassword: true }, "/api/auth/methods": { hasPassword: true, googleEnabled: false }, "/api/notifications": { events: [] },
      "/api/leaderboard": { topMentors: [{ ...student, isCurrentUser: true, rating: 4.9, reviews: 8, uniqueRatingPartners: 4 }], viewer: { eligible: true } },
      "/api/academic-options": { programs: [{ id: "program", label: "Computer Science", yearLevels: [{ id: "year", name: "1st Year" }] }], yearLevels: [{ id: "year", name: "1st Year" }] },
    };
    return route.fulfill({ json: fixtures[p] ?? [] });
  });

  await page.goto("/leaderboard");
  const standing = page.getByRole("complementary", { name: "Your standing" });
  await expect(standing.getByText(legacy)).toHaveCSS("text-transform", "uppercase");
  await expect(standing).toHaveCSS("position", "sticky");
  await expect(page.getByText("8 reviews from 4 different swap partners")).toBeVisible();
  for (const width of info.project.name === "mobile" ? [320, 390, 768] : [820, 1280, 1440]) {
    await page.setViewportSize({ width, height: 768 });
    const bar = await standing.locator(".leaderboard-standing-card").boundingBox();
    const chat = await page.getByRole("button", { name: "Exchange chats", exact: true }).boundingBox();
    expect(bar!.x + bar!.width).toBeLessThanOrEqual(chat!.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize(info.project.use.viewport!);
  await page.screenshot({ path: info.outputPath("leaderboard.png"), animations: "disabled" });
  await page.getByRole("tab", { name: "Most Active" }).press("Enter");
  await expect(page.getByRole("tab", { name: "Most Active" })).toHaveAttribute("aria-selected", "true");

  await page.goto("/profile");
  const name = page.getByLabel("Display Name", { exact: true });
  await expect(name).toHaveValue(legacy);
  await expect(page.getByRole("heading", { name: legacy, level: 2 })).toBeVisible();
  await expect(page.getByRole("button", { name: "View Terms of Service & Privacy Policy" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Account Security", exact: true })).toHaveCount(0);
  const save = page.getByRole("button", { name: "Save Profile Configuration" });
  await name.fill("Invalid😀");
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "Please enter a valid name" })).toHaveText("Please enter a valid name without numbers, emojis, or unrelated information.");
  expect(changes).toHaveLength(0);
  await name.fill(legacy);
  await page.getByLabel("Academic Biography").fill("I study computing.");
  await save.click();
  await expect(page.getByText("Profile updated.", { exact: true })).toBeVisible();
  expect(changes[0]).not.toHaveProperty("name");
  await name.fill("  Ma.  Niño O’Connor-Dela Peña Jr. ");
  await save.click();
  await expect.poll(() => changes.at(-1)?.name).toBe("Ma. Niño O’Connor-Dela Peña Jr.");
  await expect(name).toHaveValue("Ma. Niño O’Connor-Dela Peña Jr.");

  await page.goto("/dashboard");
  const accountMenu = page.getByTitle("Account Menu", { exact: true });
  await accountMenu.click();
  const accountSettings = await page.getByRole("button", { name: "Account Settings", exact: true }).boundingBox();
  const security = page.getByRole("button", { name: "Account Security", exact: true });
  const securityBox = await security.boundingBox();
  const themeBox = await page.getByRole("button", { name: "Dark Mode", exact: true }).boundingBox();
  expect(securityBox!.y).toBeGreaterThan(accountSettings!.y);
  expect(securityBox!.y).toBeLessThan(themeBox!.y);
  await security.click();
  await expect(page).toHaveURL(/\/security$/);
  const headings = ["Sign-in Methods", "Notification settings", "Active sessions", "Delete Account"];
  for (const section of headings) await expect(page.getByRole("heading", { name: section, exact: true })).toBeVisible();
  await expect(page.locator("section[aria-labelledby='sign-in-methods'] + section")).toHaveCount(1);
  await page.screenshot({ path: info.outputPath("security.png"), animations: "disabled" });

  await page.goto("/dashboard");
  await accountMenu.click();
  await page.getByRole("button", { name: "Log Out", exact: true }).click();
  const confirm = page.getByRole("alertdialog", { name: "Sign out of Knoxite?" });
  await expect(confirm.getByText("Are you sure you want to sign out of your account?")).toBeVisible();
  await expect(confirm.getByRole("button", { name: "Sign out", exact: true })).toHaveClass(/bg-red-50/);
  await page.screenshot({ path: info.outputPath("sign-out.png"), animations: "disabled" });
  await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(accountMenu).toBeFocused();
  expect(pageErrors).toEqual([]);
});
