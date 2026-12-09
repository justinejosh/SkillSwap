import { test, expect } from "@playwright/test";

test("notification audio uses explicit settings opt-in and plays one tone for a new event", async ({ page }, info) => {
  await page.clock.install({ time: new Date("2026-12-04T03:00:00Z") });
  const events = [{ id: "old", title: "Earlier cancellation", at: "2026-12-04T02:00:00Z",
    kind: "cancelled", description: "Earlier exchange update", href: "/swap-details/old", read: false }];
  await page.addInitScript(() => {
    localStorage.setItem("knoxite_token", "fixture-notice-sound");
    localStorage.setItem("knoxite:onboarding:v1:student", "true");
    const telemetry = { resumed: 0, tones: 0 };
    Object.assign(window, { audioFixture: telemetry, AudioContext: class {
      state = "suspended";
      currentTime = 0;
      destination = {};
      resume() { this.state = "running"; telemetry.resumed++; return Promise.resolve(); }
      close() { return Promise.resolve(); }
      createOscillator() {
        return { frequency: {}, connect: (next: unknown) => next, start: () => { telemetry.tones++; }, stop() {} };
      }
      createGain() {
        return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
      }
    } });
  });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:5174") return route.continue();
    if (url.origin !== "http://127.0.0.1:5009") return route.abort();
    if (url.pathname === "/api/profile") return route.fulfill({ json: { id: "student", role: "USER" } });
    if (url.pathname === "/api/notifications") return route.fulfill({ json: { events } });
    return route.fulfill({ json: [] });
  });
  await page.goto("/security#notification-settings");
  const sound = page.getByRole("switch", { name: "Notification sound" });
  await expect(sound).toHaveAttribute("aria-checked", "false");
  await sound.click();
  await expect(sound).toHaveAttribute("aria-checked", "true");
  const telemetry = () => page.evaluate(() => (window as Window & { audioFixture?: { resumed: number; tones: number } }).audioFixture);
  await expect.poll(telemetry).toEqual({ resumed: 1, tones: 0 });
  await page.screenshot({ path: info.outputPath("notification-sound-settings.png") });
  events.unshift({ id: "new", title: "Swap cancelled", at: "2026-12-04T03:00:00Z", kind: "cancelled",
    description: "Your partner cancelled the exchange.", href: "/swap-details/new", read: false });
  await page.clock.fastForward(10000);
  await expect(page.getByRole("complementary", { name: "New notification" })).toContainText("Swap cancelled");
  await expect.poll(telemetry).toEqual({ resumed: 1, tones: 1 });
  await page.clock.fastForward(20000);
  expect(await telemetry()).toEqual({ resumed: 1, tones: 1 });
});

