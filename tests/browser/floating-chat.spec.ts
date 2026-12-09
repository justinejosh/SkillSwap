import { test, expect } from "@playwright/test";

for (const theme of ["light", "dark"]) test(`floating exchange chat shares drafts and receipts in ${theme}`, async ({ page }, info) => {
  const desktop = info.project.name === "desktop";
  await page.setViewportSize({ width: desktop ? 1320 : 390, height: 820 });
  await page.clock.install();
  const swaps = ["Ada", "Ben", "Closed", "Unrelated"].map(name => ({
    id: name, status: name === "Closed" ? "COMPLETED" : "CONFIRMED", integrityVerified: true,
    requesterId: name === "Unrelated" ? "other" : "student", receiverId: name,
    receiver: { id: name, name: `Synthetic ${name}` },
    offeredSkill: { name: "Python Foundations" }, wantedSkill: { name: "SQL Fundamentals" },
  }));
  const histories: Record<string, Array<{ id: string; senderId: string; content: string; createdAt: string; deliveredAt: string | null; seenAt: string | null }>> = { Ada: [], Ben: [] };
  const sends: string[] = [];
  const reads: string[] = [];
  await page.addInitScript(theme => {
    localStorage.setItem("knoxite_token", "synthetic-floating-session");
    localStorage.setItem("theme_student", theme);
    localStorage.setItem("knoxite:onboarding:v1:student", "true");
  }, theme);
  await page.route("**/api/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/api/profile") return route.fulfill({ json: { id: "student", role: "USER", name: "Synthetic Student", offeredSkills: [], wantedSkills: [] } });
    if (url.pathname === "/api/auth/session-status") return route.fulfill({ json: { enabled: false } });
    if (url.pathname === "/api/swaps") return route.fulfill({ json: swaps });
    if (url.pathname === "/api/chat/summaries") {
      const conversations = swaps.map(swap => ({ swapId: swap.id, partner: swap.receiver, at: null, preview: null,
        unread: histories[swap.id]?.filter(message => message.senderId !== "student" && !message.seenAt).length ?? 0 }));
      return route.fulfill({ json: { conversations, unread: conversations.reduce((sum, summary) => sum + summary.unread, 0) } });
    }
    if (url.pathname.startsWith("/api/chat/conversation/")) {
      const id = url.pathname.split("/")[4];
      if (request.method() === "GET") reads.push(id);
      if (!histories[id]) return route.fulfill({ status: 403, json: { error: "Forbidden" } });
      if (request.method() === "POST") {
        const { seen } = request.postDataJSON();
        if (seen) for (const message of histories[id]) message.seenAt = new Date().toISOString();
        return route.fulfill({ status: 204 });
      }
      return route.fulfill({ json: histories[id] });
    }
    if (url.pathname === "/api/chat/send") {
      const { swapId, content } = request.postDataJSON();
      sends.push(swapId);
      const message = { id: "sent", senderId: "student", content, createdAt: new Date().toISOString(), deliveredAt: null, seenAt: null };
      histories[swapId].push(message);
      return route.fulfill({ status: 201, json: message });
    }
    if (url.pathname === "/api/notifications") return route.fulfill({ json: { events: [] } });
    if (url.pathname === "/api/matches/hub") return route.fulfill({ json: { listings: [], skillTrends: [] } });
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard");
  const dock = page.getByRole("complementary", { name: "Exchange chat dock" });
  const choose = async (name: string) => {
    await dock.getByRole("button", { name: "Exchange chats", exact: true }).click();
    await page.getByRole("dialog", { name: "Exchange chats", exact: true }).getByRole("button", { name: new RegExp(`Synthetic ${name}`) }).click();
  };
  const windowFor = (name: string) => page.getByRole(desktop ? "region" : "dialog", { name: `Chat with Synthetic ${name}`, exact: true });
  const ada = windowFor("Ada");
  await expect(dock).toBeVisible();
  await page.screenshot({ path: info.outputPath("dashboard-before-chat.png") });
  await page.getByRole("button", { name: "Messages", exact: true }).click();
  await page.getByRole("dialog", { name: "Chats", exact: true }).getByRole("link", { name: /Synthetic Ada/ }).click();
  const draft = ada.getByRole("textbox", { name: "Message", exact: true });
  await draft.fill("A draft for Ada");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.screenshot({ path: info.outputPath("floating-chat.png"), animations: "disabled" });
  if (desktop) {
    await choose("Ada");
    await expect(ada).toHaveCount(1);
    await expect(draft).toHaveValue("A draft for Ada");
  } else {
    await draft.focus();
    await page.evaluate(() => {
      document.documentElement.style.setProperty("--visible-height", "70px");
      document.documentElement.style.setProperty("--visible-top", "100px");
    });
    await expect.poll(async () => {
      const send = await ada.getByRole("button", { name: "Send message" }).boundingBox();
      return !!send && send.y >= 100 && send.y + send.height <= 170;
    }).toBe(true);
    await expect(draft).toBeFocused();
    await page.evaluate(() => {
      document.documentElement.style.removeProperty("--visible-height");
      document.documentElement.style.removeProperty("--visible-top");
    });
    await ada.getByRole("button", { name: "Minimize chat" }).click();
  }
  await choose("Ben");
  await expect(windowFor("Ben").getByRole("textbox", { name: "Message" })).toBeVisible();
  await expect(ada).toHaveCount(desktop ? 1 : 0);
  await page.screenshot({ path: info.outputPath("conversation-switch.png"), animations: "disabled" });
  if (desktop) {
    await page.setViewportSize({ width: 820, height: 900 });
    await expect(page.getByRole("dialog", { name: "Chat with Synthetic Ben" })).toBeVisible();
    await expect(ada).toHaveCount(0);
    await page.setViewportSize({ width: 1320, height: 820 });
    await expect(draft).toHaveValue("A draft for Ada");
  }
  await windowFor("Ben").getByRole("button", { name: "Close chat" }).click();
  if (desktop) await ada.getByRole("button", { name: "Minimize chat" }).click();
  histories.Ada.push({ id: "incoming", senderId: "Ada", content: "Synthetic incoming message", createdAt: new Date().toISOString(), deliveredAt: null, seenAt: null });
  await page.clock.fastForward(10000);
  const restore = dock.getByRole("button", { name: "Restore chat with Synthetic Ada, 1 unread" });
  await expect(restore).toBeVisible();
  await page.screenshot({ path: info.outputPath("minimized-unread.png") });
  if (desktop) await restore.click();
  await page.getByRole("button", { name: "KnoxHub", exact: true }).click();
  await expect(page).toHaveURL(/\/knox-hub$/);
  if (!desktop) await restore.click();
  await expect(draft).toHaveValue("A draft for Ada");
  await expect(ada.getByText("Synthetic incoming message")).toBeVisible();
  await page.screenshot({ path: info.outputPath("chat-after-navigation.png") });
  await ada.getByRole("link", { name: "Open full conversation" }).click();
  await expect(page).toHaveURL(/\/chat\?partnerId=Ada&swapId=Ada$/);
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toHaveValue("A draft for Ada");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("A draft for Ada", { exact: true })).toBeVisible();
  await expect.poll(() => histories.Ada[0].seenAt).not.toBeNull();
  expect(sends).toEqual(["Ada"]);
  await page.goBack();
  await expect(ada.getByText("A draft for Ada", { exact: true })).toBeVisible();
  await expect(draft).toHaveValue("");
  await ada.getByRole("button", { name: "Close chat" }).click();
  for (const name of ["Closed", "Unrelated"]) {
    await choose(name);
    const rejected = windowFor(name);
    await expect(rejected.getByText("This ongoing exchange conversation is unavailable.")).toBeVisible();
    await expect(rejected.getByRole("textbox")).toHaveCount(0);
    await rejected.getByRole("button", { name: "Close chat" }).click();
  }
  expect(reads.every(id => id === "Ada" || id === "Ben")).toBe(true);
});
