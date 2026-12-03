import { test, expect, Page } from "@playwright/test";

test("login shows server cooldown, prevents duplicate submits, and re-enables after expiry", async ({ page }) => {
  await page.clock.install();
  await mockRecovery(page);
  let requests = 0;
  await page.route("**/api/auth/login", async (route) => {
    requests++;
    await route.fulfill({ status: 429, json: { error: "Too many unsuccessful sign-in attempts.", details: { retryAfterSeconds: 2 } } });
  });
  await page.goto("/login");
  await page.getByLabel("Email Address", { exact: true }).fill("alicelag@fixture.example");
  const password = page.getByLabel("Password", { exact: true });
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toHaveAttribute("autocomplete", "current-password");
  await password.fill("synthetic-fixture-password");
  await page.getByRole("button", { name: "Show password", exact: true }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toBeFocused();
  await page.getByRole("button", { name: "Hide password", exact: true }).press("Space");
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toHaveValue("synthetic-fixture-password");
  expect(requests).toBe(0);
  await page.locator("form").evaluate((form: HTMLFormElement) => { form.requestSubmit(); form.requestSubmit(); });
  await expect(page.getByRole("alert")).toContainText("Try again in 0:02");
  await expect(page.getByRole("button", { name: "Try again in 0:02" })).toBeDisabled();
  await page.getByLabel("Email Address", { exact: true }).fill("boblag@fixture.example");
  await page.locator("form").evaluate((form: HTMLFormElement) => form.requestSubmit());
  expect(requests).toBe(1);
  await page.clock.fastForward(2000);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("login accepts Retry-After headers when a gateway omits JSON cooldown details", async ({ page }) => {
  await page.clock.install();
  await mockRecovery(page);
  await page.route("**/api/auth/login", (route) => route.fulfill({ status: 429, headers: { "Retry-After": "3", "Access-Control-Expose-Headers": "Retry-After" }, json: { error: "Please retry later." } }));
  await page.goto("/login");
  await page.getByLabel("Email Address", { exact: true }).fill("alicelag@fixture.example");
  await page.getByLabel("Password", { exact: true }).fill("synthetic-fixture-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Try again in 0:03");
});

async function mockRecovery(page: Page, available = true) {
  const calls: { path: string; body: any }[] = [];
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
    const path = url.pathname;
    if (path.endsWith("/providers")) {
      await route.fulfill({ json: { google: { enabled: false } } });
      return;
    }
    if (path.endsWith("/recovery-options")) {
      await route.fulfill({ json: { emailDeliveryAvailable: available } });
      return;
    }
    calls.push({ path, body: route.request().postDataJSON() });
    if (path.endsWith("/request-verification"))
      await route.fulfill({
        status: 202,
        json: {
          message:
            "If an eligible account exists, a verification message will be sent.",
        },
      });
    else if (path.endsWith("/request-password-reset"))
      await route.fulfill({
        status: 202,
        json: {
          message:
            "If an eligible account exists, a password reset link will be sent.",
        },
      });
    else if (path.endsWith("/reset-password"))
      await route.fulfill({
        json: {
          message:
            "Password reset. Institutional email verification is still required for unverified accounts.",
        },
      });
    else
      await route.fulfill({
        status: 404,
        json: { error: "Unexpected test route" },
      });
  });
  return calls;
}

test("forgot-password opens recovery and preserves the typed email", async ({
  page,
}) => {
  const calls = await mockRecovery(page);
  await page.goto("/login");
  await page
    .getByLabel("Email Address", { exact: true })
    .fill("syntheticlag@fixture.example");
  await page
    .getByRole("button", { name: "Forgot password?", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Recover your account" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Institutional email", { exact: true }),
  ).toHaveValue("syntheticlag@fixture.example");
  await page.getByRole("button", { name: "Send password reset link" }).click();
  await expect(page.getByRole("status")).toContainText(
    "If an eligible account exists",
  );
  expect(calls).toEqual([
    {
      path: "/api/auth/request-password-reset",
      body: { email: "syntheticlag@fixture.example" },
    },
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("verification requests validate email and use a success notice", async ({
  page,
}) => {
  const calls = await mockRecovery(page);
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Request institutional email verification" })
    .click();
  expect(calls).toHaveLength(0);
  await page
    .getByLabel("Email Address", { exact: true })
    .fill("syntheticlag@fixture.example");
  await page
    .getByRole("button", { name: "Request institutional email verification" })
    .click();
  await expect(page.getByRole("status")).toContainText("verification message");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(calls[0].path).toBe("/api/auth/request-verification");
});

test("unconfigured email is explained and unavailable actions do not claim to send", async ({
  page,
}) => {
  const calls = await mockRecovery(page, false);
  await page.goto("/login");
  await expect(
    page.getByText("Email delivery is unavailable.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Request institutional email verification",
    }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Forgot password?", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "A reset link cannot be sent",
  );
  await expect(
    page.getByRole("button", { name: "Send password reset link" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Check email availability again" })
    .click();
  expect(calls).toHaveLength(0);
});

test("reset requires matching passwords, removes the URL token and preserves verification requirements", async ({
  page,
}) => {
  const calls = await mockRecovery(page);
  await page.goto("/reset-password#token=synthetic-reset-token");
  await expect(page).toHaveURL(/\/reset-password$/);
  const password = page.getByLabel("New password", { exact: true });
  const confirmation = page.getByLabel("Confirm new password", { exact: true });
  await expect(password).toHaveAttribute("type", "password");
  await expect(confirmation).toHaveAttribute("type", "password");
  await page
    .getByLabel("New password", { exact: true })
    .fill("synthetic-next-password");
  await page
    .getByLabel("Confirm new password", { exact: true })
    .fill("synthetic-wrong-password");
  await page.getByRole("button", { name: "Show new password", exact: true }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(confirmation).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show confirm new password", exact: true }).press("Enter");
  await expect(confirmation).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide new password", exact: true }).press("Enter");
  await expect(password).toHaveAttribute("type", "password");
  await expect(confirmation).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide confirm new password", exact: true }).click();
  await expect(confirmation).toHaveAttribute("type", "password");
  await expect(password).toHaveValue("synthetic-next-password");
  await expect(confirmation).toHaveValue("synthetic-wrong-password");
  expect(calls).toHaveLength(0);
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Passwords must match");
  expect(calls).toHaveLength(0);
  await page
    .getByLabel("Confirm new password", { exact: true })
    .fill("synthetic-next-password");
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "verification is still required",
  );
  await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
  expect(calls).toEqual([
    {
      path: "/api/auth/reset-password",
      body: {
        token: "synthetic-reset-token",
        newPassword: "synthetic-next-password",
      },
    },
  ]);
});

test("missing reset token offers a new request without submitting a password", async ({
  page,
}) => {
  const calls = await mockRecovery(page);
  await page.goto("/reset-password");
  await expect(page.getByRole("alert")).toContainText("Open the full link");
  await expect(
    page.getByRole("link", { name: "Request a new reset link" }),
  ).toBeVisible();
  expect(calls).toHaveLength(0);
});

test("expired reset links offer a retry path and recovery pages fit both themes", async ({ page }) => {
  await mockRecovery(page);
  await page.route("**/api/auth/reset-password", route => route.fulfill({
    status: 400,
    json: { error: "This password reset link is invalid or expired." },
  }));
  await page.goto("/reset-password#token=synthetic-expired-token");
  for (const label of ["New password", "Confirm new password"]) {
    await page.getByLabel(label, { exact: true }).fill("synthetic-123-password");
  }
  await page.getByRole("button", { name: "Reset password", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("invalid or expired");

  async function checkLayout() {
    await expect(page.getByRole("link", { name: "Back to Knoxite home", exact: true })).toBeVisible();
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      let lightBackground: string | undefined;
      for (const dark of [false, true]) {
        await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
        const styles = await page.locator("[data-slot=card]").evaluate(card => ({
          background: getComputedStyle(card).backgroundColor,
          foreground: getComputedStyle(card.querySelector("h1")!).color,
          overflows: document.documentElement.scrollWidth > innerWidth,
        }));
        expect(styles.overflows).toBe(false);
        if (dark) expect(styles.background).not.toBe(lightBackground);
        else lightBackground = styles.background;
        expect(styles.foreground).not.toBe(styles.background);
      }
    }
  }
  await checkLayout();
  await page.getByRole("link", { name: "Request a new reset link" }).click();
  await expect(page).toHaveURL(/\/recover-account$/);
  await checkLayout();
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