test("student notifications baseline history, show new events once and persist unread state", async ({ page }, info) => {
  await page.clock.install({ time: new Date("2026-12-04T03:00:00Z") });
  const event = (id: string, title: string, at: string) => ({ id, title, at, kind: "comment", description: "Another student replied to your thread.", href: "/community-forum/thread" });
  const events = [event("old", "Earlier forum reply", "2026-12-04T02:00:00Z")];
  const read = new Set<string>(), dismissed = new Set<string>();
  let polls = 0;
  let summaryReads = 0;
  await page.addInitScript(() => {
    localStorage.setItem("knoxite_token", "fixture-notice-session");
    (localStorage.setItem("knoxite:onboarding:v1:student", "true"));
  });
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:5174") return route.continue();
    if (url.origin !== "http://127.0.0.1:5009") return route.abort();
    if (url.pathname === "/api/profile") return route.fulfill({ json: { id: "student", role: "USER" } });
    if (url.pathname === "/api/notifications") { polls++; return route.fulfill({ json: { events: events.filter(item => !dismissed.has(item.id)).map(item => ({ ...item, read: read.has(item.id) })) } }); }
    if (url.pathname === "/api/notifications/state") {
      const { ids, action } = route.request().postDataJSON();
      for (const id of ids) {
        if (action === "read") read.add(id);
        if (action === "unread") read.delete(id);
        if (action === "dismiss") dismissed.add(id);
      }
      return route.fulfill({ status: 204 });
    }
    if (url.pathname === "/api/chat/summaries") {
      summaryReads++;
      return route.fulfill({ json: { unread: 2, conversations: [{ swapId: "swap", partner: { id: "peer", name: "Synthetic Peer" },
        preview: "Last chat message", at: "2026-12-04T03:00:00Z", unread: 2 }] } });
    }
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
  const menusBefore = { summaryReads, polls };
  const initialViewport = page.viewportSize()!;
  async function checkPanelBounds(panel: ReturnType<typeof page.getByRole>) {
    for (const dark of [false, true]) {
      await page.evaluate(enabled => document.documentElement.classList.toggle("dark", enabled), dark);
      for (const width of [320, 360, 375, 390, 430, 768, 1280]) {
        await page.setViewportSize({ width, height: 600 });
        await expect.poll(() => panel.evaluate(element => {
          const box = element.getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth + 1 && box.top >= 0 && box.bottom <= innerHeight + 1;
        })).toBe(true);
      }
    }
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
    await page.setViewportSize(initialViewport);
  }
  await bell.click();
  const activity = page.getByRole("region", { name: "Notification activity" });
  await expect(activity).toContainText("Earlier forum reply");
  await checkPanelBounds(page.getByRole("dialog", { name: "Notifications", exact: true }));
  await expect(bell).toHaveAccessibleName("Notifications, 2 unread");
  await page.keyboard.press("Escape");
  await expect(bell).toBeFocused();
  const chat = page.getByRole("button", { name: "Messages, 2 unread" });
  await chat.click();
  const conversations = page.getByRole("dialog", { name: "Chats" });
  await expect(conversations.getByRole("link", { name: /Synthetic Peer/ })).toHaveAttribute("href", "/chat?partnerId=peer&swapId=swap");
  await checkPanelBounds(conversations);
  await page.screenshot({ path: info.outputPath("chat-dropdown.png") });
  await conversations.getByRole("searchbox").fill("no-match");
  await expect(conversations).toContainText("No conversations found");
  await page.keyboard.press("Escape");
  await expect(chat).toBeFocused();
  expect({ summaryReads, polls }).toEqual(menusBefore);
  await bell.click();
  await page.screenshot({ path: info.outputPath("notification-dropdown.png") });
  await activity.getByRole("link", { name: "See all notifications" }).click();
  await expect(page).toHaveURL(/section=activity/);
  await expect(page.getByRole("button", { name: "Swap Requests", exact: true })).toBeVisible();
  await expect(activity).toContainText("Earlier forum reply");
  await page.screenshot({ path: info.outputPath("notification-activity.png"), fullPage: true });
  await activity.getByLabel("Actions for Earlier forum reply").click();
  await page.getByRole("menuitem", { name: "Mark as read" }).click();
  await expect.poll(() => read.has("old")).toBe(true);
  await activity.getByRole("button", { name: "Unread", exact: true }).click();
  await expect(activity.getByText("Earlier forum reply", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(popup).toHaveCount(0);
  await activity.getByRole("button", { name: "Unread", exact: true }).click();
  await expect(activity.getByText("Earlier forum reply", { exact: true })).toHaveCount(0);
  await activity.getByLabel("Notification actions").click();
  await page.getByRole("menuitem", { name: "Clear all notifications" }).click();
  events.unshift(event("later", "New after confirmation", "2026-12-04T03:00:10Z"));
  const dismissal = page.waitForResponse(response => response.url().endsWith("/api/notifications/state") && response.request().method() === "PATCH");
  await page.getByRole("dialog", { name: "Clear notifications?" }).getByRole("button", { name: "Clear notifications" }).click();
  await expect.poll(() => [...dismissed].sort()).toEqual(["new", "old"]);
  expect((await dismissal).status()).toBe(204);
  await expect(page.getByRole("dialog", { name: "Clear notifications?" })).toBeHidden();
  const nextFeed = page.waitForResponse(response => response.url().endsWith("/api/notifications"));
  await page.clock.fastForward(10000);
  expect((await nextFeed).ok()).toBe(true);
  await expect(activity).toContainText("New after confirmation");
  await expect(activity).not.toContainText("Earlier forum reply");
});

test("a stale poll overlapping dismissal cannot restore dismissed activity or hide the next unread event", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-04T03:00:00Z") });
  await page.addInitScript(() => {
    localStorage.setItem("knoxite_token", "fixture-ordered-notifications");
    localStorage.setItem("knoxite:onboarding:v1:student", "true");
  });
  const old = { id: "old", kind: "comment", title: "Earlier activity", description: "Synthetic reply",
    at: "2026-12-04T02:00:00Z", href: "/community-forum/thread", read: false };
  const later = { ...old, id: "later", title: "Activity during confirmation" };
  let releasePoll!: () => void, releasePatch!: () => void;
  const pollGate = new Promise<void>(resolve => { releasePoll = resolve; });
  const patchGate = new Promise<void>(resolve => { releasePatch = resolve; });
  let polls = 0, patchStarted = false, dismissed = false, rejectMutation = true;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/profile") return route.fulfill({ json: { id: "student", role: "USER" } });
    if (path === "/api/notifications/state") {
      expect(route.request().postDataJSON()).toEqual({ action: "dismiss", ids: ["old"] });
      if (rejectMutation) return route.fulfill({ status: 503, json: { error: "Synthetic dismissal unavailable" } });
      patchStarted = true;
      await patchGate;
      dismissed = true;
      return route.fulfill({ status: 204 });
    }
    if (path === "/api/notifications") {
      polls++;
      if (polls === 2) {
        await pollGate;
        return route.fulfill({ json: { events: [old] } });
      }
      return route.fulfill({ json: { events: dismissed ? [later] : [old] } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/notification?section=activity");
  const activity = page.getByRole("region", { name: "Notification activity" });
  await expect(activity).toContainText("Earlier activity");
  await activity.getByLabel("Notification actions").click();
  await page.getByRole("menuitem", { name: "Clear all notifications" }).click();
  const dialog = page.getByRole("dialog", { name: "Clear notifications?" });
  await dialog.getByRole("button", { name: "Clear notifications", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Synthetic dismissal unavailable");
  expect(dismissed).toBe(false);
  await expect(page.getByRole("region", { name: "Notification activity", includeHidden: true })).toContainText("Earlier activity");
  rejectMutation = false;
  await dialog.getByRole("button", { name: "Clear notifications", exact: true }).click();
  await expect.poll(() => patchStarted).toBe(true);
  await page.clock.fastForward(10000);
  await expect.poll(() => polls).toBe(2);
  releasePatch();
  await expect(dialog).toBeHidden();
  await expect(activity).not.toContainText("Earlier activity");
  const staleFinished = page.waitForEvent("requestfinished", request => request.url().endsWith("/api/notifications"));
  releasePoll();
  await staleFinished;
  const nextFeed = page.waitForResponse(response => response.url().endsWith("/api/notifications"));
  await page.clock.fastForward(10000);
  expect((await nextFeed).ok()).toBe(true);
  await expect(activity).toContainText("Activity during confirmation");
  await expect(activity).not.toContainText("Earlier activity");
  await activity.getByRole("button", { name: "Unread", exact: true }).click();
  await expect(activity).toContainText("Activity during confirmation");
  expect(polls).toBe(3);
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
  await expect(guide).toContainText("Your partner accepted your request.");
  await expect(guide.getByRole("link", { name: "View Agreement" })).toHaveAttribute("href", "/swap-agreement/exchange");
  await guide.getByRole("button", { name: "Later" }).press("Enter");
  await expect(guide).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Active Swaps" })).toBeVisible();
  await expect(guide).toHaveCount(0);
});

for (const theme of ["light", "dark"]) test(`notification actions use a stable overlay in ${theme}`, async ({ page }, info) => {
  await page.addInitScript(theme => {
    localStorage.setItem("knoxite_token", "fixture-notice-menu");
    localStorage.setItem("theme_student", theme);
    localStorage.setItem("knoxite:onboarding:v1:student", "true");
  }, theme);
  let reject = true;
  const actions: unknown[] = [];
  const events = Array.from({ length: 8 }, (_, index) => ({
    id: "notice-" + index, kind: index === 0 ? "message" : "comment", at: new Date().toISOString(), title: index === 0 ? "Synthetic exchange update" : "Synthetic event " + index,
    description: "Review the session plan and confirm the timing with your partner.", read: false,
    href: index === 0 ? "/chat?partnerId=peer&swapId=exchange" : "/community-forum/thread",
    ...(index === 0 && { swapId: "exchange", floatingChat: true }),
  }));
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/profile") return route.fulfill({ json: { id: "student", name: "Synthetic Student", role: "USER" } });
    if (path === "/api/notifications") return route.fulfill({ json: { events } });
    if (path === "/api/notifications/state") {
      const mutation = route.request().postDataJSON();
      actions.push(mutation);
      if (reject) return route.fulfill({ status: 503, json: { error: "Synthetic update failed. Try again." } });
      const index = events.findIndex(event => event.id === mutation.ids[0]);
      if (mutation.action === "dismiss") events.splice(index, 1);
      else events[index].read = mutation.action === "read";
      return route.fulfill({ status: 204 });
    }
    if (path === "/api/chat/summaries") {
      const unread = events.some(event => event.id === "notice-0" && !event.read) ? 1 : 0;
      return route.fulfill({ json: { unread, conversations: [{ swapId: "exchange", partner: { id: "peer", name: "Synthetic Peer" }, unread }] } });
    }
    if (path === "/api/swaps") return route.fulfill({ json: [{
      id: "exchange", status: "CONFIRMED", integrityVerified: true, requesterId: "student", receiverId: "peer",
      receiver: { id: "peer", name: "Synthetic Peer" }, offeredSkill: { name: "Python" }, wantedSkill: { name: "SQL" },
    }] });
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard");
  const bell = page.getByRole("button", { name: /^Notifications/ });
  const messages = page.getByRole("button", { name: /^Messages/ });
  await expect(bell).toHaveAccessibleName("Notifications, 8 unread");
  const rowAction = page.getByRole("button", { name: "Actions for Synthetic exchange update" });
  const laterAction = page.getByRole("button", { name: "Actions for Synthetic event 4" });
  const menu = page.getByRole("menu", { name: "Actions for Synthetic exchange update" });
  await bell.click();
  const activity = page.getByRole("region", { name: "Notification activity" });
  const list = activity.getByRole("list", { name: "Activity list" });
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 640 });
    const title = activity.getByRole("link", { name: /Synthetic exchange update/ });
    const bounds = () => title.evaluate(node => {
      const row = node.parentElement!;
      return [row.offsetWidth, row.offsetHeight, node.offsetWidth];
    });
    const initial = await bounds();
    await rowAction.focus();
    await page.keyboard.press("Enter");
    await expect(menu.getByRole("menuitem", { name: "Mark as read" })).toBeVisible();
    expect(await bounds()).toEqual(initial);
    const box = (await menu.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(641);
    if (width === 320 || width === 1280) await page.screenshot({ path: info.outputPath(`notification-menu-${theme}-${width}.png`), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(rowAction).toBeFocused();
  }
  await laterAction.scrollIntoViewIfNeeded();
  const scroll = await list.evaluate(node => node.scrollTop);
  await laterAction.click();
  await expect(page.getByRole("menu", { name: "Actions for Synthetic event 4" })).toBeVisible();
  expect(await list.evaluate(node => node.scrollTop)).toBe(scroll);
  await expect(menu).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(laterAction).toBeFocused();

  await rowAction.click();
  await menu.getByRole("menuitem", { name: "Mark as read" }).click();
  await expect(menu).toHaveCount(0);
  await expect(activity.getByRole("alert")).toHaveText("Synthetic update failed. Try again.");
  await expect(bell).toHaveAccessibleName("Notifications, 8 unread");
  reject = false;
  await rowAction.click();
  await menu.getByRole("menuitem", { name: "Mark as read" }).click();
  await expect(menu).toHaveCount(0);
  await expect(bell).toHaveAccessibleName("Notifications, 7 unread");
  await expect(messages).toHaveAccessibleName("Messages");
  await rowAction.click();
  await menu.getByRole("menuitem", { name: "Mark as unread" }).click();
  await expect(menu).toHaveCount(0);
  await expect(bell).toHaveAccessibleName("Notifications, 8 unread");
  await expect(messages).toHaveAccessibleName("Messages, 1 unread");
  await activity.getByRole("button", { name: "Unread", exact: true }).click();
  await activity.getByRole("link", { name: /Synthetic exchange update/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: "Open full conversation" })).toHaveAttribute("href", "/chat?partnerId=peer&swapId=exchange");
  await page.getByRole("button", { name: "Close chat" }).click();
  await bell.click();
  await activity.getByRole("button", { name: "Unread", exact: true }).click();
  await rowAction.click();
  await menu.getByRole("menuitem", { name: "Remove notification" }).click();
  await expect(menu).toHaveCount(0);
  await expect(bell).toHaveAccessibleName("Notifications, 7 unread");
  await expect(rowAction).toHaveCount(0);
  await expect(activity.getByRole("button", { name: "Unread", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(actions).toEqual(["read", "read", "unread", "dismiss"].map(action => ({ ids: ["notice-0"], action })));
  await activity.getByRole("button", { name: "Notification actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Notification settings" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(activity.getByRole("button", { name: "Notification actions" })).toBeFocused();
  await activity.getByRole("link", { name: "See all notifications" }).click();
  await expect(page).toHaveURL(/\/notification\?section=activity$/);
  await expect(rowAction).toHaveCount(0);
  await laterAction.click();
  await expect(page.getByRole("menu", { name: "Actions for Synthetic event 4" })).toBeVisible();
  await page.getByRole("heading", { name: "Activity", exact: true }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
});
