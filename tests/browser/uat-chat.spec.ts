import { test, expect, type Page } from "@playwright/test";

test.use({ timezoneId: "America/Los_Angeles" });

type FixtureMessage = { id: string; senderId: string; content: string; createdAt: string; deliveredAt?: string | null; seenAt?: string | null };

async function chat(page: Page, receiptFields = false, seed?: FixtureMessage[], path = "/chat?partnerId=peer&swapId=exchange", extraConversations = false) {
  const messages = seed ?? Array.from({ length: 32 }, (_, i): FixtureMessage => ({
    id: "m" + i, senderId: "peer", content: "Synthetic message " + i,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
    ...(receiptFields ? { deliveredAt: null, seenAt: null } : {}),
  }));
  const posts: string[] = [];
  const receipts: Array<{ swapId: string; throughMessageId: string; seen: boolean }> = [];
  let reject = true;
  await page.addInitScript(() => {
    localStorage.setItem("knoxite_token", "fixture-session");
    localStorage.setItem("knoxite_user", JSON.stringify({ id: "student", role: "USER" }));
  });
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:5174") return route.continue();
    if (url.origin !== "http://127.0.0.1:5009") return route.abort();
    if (url.pathname === "/api/profile") return route.fulfill({ json: { id: "student", role: "USER" } });
    if (url.pathname === "/api/swaps") {
      const initial = {
        id: "exchange", status: "CONFIRMED", integrityVerified: true, requesterId: "student", receiverId: "peer",
        receiver: { id: "peer", name: "Synthetic Peer With A Long Responsive Name" },
        offeredSkill: { name: "Python Programming Fundamentals" }, wantedSkill: { name: "Java Programming Fundamentals" },
      };
      return route.fulfill({ json: extraConversations ? [initial, ...["Ada", "Ben"].map(name => ({
        ...initial, id: name, receiverId: name, receiver: { id: name, name: "Synthetic " + name },
      }))] : [initial] });
    }
    if (url.pathname === "/api/chat/conversation/peer") return route.fulfill({ json: messages });
    if (url.pathname === "/api/chat/conversation/peer/receipt") {
      receipts.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    }
    if (url.pathname === "/api/chat/send") {
      const { content } = route.request().postDataJSON();
      posts.push(content);
      if (reject) { reject = false; return route.fulfill({ status: 422, json: { error: "Revise the message and try again." } }); }
      return route.fulfill({ status: 201, json: { id: "sent", content, senderId: "student", createdAt: new Date().toISOString() } });
    }
    if (url.pathname === "/api/chat/summaries") return route.fulfill({ json: { conversations: [], unread: 0 } });
    if (url.pathname === "/api/notifications") return route.fulfill({ json: { events: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto(path);
  return { messages, posts, receipts, log: page.getByRole("region", { name: "Conversation messages" }), input: page.getByRole("textbox", { name: "Message", exact: true }) };
}

test("Chat uses the verified account and can return to the preceding page", async ({ page }) => {
  await chat(page, false, undefined, "/dashboard?source=fixture");
  await expect(page.getByRole("button", { name: "Messages", exact: true })).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem("knoxite_user", JSON.stringify({ id: "stale-student", role: "USER" }));
  });
  await page.getByRole("button", { name: "Messages", exact: true }).click();
  await page.getByRole("link", { name: "See all chats" }).click();
  await expect(page.getByRole("button", { name: /Synthetic Peer With A Long Responsive Name/ })).toBeVisible();
  await page.getByRole("button", { name: "Return", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\?source=fixture$/);
  await page.goForward();
  await expect(page.getByRole("button", { name: /Synthetic Peer With A Long Responsive Name/ })).toBeVisible();
});

test("Chat returns to the filtered conversation list on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  const { input } = await chat(page, false, undefined, "/chat");
  const search = page.getByRole("searchbox", { name: "Search conversations" });
  await search.fill("Python Programming");
  const conversation = page.getByRole("button", { name: /Synthetic Peer With A Long Responsive Name/ });
  await conversation.click();
  await expect(input).toBeVisible();
  await input.fill("Synthetic unsent draft");
  await page.getByRole("button", { name: "Return", exact: true }).click();
  await expect(search).toHaveValue("Python Programming");
  await page.goForward();
  await expect(input).toHaveValue("Synthetic unsent draft");
  await page.goBack();
  await expect(search).toHaveValue("Python Programming");
});

for (const origin of ["dashboard", "notification"] as const) test(`Chat switches conversations and returns to ${origin}`, async ({ page }, info) => {
  const mobile = info.project.name === "mobile";
  const previous = origin === "dashboard" ? "/dashboard?source=fixture" : "/notification?section=activity";
  const { input } = await chat(page, false, [], previous, true);
  if (origin === "dashboard") {
    await page.getByRole("button", { name: "Messages", exact: true }).click();
    await page.getByRole("link", { name: "See all chats" }).click();
  } else {
    await page.route("**/api/notifications", route => route.fulfill({ json: { events: [{
      id: "message", kind: "message", at: new Date().toISOString(), title: "Synthetic chat update",
      description: "Open your exchange conversation", href: "/chat?partnerId=peer&swapId=exchange", read: true,
    }] } }));
    await page.reload();
    await page.getByRole("link", { name: /Synthetic chat update/ }).click();
  }
  const back = page.getByRole("button", { name: "Return", exact: true });
  const search = page.getByRole("searchbox", { name: "Search conversations" });
  if (mobile && origin === "notification") {
    await expect(input).toBeVisible();
    await back.click();
  }
  await search.fill("Synthetic");
  const ada = page.getByRole("button", { name: /Synthetic Ada/ });
  const ben = page.getByRole("button", { name: /Synthetic Ben/ });
  await ada.click();
  await expect(page.locator(".knoxite-chat-partner")).toContainText("Synthetic Ada");
  await input.fill("Draft for Ada");
  if (mobile) {
    await back.click();
    await expect(search).toHaveValue("Synthetic");
  }
  await ben.click();
  await expect(page.locator(".knoxite-chat-partner")).toContainText("Synthetic Ben");
  await expect(input).toHaveValue("");
  if (mobile) {
    await back.click();
    await expect(search).toHaveValue("Synthetic");
  }
  await ada.click();
  await expect(page.locator(".knoxite-chat-partner")).toContainText("Synthetic Ada");
  await expect(input).toHaveValue("Draft for Ada");
  await expect(page).toHaveURL(/\/chat\?partnerId=Ada&swapId=Ada$/);
  if (!mobile) {
    await page.reload();
    await expect(input).toBeVisible();
  } else {
    await back.click();
    await expect(search).toHaveValue("Synthetic");
  }
  await back.click();
  await expect(page).toHaveURL(new URL(previous, page.url()).href);
  await page.goForward();
  await expect(page).toHaveURL(mobile ? /\/chat$/ : /\/chat\?partnerId=Ada&swapId=Ada$/);
});

test("a direct Chat URL uses Dashboard as its safe exit", async ({ page }, info) => {
  await chat(page);
  const back = page.getByRole("button", { name: "Return", exact: true });
  await expect(back).toBeVisible();
  if (info.project.name === "mobile") {
    await back.click();
    await expect(page.getByRole("searchbox", { name: "Search conversations" })).toBeVisible();
  }
  await back.click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("Chat acknowledges delivery in the background and sends Seen only in the focused conversation", async ({ page }) => {
  await page.addInitScript(() => {
    let visible = false;
    Object.defineProperty(document, "visibilityState", { get: () => visible ? "visible" : "hidden" });
    document.addEventListener("fixture-visible", () => {
      visible = true;
      document.dispatchEvent(new Event("visibilitychange"));
    });
  });
  const { receipts, log } = await chat(page, true);
  await expect(log.getByText("Synthetic message 31", { exact: true })).toBeInViewport();
  await expect.poll(() => receipts).toContainEqual({ swapId: "exchange", throughMessageId: "m31", seen: false });
  expect(receipts.every(receipt => !receipt.seen)).toBe(true);
  await page.bringToFront();
  await page.evaluate(() => document.dispatchEvent(new Event("fixture-visible")));
  await expect.poll(() => receipts).toContainEqual({ swapId: "exchange", throughMessageId: "m31", seen: true, coincidentMessageIds: [] });
});

test("Chat separates Manila calendar dates and keeps receipt updates monotonic", async ({ page }, info) => {
  await page.clock.install({ time: new Date("2026-01-01T16:30:00Z") });
  const { messages, log } = await chat(page);
  messages.splice(0, messages.length,
    { id: "old", senderId: "peer", content: "Older day", createdAt: "2025-12-31T15:30:00Z" },
    { id: "yesterday", senderId: "peer", content: "Before midnight", createdAt: "2026-01-01T15:59:00Z" },
    { id: "today", senderId: "student", content: "After midnight", createdAt: "2026-01-01T16:01:00Z", deliveredAt: null, seenAt: null });
  await expect(log.getByText("Before midnight", { exact: true })).toBeVisible();
  await expect(log.getByText("Yesterday, January 1", { exact: true })).toBeVisible();
  await expect(log.getByText("Today, January 2", { exact: true })).toBeVisible();
  await expect(log.getByText("Wednesday, December 31, 2025", { exact: true })).toBeVisible();
  const time = log.getByRole("button", { name: "Friday, January 2, 2026, 12:01 AM (Philippine time)", exact: true });
  await expect(time.locator("time")).toHaveText("12:01 AM");
  await expect(time.locator("time")).toHaveAttribute("datetime", "2026-01-01T16:01:00Z");
  await expect(log.getByText("11:59 PM", { exact: true })).toBeVisible();
  await time.focus();
  await page.keyboard.press("Enter");
  const timestamp = page.getByRole("dialog", { name: "Message timestamp" });
  await expect(timestamp).toHaveText("Friday, January 2, 2026, 12:01 AM (Philippine time)");
  await expect(time).toBeFocused();
  await page.screenshot({ path: info.outputPath("chat-full-timestamp.png"), animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(timestamp).toHaveCount(0);
  await expect(time).toBeFocused();
  await expect(log.getByText("· Sent", { exact: false })).toBeVisible();
  messages[2].deliveredAt = "2026-01-01T16:02:00Z";
  await page.clock.fastForward(3000);
  await expect(log.getByText("· Delivered", { exact: false })).toBeVisible();
  messages[2].seenAt = "2026-01-01T16:03:00Z";
  await page.clock.fastForward(3000);
  await expect(log.getByText("· Seen", { exact: false })).toBeVisible();
  messages[2].deliveredAt = null;
  messages[2].seenAt = null;
  const refreshed = page.waitForResponse(response => response.url().includes("/chat/conversation/peer?"));
  await page.clock.fastForward(3000);
  await refreshed;
  await expect(log.getByText("· Seen", { exact: false })).toBeVisible();
  await time.evaluate(element => element.blur());
  await page.screenshot({ path: info.outputPath("chat-dates-and-receipts.png") });
  await page.evaluate(() => {
    localStorage.setItem("theme_student", "dark");
    window.dispatchEvent(new Event("knoxite-theme-changed"));
  });
  await expect(page.locator("html")).toHaveAttribute("style", /color-scheme: dark/);
  await page.screenshot({ path: info.outputPath("chat-dates-dark.png"), animations: "disabled" });
});

test("Chat day separators update at Manila New Year without another message", async ({ page }) => {
  await page.clock.install({ time: new Date("2025-12-31T15:59:50Z") });
  await page.clock.pauseAt(new Date("2025-12-31T15:59:59Z"));
  const { log, messages } = await chat(page, false, [
    { id: "previous", senderId: "peer", content: "Previous day", createdAt: "2025-12-30T12:45:00Z" },
    { id: "last", senderId: "peer", content: "Before New Year", createdAt: "2025-12-31T12:45:00Z" },
    { id: "same", senderId: "student", content: "Same day reply", createdAt: "2025-12-31T12:47:00Z" },
  ]);
  await expect(log.getByText("Yesterday, December 30", { exact: true })).toHaveCount(1);
  await expect(log.getByText("Today, December 31", { exact: true })).toHaveCount(1);
  await expect(log.getByText("8:45 PM", { exact: true })).toHaveCount(2);
  const top = await log.evaluate(el => el.scrollTop);
  await page.clock.fastForward(1000);
  await expect(log.getByText("Tuesday, December 30, 2025", { exact: true })).toHaveCount(1);
  await expect(log.getByText("Yesterday, December 31", { exact: true })).toHaveCount(1);
  await expect(log.getByText(/^Today,/)).toHaveCount(0);
  expect(await log.evaluate(el => el.scrollTop)).toBe(top);
  messages.push({ id: "new", senderId: "peer", content: "Happy New Year", createdAt: "2025-12-31T16:00:00Z" });
  await page.clock.fastForward(3000);
  await expect(log.getByText("Today, January 1", { exact: true })).toHaveCount(1);
  await expect(log.locator("time")).toHaveText(["8:45 PM", "8:45 PM", "8:47 PM", "12:00 AM"]);
});

test("Chat composition keeps newlines and rejected drafts at all requested widths", async ({ page }, info) => {
  const { log, input, posts } = await chat(page);
  const send = page.getByRole("button", { name: "Send message" });
  await expect(send).toBeDisabled();
  for (const width of [320,360,375,390,430,768,820,1024,1280,1440]) {
    await page.setViewportSize({ width, height: 600 });
    await expect(send).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await input.fill("   ");
  await expect(send).toBeDisabled();
  await input.fill("a".repeat(4001));
  await expect(page.getByText("4001 / 4000 characters")).toBeVisible();
  await expect(send).toBeDisabled();
  expect((await input.boundingBox())!.height).toBeLessThanOrEqual(112);
  await input.fill("First line");
  await input.press("Shift+Enter");
  await input.press("End");
  await page.keyboard.insertText("Second line");
  const draft = "First line\nSecond line";
  await expect(input).toHaveValue(draft);
  await input.evaluate(node => node.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true })));
  expect(posts).toHaveLength(0);
  if (await page.evaluate(() => matchMedia("(pointer: coarse)").matches)) {
    await send.click();
  } else {
    await input.press("Enter");
  }
  await expect(page.getByRole("alert")).toContainText("Revise the message");
  await expect(input).toHaveValue(draft);
  await send.click();
  await expect(input).toHaveValue("");
  expect(posts).toEqual([draft, draft]);
  await expect(log.getByText(draft)).toBeInViewport();
  await page.setViewportSize({ width: 320, height: 420 });
  await input.fill("A draft at 320px");
  for (const fontSize of ["", "112.5%"]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size; }, fontSize);
    await expect(send).toBeInViewport();
    await expect(send).toBeEnabled();
    await expect.poll(async () => (await log.boundingBox())!.height).toBeGreaterThanOrEqual(30);
    await expect.poll(async () => send.evaluate(node => {
      const button = node.getBoundingClientRect(), card = node.closest("[data-slot='card']")!.getBoundingClientRect();
      const atBottom = document.elementFromPoint(button.x + button.width / 2, button.bottom - 2);
      return {
        insideCard: button.bottom <= card.bottom && button.right <= card.right,
        insideViewport: button.bottom <= innerHeight && button.top >= 0,
        clickable: atBottom?.closest("button") === node,
      };
    })).toEqual({ insideCard: true, insideViewport: true, clickable: true });
  }
  await page.screenshot({ path: info.outputPath("chat-320-short.png") });
});

test("chat composer stays inside an offset visible viewport while retaining focus and draft", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { input, posts } = await chat(page);
  const send = page.getByRole("button", { name: "Send message" });
  await input.fill("Synthetic keyboard draft");
  await input.focus();
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperties(viewport, {
      height: { configurable: true, value: 360 },
      offsetTop: { configurable: true, value: 56 },
    });
    viewport.dispatchEvent(new Event("resize"));
  });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Synthetic keyboard draft");
  await expect(page.locator("html")).toHaveCSS("--visible-height", "360px");
  await expect(page.locator("html")).toHaveCSS("--visible-top", "56px");
  const agreement = page.getByRole("button", { name: "View Agreement", exact: true });
  await expect(agreement).toBeVisible();
  await expect(agreement).toHaveCSS("width", "44px");
  await expect(page.getByRole("heading", { name: "Synthetic Peer With A Long Responsive Name", exact: true })).toBeVisible();
  await expect.poll(() => send.evaluate(button => {
    const bounds = button.getBoundingClientRect();
    const viewport = window.visualViewport!;
    return {
      aboveKeyboard: bounds.bottom <= viewport.offsetTop + viewport.height,
      belowViewportTop: bounds.top >= viewport.offsetTop,
      reachable: document.elementFromPoint(bounds.x + bounds.width / 2, bounds.bottom - 2)?.closest("button") === button,
    };
  })).toEqual({ aboveKeyboard: true, belowViewportTop: true, reachable: true });
  expect(posts).toHaveLength(0);
});

