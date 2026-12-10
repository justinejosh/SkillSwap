import { test, expect, type Page } from "@playwright/test";

async function fixture(page: Page, method: "password" | "google" | "off" = "password") {
  const requests: { path: string; body: unknown }[] = [];
  const student = { id: "student", name: "Synthetic Student", email: "student@school.invalid", role: "USER",
    offeredSkills: [], wantedSkills: [], metrics: { uniqueRatingPartners: 0, ratingCount: 0, averageRating: null, completedSwaps: null } };
  let cancelled = false;
  let photoAttempts = 0;
  const createdAt = "2026-01-01T10:30:00Z";
  const expiresAt = "2026-01-02T10:30:00Z";
  const edgeUserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36 Edg/130.0";
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("account-fixture")) {
      localStorage.setItem("knoxite_token", "synthetic-student-token");
      localStorage.setItem("knoxite_user", JSON.stringify({ id: "student", role: "USER" }));
      sessionStorage.setItem("account-fixture", "1");
      localStorage.setItem("knoxite:onboarding:v1:student", "true");
    }
    let callback: (result: { credential: string }) => void;
    window.google = { accounts: { id: {
      initialize: options => { callback = options.callback; },
      renderButton: node => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Continue with test Google";
        button.onclick = () => callback({ credential: "synthetic-google-credential" });
        node.append(button);
      },
    } } };
  });
  await page.route("http://127.0.0.1:5009/api/**", async route => {
    const path = new URL(route.request().url()).pathname.replace("/api", "");
    const methodName = route.request().method();
    if (path === "/reports/capabilities") return route.fulfill({ json: { imageEvidenceEnabled: method !== "off" } });
    if (path === "/reports/private-report/evidence") {
      requests.push({ path, body: "multipart" });
      return route.fulfill(++photoAttempts === 1 ? { status: 503, json: { error: "Synthetic image upload failed." } } : { status: 201, json: { attached: true } });
    }
    if (methodName === "POST") requests.push({ path, body: route.request().postDataJSON() });
    if (path === "/profile" || path === "/profile/") return route.fulfill({ json: student });
    if (path === "/academic-options") return route.fulfill({ json: { programs: [], yearLevels: [] } });
    if (path === "/auth/methods") return route.fulfill({ json: {
      hasPassword: method !== "google", googleEnabled: method === "google", googleLinked: method === "google" ? true : null,
    } });
    if (path === "/auth/sessions") return route.fulfill({ json: [
      { id: "edge", userAgent: edgeUserAgent, current: true, createdAt, expiresAt },
      { id: "firefox", userAgent: "Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/133.0", current: false, createdAt, expiresAt },
      { id: "unknown", userAgent: "Synthetic custom client", current: false, createdAt, expiresAt },
    ] });
    if (path === "/auth/session-status") return route.fulfill({ json: { enabled: false } });
    if (path === "/account/deletion" && methodName === "GET") return route.fulfill({
      json: method === "off" ? { enabled: false } : { enabled: true, method, clientId: "synthetic-client" },
    });
    if (path === "/account/deletion/google/challenge") return route.fulfill({ json: { challengeId: "synthetic-challenge", nonce: "synthetic-nonce" } });
    if (path === "/account/deletion" && route.request().postDataJSON().currentPassword === "wrong")
      return route.fulfill({ status: 403, json: { error: "Current password is incorrect." } });
    if (path === "/account/deletion" || path === "/account/deletion/google") return route.fulfill({ status: 204 });
    if (path === "/swaps/exchange") return route.fulfill({ json: {
      id: "exchange", requesterId: "student", receiverId: "partner", status: cancelled ? "CANCELLED" : "CONFIRMED",
      sessions: 1, requesterSessions: 0, receiverSessions: 0, sessionConfirmations: [],
      partner: { id: "partner", name: "Synthetic Partner" }, me: student, offeredSkill: { name: "SQL" },
      wantedSkill: { name: "Python" }, integrityVerified: true,
      requesterApprovedAt: "2026-01-01", receiverApprovedAt: "2026-01-01",
    } });
    if (path === "/swaps/exchange/safety-cancellation") {
      cancelled = true;
      return route.fulfill({ json: { reportId: "private-report" } });
    }
    return route.fulfill({ json: [] });
  });
  return requests;
}

