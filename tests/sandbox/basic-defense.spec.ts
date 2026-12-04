import { test, expect } from "@playwright/test";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(join(process.cwd(), "package.json"));
const demo = require(join(process.cwd(), "knoxite-backend/development/assessmentDemo.cjs"));

for (const width of [1280, 390]) {
  test(`published recovery-3 Basic banks remain optional and Advanced inaccessible at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    // Existing helper proves exact checkout, private checkpoint, Docker ownership,
    // signed API identity and synthetic-only records before opening this connection.
    const f = await demo.openVerifiedSandbox(true);
    let token: string | undefined;
    try {
      const before = await demo.protectedSnapshot(f.db);
      const banks = await f.db.assessmentBank.findMany({ include: { versions: true } });
      expect(banks.filter((b: any) => b.level === "BASIC" && b.versions.some((v: any) => v.status === "PUBLISHED"))).toHaveLength(15);
      expect(banks.filter((b: any) => b.level === "ADVANCED" && b.versions.some((v: any) => v.status === "PUBLISHED"))).toHaveLength(0);
      const account = f.settings.accounts.find((a: any) => a.email.startsWith("alice"));
      const login = await f.call("POST", "/auth/login", 200, undefined, { email: account.email, password: account.password });
      token = login.token;
      const profile = await f.call("GET", "/profile", 200, token);
      const offering = profile.offeredSkills.find((s: any) => banks.some((b: any) => b.skillId === s.id));
      expect(offering).toBeTruthy();
      const availability = await f.call("GET", `/assessments/offerings/${offering.offeringId}`, 200, token);
      const basic = availability.levels.find((l: any) => l.level === "BASIC");
      expect(basic).toMatchObject({ supported: true, eligible: true, questionCount: 10, passingPercent: 80 });
      const advanced = availability.levels.find((l: any) => l.level === "ADVANCED");
      expect(advanced.eligible).toBe(false);
      expect(advanced.learningOutcomes).toBeNull();
      await f.call("POST", `/assessments/offerings/${offering.offeringId}/attempts`, 409, token, { level: "ADVANCED" });
      await page.route("**/*", route => {
        const origin = new URL(route.request().url()).origin;
        return ["http://localhost:5180", "http://localhost:5014"].includes(origin) ? route.continue() : route.abort();
      });
      await page.addInitScript(({ token, user }) => {
        localStorage.setItem("knoxite_token", token);
        localStorage.setItem("knoxite_user", JSON.stringify(user));
        localStorage.setItem("knoxite_onboarding_completed", "true");
      }, { token: login.token, user: login.user });
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`/assessments/offerings/${offering.offeringId}`);
      await expect(page.getByRole("button", { name: "Take Basic Assessment", exact: true })).toBeEnabled();
      await expect(page.getByRole("heading", { name: "Basic → Amateur", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: /Advanced|Upgrade to Verified/ })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: /Advanced/ })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(errors).toEqual([]);
      // Viewing availability and rejecting Advanced must not create attempts or
      // change the seed students, earned tiers, associations or exchange history.
      expect(await demo.protectedSnapshot(f.db)).toBe(before);
    } finally {
      if (token) await f.call("POST", "/auth/logout", 200, token, {});
      await f.db.$disconnect();
    }
  });
}
