import { test, expect, type Page } from "@playwright/test";

async function fixture(page: Page, current = "a") {
  const a = { id: "a", name: "Synthetic Alice", role: "USER" };
  const b = { id: "b", name: "Synthetic Bob", role: "USER" };
  const me = current === "a" ? a : b;
  const partner = current === "a" ? b : a;
  const at = "2026-12-06T06:00:00Z";
  const review = { id: "submitted", isValidated: true, rating: 4, comment: "Synthetic review feedback", createdAt: at };
  const state = { own: false, theirs: false, status: "CONFIRMED", denied: false, sends: 0, receipts: [] as string[],
    dashboardCases: false, activeStatus: "CONFIRMED", conversationReads: [] as (string | null)[] };
  const agreement = {
    id: "review", integrityVerified: true, agreementVersion: 2,
    requesterId: a.id, receiverId: b.id, requester: a, receiver: b, me, partner,
    offeredSkill: { name: "Python" }, wantedSkill: { name: "JavaScript" },
    sessions: 1, requesterSessions: 1, receiverSessions: 1,
    requesterApprovedAt: at, receiverApprovedAt: at,
    sessionConfirmations: [a, b].map(person => ({ participantId: person.id, sessionNumber: 1, confirmedAt: at, actualCompletedAt: at })),
  };
  const conversation = (id: string, status: string, receiver = b) =>
    ({ ...agreement, id, status, receiverId: receiver.id, receiver });

  await page.addInitScript(person => {
    localStorage.setItem("knoxite_token", "synthetic-exchange-ui-token");
    localStorage.setItem("knoxite_user", JSON.stringify(person));
    localStorage.setItem("knoxite:onboarding:v1:" + person.id, "true");
  }, me);
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:5174") return route.continue();
    if (url.origin !== "http://127.0.0.1:5009") return route.abort();
    const path = url.pathname;
    if (path === "/api/profile") return route.fulfill({ json: me });
    if (path === "/api/auth/session-status") return route.fulfill({ json: { enabled: false } });
    if (path === "/api/swaps/review") return route.fulfill({ json: {
      ...agreement, status: state.status, canReview: !state.own && state.status === "CONFIRMED",
      reviewSummary: { myReview: state.own ? review : null, partnerSubmitted: state.theirs },
    } });
    if (path === "/api/reputation/submit") {
      expect(route.request().postDataJSON()).toEqual({ swapId: "review", partnerId: partner.id, rating: 4, comment: review.comment });
      state.own = true;
      if (state.theirs) state.status = "COMPLETED";
      return route.fulfill({ json: review });
    }
    if (path === "/api/swap-requests") return route.fulfill({ json: [
      { ...agreement, id: "incoming", requester: b, requesterId: b.id, receiver: a, receiverId: a.id, status: "PENDING" },
      { ...agreement, id: "outgoing", status: "PENDING" },
      { ...agreement, id: "previous", status: "ACCEPTED", message: "Original synthetic request",
        linkedSwap: { id: "finished", status: "COMPLETED" } },
    ] });
    if (path === "/api/swaps") return route.fulfill({ json: [
      conversation("active", state.activeStatus), conversation("finished", "COMPLETED"),
      conversation("cancelled", "CANCELLED", { ...b, name: "Deleted Student" }),
      ...(state.dashboardCases ? [
        { ...conversation("pending", "PENDING_AGREEMENT", { ...b, name: "Synthetic Pending Partner" }), requesterApprovedAt: null, receiverApprovedAt: null },
        { ...conversation("unverified", "CONFIRMED", { ...b, name: "Synthetic Unverified Partner" }), integrityVerified: false },
      ] : []),
    ] });
    if (path === "/api/chat/conversation/b/receipt") {
      const { seen, throughMessageId } = route.request().postDataJSON();
      if (seen) state.receipts.push(throughMessageId);
      return route.fulfill({ status: 204 });
    }
    if (path === "/api/chat/conversation/b") {
      if (state.denied) return route.fulfill({ status: 403, json: { error: "Forbidden" } });
      const id = url.searchParams.get("swapId");
      state.conversationReads.push(id);
      return route.fulfill({ json: [{
        id: id + "-message", senderId: partner.id, content: "Message from " + id,
        createdAt: at, deliveredAt: null, seenAt: null,
      }] });
    }
    if (path === "/api/chat/send") {
      state.sends++;
      const body = route.request().postDataJSON();
      if (state.sends === 1) return route.fulfill({ status: 422, json: { error: "Please revise your message to remove abusive or vulgar language." } });
      return route.fulfill({ json: { id: "clean", senderId: me.id, content: body.content, createdAt: at } });
    }
    if (path === "/api/notifications") return route.fulfill({ json: {
      events: ["active", "finished", "cancelled"].map(id => ({
        id: "notice-" + id, swapId: id, kind: "message", at, title: "New message from " + (id === "cancelled" ? "Deleted Student" : "Synthetic Bob"),
        description: "View " + id + " conversation", href: "/chat?partnerId=b&swapId=" + id,
        read: state.receipts.includes(id + "-message"),
      })),
    } });
    if (path === "/api/chat/summaries") return route.fulfill({ json: { unread: 0, conversations: [] } });
    return route.fulfill({ json: [] });
  });
  return state;
}