test("landscape keyboard leaves the composer and history reachable in a 70-pixel visual viewport", async ({ page }) => {
  await page.setViewportSize({ width: 914, height: 331 });
  const { input, log, posts } = await chat(page);
  const send = page.getByRole("button", { name: "Send message" });
  const header = page.locator(".knoxite-chat-header");
  await expect(header).toBeVisible();
  await expect(log.getByText("Synthetic message 31", { exact: true })).toBeVisible();
  await input.fill("Landscape draft");
  await input.focus();
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperties(viewport, { height: { configurable: true, value: 70 }, offsetTop: { configurable: true, value: 0 } });
    viewport.dispatchEvent(new Event("resize"));
  });
  await expect(header).toBeHidden();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Landscape draft");
  await expect.poll(() => send.evaluate(button => {
    const bounds = button.getBoundingClientRect();
    return bounds.top >= 0 && bounds.bottom <= window.visualViewport!.height &&
      document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)?.closest("button") === button;
  })).toBe(true);
  await expect.poll(() => log.evaluate(element => element.clientHeight)).toBeGreaterThanOrEqual(20);
  const firstQuickMessage = page.getByRole("button", { name: "What should I prepare for our session?", exact: true });
  await expect(firstQuickMessage).toBeInViewport();
  expect(posts).toHaveLength(0);
  await firstQuickMessage.click();
  await expect.poll(() => posts).toEqual(["What should I prepare for our session?"]);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Landscape draft");
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Reflect.deleteProperty(viewport, "height");
    Reflect.deleteProperty(viewport, "offsetTop");
    viewport.dispatchEvent(new Event("resize"));
  });
  await expect(header).toBeVisible();
  await expect(input).toHaveValue("Landscape draft");
});