test("account deletion requires explicit password proof and clears local session only after success", async ({ page }) => {
  const requests = await fixture(page);
  await page.goto("/security");
  const deletion = page.getByRole("region", { name: "Delete Account", exact: true });
  await expect(deletion.getByRole("heading", { name: "Delete Account", exact: true })).toBeVisible();
  await expect(deletion.locator("h2 svg")).toHaveCount(0);
  const sessions = page.getByRole("region", { name: "Active sessions", exact: true });
  const settingsPanel = deletion.locator("..");
  await expect(settingsPanel.getByRole("region", { name: "Active sessions", exact: true })).toBeVisible();
  await expect(settingsPanel).toHaveCSS("border-top-width", "1px");
  await expect(deletion).toHaveCSS("border-width", "0px");
  await expect(sessions).toHaveCSS("border-bottom-width", "1px");
  await expect(sessions).toHaveCSS("border-bottom-color", await settingsPanel.evaluate(panel => getComputedStyle(panel).borderBottomColor));
  await expect(deletion).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.getByRole("button", { name: "Delete Account", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Permanently delete your account?" });
  const submit = dialog.getByRole("button", { name: "Permanently Delete Account" });
  await expect(submit).toBeDisabled();
  await dialog.getByLabel("Type DELETE to confirm").fill("DELETE");
  await dialog.getByLabel("Current password").fill("wrong");
  await submit.click();
  await expect(dialog.getByRole("alert")).toHaveText("Current password is incorrect.");
  await expect(page).toHaveURL(/\/security$/);
  await dialog.getByLabel("Current password").fill("correct-synthetic-password");
  await submit.click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("status").filter({ hasText: "Your account has been deleted." })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("knoxite_token"))).toBe(null);
  expect(requests.filter(request => request.path === "/account/deletion")).toEqual([
    { path: "/account/deletion", body: { confirmation: "DELETE", currentPassword: "wrong" } },
    { path: "/account/deletion", body: { confirmation: "DELETE", currentPassword: "correct-synthetic-password" } },
  ]);
});