test("Dashboard Open Chat follows the exact approved exchange and respects stale states", async ({ page }, info) => {
  const state = await fixture(page);
  state.dashboardCases = true;
  await page.goto("/dashboard");
  const active = page.getByRole("article", { name: "Exchange with Synthetic Bob", exact: true });
  const track = active.getByRole("link", { name: "Track Exchange" });
  await expect(track).toHaveAttribute("href", "/swap-details/active");
  for (const theme of ["light", "dark"]) {
    await page.evaluate(theme => {
      localStorage.setItem("theme_a", theme);
      window.dispatchEvent(new Event("knoxite-theme-changed"));
    }, theme);
    await expect(page.locator("html")).toHaveCSS("color-scheme", theme);
    await active.screenshot({ path: info.outputPath(`dashboard-chat-${theme}.png`), animations: "disabled" });
  }
  const shortcut = active.getByRole("link", { name: "Open Chat", exact: true });
  await expect(shortcut).toHaveAttribute("href", "/chat?partnerId=b&swapId=active");
  const pending = page.getByRole("article", { name: "Exchange with Synthetic Pending Partner" });
  await expect(pending.getByRole("link", { name: "View Agreement" })).toHaveAttribute("href", "/swap-agreement/pending");
  await expect(pending.getByRole("link", { name: "Open Chat" })).toHaveCount(0);
  await expect(page.getByRole("article", { name: "Exchange with Synthetic Unverified Partner" }).getByRole("link", { name: "Open Chat" })).toHaveCount(0);
  await expect(page.getByRole("article", { name: "Exchange with Deleted Student" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open Chat", exact: true })).toHaveCount(1);
  expect((await shortcut.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await track.boundingBox())!.y).toBe((await shortcut.boundingBox())!.y);
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: viewport.height });
  expect((await shortcut.boundingBox())!.y).toBeGreaterThan((await track.boundingBox())!.y);
  await page.setViewportSize(viewport);
  await track.focus();
  await page.keyboard.press("Tab");
  await expect(shortcut).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Message from active", { exact: true })).toBeVisible();
  await expect(page.getByText("Message from finished", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toBeVisible();
  expect([...new Set(state.conversationReads)]).toEqual(["active"]);
  expect(state.sends).toBe(0);

  await page.getByRole("button", { name: "Close chat" }).click();
  await expect(shortcut).toBeVisible();
  state.activeStatus = "COMPLETED";
  await shortcut.click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("This ongoing exchange conversation is unavailable.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send message" })).toHaveCount(0);
  await page.getByRole("link", { name: "Open full conversation" }).click();
  await expect(page.getByText("Message from active", { exact: true })).toBeVisible();
  await expect(page.getByText("Conversation closed", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send message" })).toHaveCount(0);
  expect(state.sends).toBe(0);
});

for (const current of ["a", "b"]) {
  test(`review result is consistent when student ${current} reviews ${current === "a" ? "first" : "second"}`, async ({ page }, info) => {
    const state = await fixture(page, current);
    if (current === "b") state.theirs = true;
    await page.clock.install();
    await page.goto("/reputation?swapId=review");
    await expect(page.getByRole("heading", { name: "Rate Your Swap Partner" })).toBeVisible();
    await expect(page.getByText("All sessions confirmed", { exact: true })).toBeVisible();
    await page.getByRole("radio", { name: "4 out of 5 stars" }).focus();
    await page.keyboard.press("Space");
    await page.getByLabel(/Comment/).fill("Synthetic review feedback");
    await page.screenshot({ path: info.outputPath("review-ready.png"), fullPage: true });
    await page.getByRole("button", { name: "Submit Review" }).click();
    if (current === "a") {
      await expect(page.getByRole("heading", { name: "Your Review", exact: true })).toBeVisible();
      await expect(page.getByText(/Waiting for your partner's review/)).toBeVisible();
      await expect(page.getByText("1/2", { exact: true })).toBeVisible();
      await page.screenshot({ path: info.outputPath("review-waiting.png"), fullPage: true });
      state.theirs = true;
      state.status = "COMPLETED";
      await page.clock.fastForward(10000);
    }
    const completed = page.getByRole("heading", { name: "Exchange Completed", exact: true });
    await expect(completed).toBeVisible();
    await expect(page.getByText("2/2", { exact: true })).toBeVisible();
    await expect(page.getByText("1/1", { exact: true })).toBeVisible();
    await expect(page.getByText("Rating you submitted")).toBeVisible();
    await expect(page.getByText("Synthetic review feedback")).toBeVisible();
    for (const dark of [false, true]) {
      await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(`completed-${dark ? "dark" : "light"}.png`), fullPage: true, animations: "disabled" });
    }
    await page.reload();
    await expect(completed).toBeVisible();
    await page.getByRole("link", { name: "View Exchange" }).click();
    await expect(page.getByRole("heading", { name: "Swap Tracking" })).toBeVisible();
    await page.getByText("Recorded confirmations (2)").click();
    await expect(page.getByText("Session confirmed by both students", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "View Agreement" }).click();
    await expect(page.getByRole("heading", { name: "Participant approvals" })).toBeVisible();
    await page.goto("/reputation?swapId=review");
    await page.getByRole("link", { name: "View Agreement" }).click();
    await expect(page).toHaveURL(/\/swap-agreement\/review$/);
    await page.goto("/reputation?swapId=review");
    await page.getByRole("link", { name: "Back to Dashboard" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });
}

test("message links open the exact past exchange and sync only the acknowledged notification", async ({ page }, info) => {
  const state = await fixture(page);
  await page.goto("/notification?section=activity");
  const activity = page.getByRole("region", { name: "Notification activity" });
  await expect(activity.getByRole("link", { name: /View finished conversation/ })).toBeVisible();
  for (const dark of [false, true]) {
    await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
    await page.screenshot({ path: info.outputPath(`notification-${dark ? "dark" : "light"}.png`), fullPage: true, animations: "disabled" });
  }
  await activity.getByRole("link", { name: /View finished conversation/ }).click();
  await expect(page.getByText("Message from finished", { exact: true })).toBeVisible();
  await expect(page.getByText("Conversation closed")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send message" })).toHaveCount(0);
  await expect(page.getByText("Message from active", { exact: true })).toHaveCount(0);
  await expect.poll(() => state.receipts).toEqual(["finished-message"]);
  for (const dark of [false, true]) {
    await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
    await page.screenshot({ path: info.outputPath(`past-chat-${dark ? "dark" : "light"}.png`), fullPage: true, animations: "disabled" });
  }
  await page.goto("/notification?section=activity");
  await activity.getByRole("button", { name: "Unread", exact: true }).click();
  await expect(activity.getByRole("link", { name: /View finished conversation/ })).toHaveCount(0);
  await expect(activity.getByRole("link", { name: /View active conversation/ })).toBeVisible();
  await activity.getByRole("link", { name: /New message from Deleted Student/ }).click();
  await expect(page.getByText("Message from cancelled", { exact: true })).toBeVisible();
  await expect(page.getByText("Conversation closed")).toBeVisible();
  await page.getByRole("button", { name: "View Exchange" }).click();
  await expect(page).toHaveURL(/\/swap-details\/cancelled$/);

  await page.goto("/chat?partnerId=b&swapId=missing");
  await expect(page.getByRole("heading", { name: "Conversation unavailable" })).toBeVisible();
  await expect(page.getByText("Message from active")).toHaveCount(0);
  state.denied = true;
  await page.goto("/chat?partnerId=b&swapId=active");
  await expect(page.getByText("Conversation unavailable", { exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toHaveCount(0);
});

test("a rejected Filipino chat message keeps its draft and can be corrected", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/chat?partnerId=b&swapId=active");
  const message = page.getByRole("textbox", { name: "Message", exact: true });
  const send = page.getByRole("button", { name: "Send message" });
  await message.fill("that was t.a.n.g.4");
  await send.click();
  await expect(page.getByRole("alert")).toContainText("Message not sent");
  await expect(page.getByRole("alert")).toContainText("Please revise your message");
  await expect(message).toHaveAttribute("aria-invalid", "true");
  await expect(message).toHaveValue("that was t.a.n.g.4");
  await expect(page.getByRole("region", { name: "Conversation messages" }).getByText("that was t.a.n.g.4", { exact: true })).toHaveCount(0);
  await message.fill("Gagawa ako ng class assignment.");
  await send.click();
  await expect(page.getByText("Gagawa ako ng class assignment.")).toBeVisible();
  await expect(message).toHaveValue("");
  await expect(message).not.toHaveAttribute("aria-invalid", "true");
  expect(state.sends).toBe(2);
});

test("agreement and tracking skeletons retain the actual header and content widths", async ({ page }, info) => {
  await fixture(page);
  for (const view of [
    { path: "swap-agreement", label: "Loading swap agreement...", layout: "saved-agreement", title: "Skill Swap Agreement" },
    { path: "swap-details", label: "Loading exchange...", layout: "exchange", title: "Swap Tracking" },
    { path: "reputation", label: "Loading your review status...", layout: "review", title: "Rate Your Swap Partner" },
  ]) {
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    const matcher = "**/api/swaps/review";
    await page.route(matcher, async route => { await hold; await route.fallback(); });
    try {
      await page.goto(view.path === "reputation" ? "/reputation?swapId=review" :
        `/${view.path}/review${view.path === "swap-agreement" ? "?view=saved" : ""}`);
      const status = page.getByRole("status", { name: view.label, exact: true });
      await expect(status).toHaveAttribute("data-loading-layout", view.layout);
      await expect(status.locator('[data-slot="skeleton"]').first()).toBeVisible();
      const header = page.locator("header");
      const before = (await header.boundingBox())!;
      for (const dark of [false, true]) {
        await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${view.path}-loading-${dark ? "dark" : "light"}.png`),
          fullPage: true, animations: "disabled" });
      }
      release();
      await expect(status).toHaveCount(0);
      await expect(page.getByRole("heading", { name: view.title, exact: true })).toBeVisible();
      const after = (await header.boundingBox())!;
      expect(Math.abs(before.x - after.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(before.width - after.width)).toBeLessThanOrEqual(1);
      for (const dark of [false, true]) {
        await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
        await page.screenshot({ path: info.outputPath(`${view.path}-loaded-${dark ? "dark" : "light"}.png`),
          fullPage: true, animations: "disabled" });
      }
    } finally {
      release();
      await page.unroute(matcher);
    }
  }
});


test("swap request history keeps the original exchange and short inbox panels keep their footer visible", async ({ page }, info) => {
  await fixture(page);
  await page.goto("/notification");
  await expect(page.getByRole("tab", { name: "Incoming (1)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept Proposal" })).toBeVisible();
  await page.getByRole("tab", { name: "Sent (1)" }).click();
  await expect(page.getByText("Outgoing request", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "History (1)" }).click();
  await expect(page.getByText("Original synthetic request")).toBeVisible();
  await expect(page.getByRole("button", { name: "View Agreement" })).toBeVisible();
  await expect(page.getByRole("button", { name: "View Exchange" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Track Swap" })).toHaveCount(0);
  for (const dark of [false, true]) {
    await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
    await page.screenshot({ path: info.outputPath(`request-history-${dark ? "dark" : "light"}.png`), fullPage: true, animations: "disabled" });
  }
  await page.getByRole("button", { name: "View Exchange" }).click();
  await expect(page).toHaveURL(/\/swap-details\/finished$/);

  const projectWidth = page.viewportSize()!.width;
  await page.setViewportSize({ width: projectWidth === 1280 ? 800 : 320, height: 425 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: /^Notifications/ }).click();
  const footer = page.getByRole("link", { name: "See all notifications" });
  await expect(footer).toBeInViewport();
  await expect(page.getByRole("list", { name: "Activity list" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("compact-notifications.png"), fullPage: false });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Messages/ }).click();
  const chats = page.getByRole("link", { name: "See all chats" });
  await expect(chats).toBeInViewport();
  await chats.click();
  await expect(page.getByRole("button", { name: "Past Exchanges" })).toBeVisible();
});
test("review-ready exchanges offer a rating and an independent confidential safety action", async ({ page }, info) => {
  await fixture(page);
  let ordinaryCalls = 0;
  await page.route("**/api/swaps/cancel/swap/review", route => {
    ordinaryCalls++;
    return route.fulfill({ status: 409, json: { error: "All sessions are confirmed." } });
  });
  await page.goto("/swap-details/review");
  await expect(page.getByRole("button", { name: "Rate Your Swap Partner" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel Exchange", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Report a safety concern" }).click();
  const safety = page.getByRole("alertdialog", { name: "Report a safety concern" });
  await expect(safety).toBeVisible();
  await expect(safety.getByRole("button", { name: /^Cancel and Report/ })).toBeEnabled();
  await expect(safety.getByLabel(/What happened/)).toBeEditable();
  await page.screenshot({ path: info.outputPath("review-safety.png"), animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Report a safety concern" })).toBeFocused();
  expect(ordinaryCalls).toBe(0);
});