test("Chat polling preserves older-message scroll and offers a jump to latest", async ({ page, browserName, isMobile }) => {
  const { log, messages } = await chat(page);
  await expect(log.getByText("Synthetic message 31", { exact: true })).toBeInViewport();
  await log.focus();
  await page.keyboard.press("Home");
  await expect.poll(() => log.evaluate(el => el.scrollTop)).toBe(0);
  if (browserName === "webkit" && isMobile) {
    await log.evaluate(el => el.scrollBy({ top: 180, behavior: "instant" }));
  } else {
    await log.hover();
    await page.mouse.wheel(0, 180);
  }
  await expect.poll(() => log.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  const original = log.getByText("Synthetic message 0", { exact: true });
  const offset = (await original.boundingBox())!.y - (await log.boundingBox())!.y;
  messages.unshift({ id: "older", content: "Earlier synthetic history", senderId: "peer", createdAt: "2025-12-31T05:00:00Z" });
  await expect(log.getByText("Earlier synthetic history", { exact: true })).toBeAttached();
  await expect.poll(async () => Math.abs((await original.boundingBox())!.y - (await log.boundingBox())!.y - offset)).toBeLessThan(1);
  const top = await log.evaluate(el => el.scrollTop);
  messages.push({ id: "incoming", content: "Newest synthetic message", senderId: "peer", createdAt: new Date().toISOString() });
  const jump = page.getByRole("button", { name: "Jump to latest messages" });
  await expect(jump).toBeVisible();
  expect(await log.evaluate(el => el.scrollTop)).toBe(top);
  await jump.click();
  await expect(log.getByText("Newest synthetic message")).toBeInViewport();
  await expect(jump).toHaveCount(0);
});

test("Chat safely links HTTP and ordinary domains while rendering hostile markup as text", async ({ page }) => {
  const { log, messages } = await chat(page);
  const content = "Read (https://example.org/docs), then example.com/path.\n<script>window.executed=true</script> javascript:alert(1) data:text/html,x https://[broken]";
  messages.push({ id: "links", content, senderId: "peer", createdAt: new Date().toISOString() });
  const link = log.getByRole("link", { name: "https://example.org/docs", exact: true });
  await expect(link).toHaveAttribute("href", "https://example.org/docs");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(log.getByRole("link", { name: "example.com/path", exact: true })).toHaveAttribute("href", "https://example.com/path");
  await expect(log.getByRole("link")).toHaveCount(2);
  expect(await log.textContent()).toContain(content);
  expect(await page.evaluate(() => (window as Window & { executed?: boolean }).executed)).toBeUndefined();
  await expect(log.locator("script")).toHaveCount(0);
});

test.describe("touch conversation", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("Chat touch scrolling and multiline Enter keep Send available in a short viewport", async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 680 });
    const { log, input, posts } = await chat(page);
    await expect(log.getByText("Synthetic message 31", { exact: true })).toBeInViewport();
    const time = log.getByRole("button", { name: "Thursday, January 1, 2026, 8:31 AM (Philippine time)", exact: true });
    await time.tap();
    const timestamp = page.getByRole("dialog", { name: "Message timestamp" });
    await expect(timestamp).toContainText("8:31 AM (Philippine time)");
    await time.tap();
    await expect(timestamp).toHaveCount(0);
    const region = (await log.boundingBox())!;
    const initial = await log.evaluate(node => node.scrollTop);
    const touch = await context.newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: region.x + 60, y: region.y + 50 }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: region.x + 60, y: region.y + 145 }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => log.evaluate(node => node.scrollTop)).toBeLessThan(initial);
    await input.tap();
    await page.setViewportSize({ width: 390, height: 420 });
    await input.fill("Mobile first line");
    await input.press("Enter");
    await expect(input).toHaveValue("Mobile first line\n");
    expect(posts).toHaveLength(0);
    await expect(page.getByRole("button", { name: "Send message" })).toBeInViewport();
  });
});


