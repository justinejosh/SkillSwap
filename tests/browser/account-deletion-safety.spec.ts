import { test, expect, type Page } from "@playwright/test";

async function fixture(page: Page, method: "password" | "google" | "off" = "password") {
  const requests: { path: string; body: unknown }[] = [];
  const student = { id: "student", name: "Synthetic Student", email: "student@school.invalid", role: "USER",
    offeredSkills: [], wantedSkills: [], metrics: { uniqueRatingPartners: 0, ratingCount: 0, averageRating: null, completedSwaps: null } };
  let cancelled = false;
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("account-fixture")) {
      localStorage.setItem("knoxite_token", "synthetic-student-token");
      localStorage.setItem("knoxite_user", JSON.stringify({ id: "student", role: "USER" }));
      sessionStorage.setItem("account-fixture", "1");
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
    if (methodName === "POST") requests.push({ path, body: route.request().postDataJSON() });
    if (path === "/profile" || path === "/profile/") return route.fulfill({ json: student });
    if (path === "/academic-options") return route.fulfill({ json: { programs: [], yearLevels: [] } });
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
  await page.goto("/profile");
  await page.getByRole("button", { name: "Delete Account", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Permanently delete your account?" });
  const submit = dialog.getByRole("button", { name: "Permanently Delete Account" });
  await expect(submit).toBeDisabled();
  await dialog.getByLabel("Type DELETE to confirm").fill("DELETE");
  await dialog.getByLabel("Current password").fill("wrong");
  await submit.click();
  await expect(dialog.getByRole("alert")).toHaveText("Current password is incorrect.");
  await expect(page).toHaveURL(/\/profile$/);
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
  await page.goto("/profile");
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
