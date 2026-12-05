import { test, expect } from "@playwright/test";

test("student notifications baseline history, show new events once and persist unread state", async ({ page }, info) => {
  await page.clock.install({ time: new Date("2026-12-04T03:00:00Z") });
  const event = (id: string, title: string, at: string) => ({ id, title, at, kind: "comment", description: "Another student replied to your thread.", href: "/community-forum/thread" });
  const events = [event("old", "Earlier forum reply", "2026-12-04T02:00:00Z")];
  let polls = 0;
  await page.addInitScript(() => {
    localStorage.setItem("knoxite_token", "fixture-notice-session");
    (localStorage.setItem("knoxite:onboarding:v1:student", "true"));
  });
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:5174") return route.continue();
    if (url.origin !== "http://127.0.0.1:5009") return route.abort();
    if (url.pathname === "/api/profile") return route.fulfill({ json: { id: "student", role: "USER" } });
    if (url.pathname === "/api/notifications") { polls++; return route.fulfill({ json: { events } }); }
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard");
  const bell = page.getByRole("button", { name: /Notifications/ });
  await expect(bell).toHaveAccessibleName("Notifications, 1 unread");
  const popup = page.getByRole("complementary", { name: "New notification" });
  await expect(popup).toHaveCount(0);
  events.unshift(event("new", "New forum reply", "2026-12-04T03:00:00Z"));
  await page.clock.fastForward(10000);
  await expect(popup).toContainText("New forum reply");
  await expect(popup.getByRole("link")).toHaveAttribute("href", "/community-forum/thread");
  await page.screenshot({ path: info.outputPath("new-notification.png") });
  await popup.getByRole("button", { name: "Dismiss notification" }).click();
  const previous = polls;
  await page.clock.fastForward(10000);
  await expect.poll(() => polls).toBeGreaterThan(previous);
  await expect(popup).toHaveCount(0);
  await expect(bell).toHaveAccessibleName("Notifications, 2 unread");
  await bell.click();
  await expect(page.getByRole("region", { name: "Recent activity" })).toContainText("Earlier forum reply");
  await expect(page.getByRole("button", { name: "Notification sound" })).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(popup).toHaveCount(0);
  expect(await page.evaluate(() => Number(localStorage.getItem("knoxite-notifications:student:read")))).toBeGreaterThan(0);
});

test("an accepted request guides only its requester to the pending agreement and honors Later", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("knoxite_token", "fixture-guide-session");
    (localStorage.setItem("knoxite:onboarding:v1:student", "true"));
  });
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:5174") return route.continue();
    if (url.origin !== "http://127.0.0.1:5009") return route.abort();
    if (url.pathname === "/api/profile") return route.fulfill({ json: { id: "student", name: "Synthetic Student", role: "USER" } });
    if (url.pathname === "/api/notifications") return route.fulfill({ json: { events: [{
      id: "accepted:request", kind: "accepted", title: "Swap request accepted", description: "Review the agreement.", at: "2026-12-04T03:00:00Z",
      swapId: "exchange", href: "/swap-agreement/exchange",
    }] } });
    if (url.pathname === "/api/swaps") return route.fulfill({ json: [{
      id: "exchange", requesterId: "student", receiverId: "peer", status: "PENDING_AGREEMENT",
      receiver: { id: "peer", name: "Synthetic Peer" }, requester: { id: "student", name: "Synthetic Student" },
      offeredSkill: { name: "Python Programming Fundamentals" }, wantedSkill: { name: "Java Programming Fundamentals" },
    }] });
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard");
  const guide = page.getByRole("complementary", { name: "Exchange next step" });
  await expect(guide).toContainText("Your swap request was accepted.");
  await expect(guide.getByRole("link", { name: "View Agreement" })).toHaveAttribute("href", "/swap-agreement/exchange");
  await guide.getByRole("button", { name: "Later" }).press("Enter");
  await expect(guide).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Active Swaps" })).toBeVisible();
  await expect(guide).toHaveCount(0);
});