test("quick chat sends the visible text once to this exchange, reconciles delivery and preserves the draft", async ({ page }, info) => {
  const { messages, log, input, posts } = await chat(page, false, []);
  const payloads: { receiverId: string; content: string; swapId: string; submissionId: string }[] = [];
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/chat/send", async route => {
    const payload = route.request().postDataJSON();
    payloads.push(payload);
    await pending;
    messages.push({ id: payload.submissionId, content: payload.content, senderId: "student", createdAt: new Date().toISOString() });
    await route.fulfill({ status: 503, json: { error: "Synthetic lost acknowledgement" } });
  });
  try {
    await page.clock.setFixedTime(new Date("2026-12-01T05:00:00Z"));
    await input.fill("Keep this unsent draft");
    const chips = page.getByRole("group", { name: /Quick messages/ });
    await expect(chips.getByRole("button")).toHaveCount(7);
    const scroll = await chips.evaluate(el => ({ width: el.clientWidth, content: el.scrollWidth }));
    expect(scroll.content).toBeGreaterThan(scroll.width);
    const additional = chips.getByRole("button", { name: "Do you prefer face-to-face or online sessions?", exact: true });
    await additional.focus();
    await expect(additional).toBeFocused();
    await expect.poll(() => chips.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    const visibleText = "What should I prepare for our session?";
    const suggestion = page.getByRole("button", { name: visibleText, exact: true });
    await expect(page.getByRole("button", { name: "Could we reschedule our session?", exact: true })).toBeVisible();
    expect(posts).toHaveLength(0);
    expect(payloads).toHaveLength(0);
    await chips.evaluate(el => { el.scrollLeft = 0; });
    await page.screenshot({ path: info.outputPath("quick-messages.png") });
    await suggestion.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
    await expect(suggestion).toBeDisabled();
    await expect(page.getByText("Sending quick message…", { exact: true })).toBeVisible();
    await expect.poll(() => payloads).toEqual([{ receiverId: "peer", content: visibleText, swapId: "exchange", submissionId: expect.stringMatching(/^[a-f0-9-]{36}$/) }]);
    release();
    await expect(log.getByText(visibleText, { exact: true })).toHaveCount(1);
    await expect(page.getByText("Quick message sent.", { exact: true })).toBeVisible();
    await expect(input).toHaveValue("Keep this unsent draft");
    await expect(suggestion).toHaveCount(0);
    await expect(chips.getByRole("button").first()).toHaveText("I can bring an example we can work through together.");
    await expect(page.getByText("Quick message sent.", { exact: true })).toBeVisible();
    await expect(log.getByText(visibleText, { exact: true })).toHaveCount(1);
    expect(payloads).toHaveLength(1);
  } finally { release(); }
});