test("Google-only deletion requests a separate challenge only after explicit confirmation", async ({ page }) => {
  const requests = await fixture(page, "google");
  await page.goto("/security");
  await page.getByRole("button", { name: "Delete Account", exact: true }).click();
  await expect(page.getByRole("button", { name: "Verify with Google" })).toBeDisabled();
  expect(requests.filter(request => request.path.startsWith("/account/deletion"))).toHaveLength(0);
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Verify with Google" }).click();
  await page.getByRole("button", { name: "Continue with test Google" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(requests.filter(request => request.path.startsWith("/account/deletion"))).toEqual([
    { path: "/account/deletion/google/challenge", body: { browserProofHash: expect.stringMatching(/^[a-f0-9]{64}$/) } },
    { path: "/account/deletion/google", body: { challengeId: "synthetic-challenge", credential: "synthetic-google-credential",
      confirmation: "DELETE", browserProof: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) } },
  ]);
});

test("students can leave an exchange immediately with a confidential safety report", async ({ page }) => {
  const requests = await fixture(page, "off");
  await page.goto("/swap-details/exchange");
  await page.getByRole("button", { name: "Cancel Exchange", exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("checkbox", { name: "Cancel for safety and send a confidential report" }).check();
  await dialog.getByRole("textbox", { name: /What happened/ }).fill("A synthetic confidential detail");
  await dialog.getByRole("button", { name: "Cancel and Report" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Your private report was sent" })).toBeVisible();
  expect(requests.filter(request => request.path.includes("safety-cancellation"))).toEqual([
    { path: "/swaps/exchange/safety-cancellation", body: { description: "A synthetic confidential detail" } },
  ]);
});

test("account security opens from the dark Dashboard menu using the keyboard and returns to Dashboard", async ({ page }) => {
  await fixture(page, "off");
  await page.goto("/dashboard");
  const trigger = page.locator("#tour-nav-profile");
  await trigger.focus();
  await page.keyboard.press("Enter");
  const settings = page.getByRole("button", { name: "Account Settings", exact: true });
  const security = page.getByRole("button", { name: "Account Security", exact: true });
  const dark = page.getByRole("button", { name: "Dark Mode", exact: true });
  expect(await page.locator("#dashboard-account-actions button").allTextContents()).toEqual(
    expect.arrayContaining(["Account Settings", "Account Security", "Dark Mode"]));
  await dark.click();
  if (await trigger.getAttribute("aria-expanded") !== "true") await trigger.click();
  await settings.focus();
  await page.keyboard.press("Tab");
  await expect(security).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/security$/);
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByRole("heading", { name: "Account Security", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Delete Account", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to Dashboard" }).click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.click();
  await settings.click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole("button", { name: "Delete Account", exact: true })).toHaveCount(0);
});

test("Account menu leads to the only deletion workflow and Security describes sessions without raw user agents", async ({ page }) => {
  await fixture(page);
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Profile Configuration" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Account Security", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete Account", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Knoxite dashboard" }).click();
  await page.getByRole("button", { name: "Account Menu", exact: true }).click();
  await page.getByRole("button", { name: "Account Security", exact: true }).click();
  await expect(page).toHaveURL(/\/security$/);
  const sessions = page.getByRole("region", { name: "Active sessions" });
  await expect(sessions.getByText("Microsoft Edge on Windows")).toBeVisible();
  await expect(sessions.getByText("Firefox on Linux")).toBeVisible();
  await expect(sessions.getByText("Unknown device")).toBeVisible();
  await expect(sessions.getByRole("listitem").filter({ hasText: "Microsoft Edge on Windows" })).toContainText("Current session");
  await expect(sessions.locator("time").first()).toHaveAttribute("datetime", "2026-01-01T10:30:00Z");
  await expect(sessions).not.toContainText("Mozilla/5.0");
  await expect(sessions).not.toContainText("Synthetic custom client");
  const changePassword = page.getByRole("button", { name: "Change password", exact: true });
  await changePassword.click();
  const dialog = page.getByRole("dialog", { name: "Change password" });
  const password = dialog.getByLabel("Current password", { exact: true });
  const reveal = dialog.getByRole("button", { name: "Show current password" });
  await expect(password).toHaveAttribute("type", "password");
  await reveal.focus();
  await page.keyboard.press("Space");
  await expect(password).toHaveAttribute("type", "text");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(changePassword).toBeFocused();
  const sound = page.getByRole("switch", { name: "Notification sound" });
  const checked = await sound.getAttribute("aria-checked");
  await sound.focus();
  await page.keyboard.press("Space");
  await expect(sound).toHaveAttribute("aria-checked", checked === "true" ? "false" : "true");
  await expect(page.getByRole("button", { name: "Delete Account", exact: true })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("link", { name: "Back to Dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("safety photo upload can be retried after cancellation without cancelling twice", async ({ page }) => {
  const requests = await fixture(page);
  await page.goto("/swap-details/exchange");
  await page.getByRole("button", { name: "Cancel Exchange", exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("checkbox", { name: "Cancel for safety and send a confidential report" }).check();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWNQTX6tmvyaAUIBACWKBc2Bdg5IAAAAAElFTkSuQmCC", "base64");
  await dialog.getByLabel("Supporting Evidence (Optional)").setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });
  await expect(dialog.getByAltText("Selected supporting evidence preview")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel and Report" }).click();
  await expect(dialog.getByRole("heading", { name: "Exchange cancelled" })).toBeVisible();
  await expect(dialog.getByRole("alert")).toContainText("Synthetic image upload failed");
  await expect(dialog.getByAltText("Selected supporting evidence preview")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Finish Without Image" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Retry Image Upload" }).click();
  await expect(dialog).toBeHidden();
  expect(requests.map(request => request.path)).toEqual([
    "/swaps/exchange/safety-cancellation", "/reports/private-report/evidence", "/reports/private-report/evidence",
  ]);
});

test("administrator reviews private evidence and records one explicit participant decision", async ({ page }) => {
  const decisions: unknown[] = [];
  await page.addInitScript(() => {
    localStorage.setItem("knoxite_token", "synthetic-admin");
    localStorage.setItem("knoxite_user", JSON.stringify({ id: "admin", role: "ADMIN" }));
    localStorage.setItem("theme_admin", "dark");
  });
  await page.route("http://127.0.0.1:5009/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const ok = (json: unknown) => route.fulfill({ json });
    if (path === "/api/profile") return ok({ id: "admin", role: "ADMIN", name: "Synthetic Administrator" });
    if (path === "/api/auth/session-status") return ok({ enabled: false });
    if (path === "/api/admin/reports") return ok([{
      id: "case", reason: "EXCHANGE_SAFETY", status: decisions.length ? "DISMISSED" : "PENDING",
      reporter: { id: "reporter", name: "Synthetic Reporter" }, target: { id: "peer", name: "Synthetic Peer" },
      description: "Private synthetic safety report", safetyCancellation: { outcome: decisions.length ? "INSUFFICIENT_EVIDENCE" : null },
    }]);
    if (path === "/api/admin/reports/case/safety-evidence") return ok({
      messages: [{ id: "message", senderId: "reporter", createdAt: "2026-01-01T00:00:00Z", content: "Private synthetic message" }],
      hasOlder: false, requestMessage: "Synthetic preserved request",
    });
    if (path === "/api/admin/reports/case/safety-decision") {
      decisions.push(route.request().postDataJSON());
      return ok({ message: "Safety decision recorded." });
    }
    return ok([]);
  });
  await page.goto("/admin/assessments?section=reports");
  await page.getByRole("button",{name:/^View report about/}).click();
  await page.getByRole("button", { name: "Inspect exchange evidence" }).click();
  await expect(page.getByText("Private synthetic message", { exact: true })).toBeVisible();
  await expect(page.getByText("Original request · Synthetic preserved request")).toBeVisible();
  await page.getByLabel("Safety finding").selectOption("INSUFFICIENT_EVIDENCE");
  const record = page.getByRole("button", { name: "Record Safety Decision" });
  await expect(record).toBeDisabled();
  await page.getByLabel("Private decision reason").fill("Synthetic evidence did not establish misconduct.");
  await record.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText("Insufficient evidence. Exclude both participants without a finding of misconduct.")).toBeVisible();
  expect(decisions).toEqual([{ outcome: "INSUFFICIENT_EVIDENCE", reason: "Synthetic evidence did not establish misconduct." }]);
});
