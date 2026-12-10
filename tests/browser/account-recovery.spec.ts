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
    page.getByLabel("Email or administrator login ID", { exact: true }),
  ).toHaveValue("syntheticlag@fixture.example");
  await page.getByRole("button", { name: "Send password reset link" }).click();
  await expect(page.getByRole("status")).toContainText(
    "If your account is eligible, a password reset link will be sent to your email. The link expires in 15 minutes.",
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

async function openUnverifiedSignIn(page: Page) {
  await page.route("**/api/auth/login", route => route.fulfill({
    status: 403, json: { error: "Verify your institutional email before signing in." },
  }));
  await page.getByLabel("Email Address", { exact: true }).fill("syntheticlag@fixture.example");
  await page.getByLabel("Password", { exact: true }).fill("synthetic-fixture-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  return page.getByRole("dialog", { name: "Verify your email" });
}

test("verification resend is available after valid unverified sign-in and preserves generic delivery feedback", async ({ page }) => {
  const calls = await mockRecovery(page);
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Request institutional email verification" })).toHaveCount(0);
  expect(calls).toHaveLength(0);
  const dialog = await openUnverifiedSignIn(page);
  await expect(dialog.getByText("syntheticlag@fixture.example", { exact: true })).toBeVisible();
  const inbox = dialog.getByRole("link", { name: "Open Gmail" });
  await expect(inbox).toHaveAttribute("href", "https://mail.google.com/");
  await expect(inbox).toHaveAttribute("target", "_blank");
  await dialog.getByRole("button", { name: "Resend email", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("If an eligible account exists");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  expect(calls).toEqual([{ path: "/api/auth/request-verification", body: { email: "syntheticlag@fixture.example" } }]);
  await dialog.getByRole("button", { name: "Continue to Sign In" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
});

test("unconfigured email is explained and unavailable actions do not claim to send", async ({
  page,
}) => {
  const calls = await mockRecovery(page, false);
  await page.goto("/login");
  await expect(
    page.getByText("Email delivery is unavailable.", { exact: false }),
  ).toBeVisible();
  const dialog = await openUnverifiedSignIn(page);
  await expect(dialog.getByRole("button", { name: "Resend email" })).toBeDisabled();
  await expect(dialog.getByRole("status")).toContainText("Email delivery is unavailable");
  await dialog.getByRole("button", { name: "Continue to Sign In" }).click();
  await expect(dialog).toBeHidden();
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

test("verification resend uses Retry-After and waits for a manual retry", async ({ page }, info) => {
  await page.clock.install({ time: new Date("2030-01-01T00:00:00Z") });
  await page.clock.pauseAt(new Date("2030-01-01T00:00:01Z"));
  await mockRecovery(page);
  let requests = 0;
  await page.route("**/api/auth/request-verification", route => {
    requests++;
    return requests === 1 ? route.fulfill({ status: 429,
      headers: { "Retry-After": "3", "Access-Control-Expose-Headers": "Retry-After" },
      json: { error: "Too many attempts." } }) : route.fallback();
  });
  await page.goto("/login");
  const dialog = await openUnverifiedSignIn(page);
  const resend = dialog.getByRole("button", { name: "Resend email", exact: true });
  await resend.click();
  await expect(dialog.getByRole("button", { name: "Resend email in 3s" })).toBeDisabled();
  await page.screenshot({ path: info.outputPath("verify-email-cooldown.png") });
  await page.clock.fastForward(2000);
  await expect(dialog.getByRole("button", { name: "Resend email in 1s" })).toBeDisabled();
  expect(requests).toBe(1);
  await page.clock.fastForward(1000);
  await expect(resend).toBeEnabled();
  expect(requests).toBe(1);
  await resend.click();
  await expect(dialog.getByRole("status")).toContainText("If an eligible account exists");
  expect(requests).toBe(2);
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
    .fill("Synthetic-next-1!");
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
  await expect(password).toHaveValue("Synthetic-next-1!");
  await expect(confirmation).toHaveValue("synthetic-wrong-password");
  expect(calls).toHaveLength(0);
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Passwords must match");
  expect(calls).toHaveLength(0);
  await page
    .getByLabel("Confirm new password", { exact: true })
    .fill("Synthetic-next-1!");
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
        newPassword: "Synthetic-next-1!",
        confirmPassword: "Synthetic-next-1!",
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
    await page.getByLabel(label, { exact: true }).fill("Synthetic-123!");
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