test("quick messages adapt to a partner’s starter received from another device", async ({ page }) => {
  const { messages, input, posts } = await chat(page, false, []);
  const chips = page.getByRole("group", { name: /Quick messages/ });
  const starter = "Hi! When are you available for our skill swap?";
  await expect(chips.getByRole("button", { name: starter, exact: true })).toBeEnabled();
  await input.fill("My draft");
  messages.push({ id: "other-device", senderId: "peer", content: starter, createdAt: new Date().toISOString() });
  await expect(chips.getByRole("button").first()).toHaveText("I’ll check my schedule and send a few options.");
  await expect(chips.getByRole("button", { name: starter, exact: true })).toHaveCount(0);
  await expect(chips.getByRole("button", { name: "What day are you free for the skill exchange?" })).toHaveCount(0);
  await expect(input).toHaveValue("My draft");
  expect(posts).toHaveLength(0);
});

test("quick chat retries an unconfirmed message with the same submission ID", async ({ page }) => {
  const { log, input } = await chat(page, false, []);
  const ids: string[] = [];
  await page.route("**/api/chat/send", route => {
    const { submissionId, content } = route.request().postDataJSON();
    ids.push(submissionId);
    return ids.length === 1
      ? route.fulfill({ status: 503, json: { error: "Synthetic server error" } })
      : route.fulfill({ status: 201, json: { id: submissionId, content, senderId: "student", createdAt: new Date().toISOString() } });
  });
  await input.fill("Separate draft");
  await expect(page.getByRole("group", { name: /Quick messages/ })).toBeVisible();
  const text = "Can we review our session plan?";
  const suggestion = page.getByRole("button", { name: text, exact: true });
  await suggestion.click();
  await expect(page.getByRole("alert")).toContainText("Delivery unconfirmed");
  expect(ids).toHaveLength(1);
  await expect(log.getByText(text, { exact: true })).toHaveCount(0);
  await suggestion.click();
  await expect(log.getByText(text, { exact: true })).toHaveCount(1);
  expect(ids).toEqual([ids[0], ids[0]]);
  await expect(input).toHaveValue("Separate draft");
});


