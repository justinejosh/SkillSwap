import { test, expect, type Page } from "@playwright/test";

async function chat(page: Page) {
  const messages = Array.from({ length: 32 }, (_, i) => ({
    id: "m" + i, senderId: "peer", content: "Synthetic message " + i,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
  }));
  const posts: string[] = [];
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
    if (url.pathname === "/api/swaps") return route.fulfill({ json: [{
      id: "exchange", status: "CONFIRMED", integrityVerified: true, requesterId: "student", receiverId: "peer",
      receiver: { id: "peer", name: "Synthetic Peer With A Long Responsive Name" },
      offeredSkill: { name: "Python Programming Fundamentals" }, wantedSkill: { name: "Java Programming Fundamentals" },
    }] });
    if (url.pathname === "/api/chat/conversation/peer") return route.fulfill({ json: messages });
    if (url.pathname === "/api/chat/send") {
      const { content } = route.request().postDataJSON();
      posts.push(content);
      if (reject) { reject = false; return route.fulfill({ status: 422, json: { error: "Revise the message and try again." } }); }
      return route.fulfill({ status: 201, json: { id: "sent", content, senderId: "student", createdAt: new Date().toISOString() } });
    }
    if (url.pathname === "/api/notifications") return route.fulfill({ json: { events: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/chat?partnerId=peer&swapId=exchange");
  return { messages, posts, log: page.getByRole("region", { name: "Conversation messages" }), input: page.getByRole("textbox", { name: "Message", exact: true }) };
}

test("Chat composition keeps newlines and rejected drafts at all requested widths", async ({ page }, info) => {
  const { log, input, posts } = await chat(page);
  const send = page.getByRole("button", { name: "Send message" });
  await expect(send).toBeDisabled();
  for (const width of [320,360,375,390,430,768,1280]) {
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
  await input.press("Enter");
  await expect(page.getByRole("alert")).toContainText("Revise the message");
  await expect(input).toHaveValue(draft);
  await send.click();
  await expect(input).toHaveValue("");
  expect(posts).toEqual([draft, draft]);
  await expect(log.getByText(draft)).toBeInViewport();
  await page.setViewportSize({ width: 320, height: 420 });
  await expect(send).toBeInViewport();
  await page.screenshot({ path: info.outputPath("chat-320-short.png") });
});

test("Chat polling preserves older-message scroll and offers a jump to latest", async ({ page }) => {
  const { log, messages } = await chat(page);
  await expect(log.getByText("Synthetic message 31", { exact: true })).toBeInViewport();
  await log.focus();
  await page.keyboard.press("Home");
  await expect.poll(() => log.evaluate(el => el.scrollTop)).toBe(0);
  await log.hover();
  await page.mouse.wheel(0, 180);
  await expect.poll(() => log.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  const top = await log.evaluate(el => el.scrollTop);
  messages.push({ id: "incoming", content: "Newest synthetic message", senderId: "peer", createdAt: new Date().toISOString() });
  const jump = page.getByRole("button", { name: "Jump to latest messages" });
  await expect(jump).toBeVisible();
  expect(await log.evaluate(el => el.scrollTop)).toBe(top);
  await jump.click();
  await expect(log.getByText("Newest synthetic message")).toBeInViewport();
  await expect(jump).toHaveCount(0);
});