test.describe("quick-message rail gestures", () => {
  test.use({ hasTouch: true });
  test("swiping, wheel scrolling and keyboard focus move suggestions without sending", async ({ page, context }, info) => {
    const { posts, input } = await chat(page, false, []);
    const rail = page.getByRole("group", { name: /Quick messages/ });
    const client = await context.newCDPSession(page);
    try {
      for (const width of [360, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 780 });
        for (const dark of [false, true]) {
          await page.evaluate(dark => document.documentElement.classList.toggle("dark", dark), dark);
          await rail.evaluate(node => { node.scrollLeft = 0; });
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          const box = (await rail.boundingBox())!;
          const y = box.y + box.height / 2;
          const start = box.x + box.width - 20;
          await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: start, y }] });
          for (const distance of [35, 75, 120]) {
            await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: start - distance, y }] });
          }
          await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          await expect.poll(() => rail.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
          await expect(input).toBeInViewport();
          if (dark && (width === 390 || width === 768)) {
            await rail.evaluate(node => { node.scrollLeft = 0; });
            await page.screenshot({ path: info.outputPath(`quick-messages-${width}-dark.png`), animations: "disabled" });
          }
        }
      }
      await rail.evaluate(node => { node.scrollLeft = 0; });
      await rail.hover();
      await page.mouse.wheel(0, 115);
      await expect.poll(() => rail.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
      expect(posts).toHaveLength(0);
    } finally { await client.detach(); }
  });
});
