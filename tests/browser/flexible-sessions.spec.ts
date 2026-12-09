import {test,expect,Page} from "@playwright/test";
test.use({timezoneId:"Asia/Manila"});
async function fixture(page:Page){
  await page.clock.install({time:new Date("2030-04-10T02:30:00Z")});
  const state:any={caller:"a",status:"PENDING_AGREEMENT",sessions:4,duration:null,version:1,a:null,b:null,posts:[],rows:[],mine:0,theirs:0,logPosts:[],schedulePosts:[],proposalPosts:[],proposalBy:null,proposalAt:null,detailReads:0};
  const snapshot=()=>({id:"flex",status:state.status,integrityVerified:true,agreementVersion:state.version,sessionProposedById:state.proposalBy,sessionProposedAt:state.proposalAt,sessions:state.sessions,duration:state.duration,requesterId:"a",receiverId:"b",requester:{id:"a",name:"Synthetic A"},receiver:{id:"b",name:"Synthetic B"},me:{id:state.caller},partner:{id:state.caller==="a"?"b":"a"},offeredSkill:{id:"python",name:"Python Programming Fundamentals"},wantedSkill:{id:"sql",name:"SQL Fundamentals"},requesterApprovedAt:state.a,receiverApprovedAt:state.b,requesterSessions:state.mine,receiverSessions:state.theirs,confirmationEligibility:{eligible:false,reason:"Schedule this session with your partner before confirming it."},reviewSummary:{myReview:null,partnerSubmitted:false}});
  await page.addInitScript(()=>{localStorage.setItem("knoxite_token","synthetic-flex-session");localStorage.setItem("knoxite_user",JSON.stringify({id:"a",role:"USER"}));(localStorage.setItem("knoxite:onboarding:v1:a", "true"), localStorage.setItem("knoxite:onboarding:v1:b", "true"));});
  await page.route("**/*",async route=>{
    const u=new URL(route.request().url());if(u.origin==="http://127.0.0.1:5174")return route.continue();if(u.origin!=="http://127.0.0.1:5009")return route.abort();
    if(u.pathname==="/api/profile")return route.fulfill({json:{id:state.caller,name:"Synthetic Student",role:"USER",offeredSkills:[],wantedSkills:[]}});
    if(u.pathname==="/api/auth/session-status")return route.fulfill({json:{enabled:false}});
    if(u.pathname==="/api/swaps/flex/session-proposal"){
      const body=route.request().postDataJSON();state.proposalPosts.push(body);
      state.sessions=body.sessions;state.duration=null;state.version++;state.a=null;state.b=null;state.proposalBy=state.caller;state.proposalAt="2030-04-10T02:00:00Z";
      return route.fulfill({json:{swap:snapshot()}});
    }
    if(u.pathname==="/api/swaps/flex/agreement"){
      const body=route.request().postDataJSON();state.posts.push(body);
      if(body.sessions!==state.sessions||state.duration!==null){state.version++;state.a=null;state.b=null;}state.sessions=body.sessions;state.duration=null;state[state.caller]="2030-04-10T02:00:00Z";
      if(state.a&&state.b)state.status="CONFIRMED";return route.fulfill({json:{message:state.status==="CONFIRMED"?"Both students approved. Exchange confirmed.":"Your approval is saved.",swap:snapshot()}});
    }
    if(u.pathname==="/api/swaps/flex"){state.detailReads++;return route.fulfill({json:{...snapshot(),sessionConfirmations:state.confirmations,confirmationEligibility:{eligible:state.status==="CONFIRMED"&&!!state.a&&!!state.b&&(state.caller==="a"?state.mine:state.theirs)<state.sessions,reason:"Confirm only actual participation; scheduling is optional."}}});}
    if(u.pathname==="/api/swaps/flex/log-session"){const body=route.request().postDataJSON();state.logPosts.push(body);if(state.caller==="a")state.mine++;else state.theirs++;return route.fulfill({json:snapshot()});}
    if(u.pathname==="/api/swaps")return route.fulfill({json:[snapshot()]});
    if(u.pathname==="/api/sessions"){
      if(route.request().method()==="POST"){const body=route.request().postDataJSON();state.schedulePosts.push(body);state.rows.push({...body,id:String(state.rows.length),partner:{name:"Synthetic Partner"},exchangeStatus:state.status});return route.fulfill({status:201,json:body});}
      return route.fulfill({json:state.rows});
    }
    return route.fulfill({json:[]});
  });return state;
}
test("both participants independently confirm Sessions 1 and 2 with completed-now intent", async ({ page }) => {
  const state = await fixture(page);
  state.status = "CONFIRMED";
  state.sessions = 2;
  state.a = state.b = "2030-04-10T02:00:00Z";
  for (const [caller, key, other] of [["a", "mine", "theirs"], ["b", "theirs", "mine"]]) {
    state.caller = caller;
    await page.goto("/swap-details/flex");
    const partnerProgress = state[other];
    for (const sessionNumber of [1, 2]) {
      await page.getByRole("button", { name: "Confirm Session " + sessionNumber, exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Confirm Session", exact: true }).click();
      await expect.poll(() => state[key]).toBe(sessionNumber);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(state[other]).toBe(partnerProgress);
    }
  }
  expect(state.logPosts).toEqual([1, 2, 1, 2].map(sessionNumber => ({ sessionNumber, completedNow: true })));
  expect(state.rows).toHaveLength(0);
});

test("exchange headers stay in flow at all UAT widths in light and dark", async ({ page }, info) => {
  const state = await fixture(page);
  state.status = "CONFIRMED";
  state.a = state.b = "2030-04-10T02:00:00Z";
  for (const theme of ["light", "dark"]) {
    await page.addInitScript(theme => localStorage.setItem("theme_a", theme), theme);
    for (const path of ["/swap-details/flex", "/swap-agreement/flex?view=saved"]) {
      await page.goto(path);
      const header = page.locator("header.knoxite-student-header");
      const partner = page.getByText("Your swap partner", { exact: true });
      await expect(partner).toBeVisible();
      const zoomedOutWidth = Math.round(1280 / .67);
      for (const width of [320, 360, 375, 390, 430, 768, 1280, zoomedOutWidth]) {
        await page.setViewportSize({ width, height: width === zoomedOutWidth ? Math.round(600 / .67) : 600 });
        const headerBox = (await header.boundingBox())!, detailBox = (await partner.boundingBox())!;
        expect(detailBox.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        if (width === 390) await page.screenshot({ path: info.outputPath(path.split("/")[1] + "-" + theme + ".png") });
      }
      // The document owns the scroll. At the preceding zoomed-out size the entire
      // saved agreement can fit, so verify scrolling in a short, scrollable viewport.
      await page.setViewportSize({ width: 390, height: 420 });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      const initialY = (await header.boundingBox())!.y;
      const scrollRange = await page.evaluate(() => {
        const documentScroller = document.scrollingElement!;
        return documentScroller.scrollHeight - documentScroller.clientHeight;
      });
      expect(scrollRange).toBeGreaterThan(initialY);
      const distance = Math.min(150, scrollRange);
      await page.evaluate(top => window.scrollTo({ top, behavior: "instant" }), distance);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(initialY);
      await expect.poll(async () => (await header.boundingBox())!.y).toBeLessThan(0);
    }
  }
});
test("total-only agreement supports both approvals and stays responsive without fixed-hour fields",async({page})=>{
  const state=await fixture(page);await page.goto("/swap-agreement/flex");
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await expect(page.getByLabel("Hours Per Session",{exact:true})).toHaveCount(0);
  await page.getByLabel("Total Sessions",{exact:true}).fill("5");
  for(const width of [320,375,390,430,1280]){await page.setViewportSize({width,height:900});for(const dark of [false,true]){await page.evaluate(d=>document.documentElement.classList.toggle("dark",d),dark);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.getByLabel("Total Sessions",{exact:true})).toBeVisible();}}
  await page.getByRole("button",{name:"Continue",exact:true}).click();await page.getByRole("checkbox").check();await page.getByRole("button",{name:"Sign Agreement",exact:true}).click();
  await expect.poll(()=>state.posts.length).toBe(1);expect(state.posts[0]).toEqual({sessions:5,agreementVersion:1,agreedToTerms:true});expect(state.b).toBeNull();
  await expect(page.getByRole("dialog", { name: "Approval Saved" })).toContainText("approval is pending");
  state.caller="b";await page.reload();await page.getByRole("button",{name:"Continue",exact:true}).click();await expect(page.getByLabel("Total Sessions",{exact:true})).toHaveValue("5");await page.getByRole("button",{name:"Continue",exact:true}).click();await page.getByRole("checkbox").check();await page.getByRole("button",{name:"Sign Agreement",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();
  await expect(page.getByText("Agreement confirmed. Your exchange is active—head to Chat to coordinate your sessions.",{exact:true})).toBeVisible();expect(state.posts[1]).not.toHaveProperty("duration");
});

test("a partner approval updates the open agreement dialog after automatic synchronization", async ({ page }, info) => {
  const state = await fixture(page);
  await page.goto("/swap-agreement/flex");
  const next = page.getByRole("button", { name: "Continue", exact: true });
  await next.click();
  await expect(page.getByRole("button", { name: "Open Chat", exact: true })).toBeVisible();
  await next.click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Sign Agreement", exact: true }).click();
  const saved = page.getByRole("dialog", { name: "Approval Saved" });
  await expect(saved.getByRole("button", { name: "Back to Dashboard" })).toBeVisible();
  state.b = "2030-04-10T02:00:00Z";
  state.status = "CONFIRMED";
  await page.clock.fastForward(10000);
  const confirmed = page.getByRole("dialog", { name: "Agreement Confirmed" });
  await expect(confirmed.getByRole("button", { name: "View Swap Tracking" })).toBeVisible();
  await expect(confirmed.getByRole("button", { name: "Open Chat" })).toBeVisible();
  await expect(confirmed).not.toContainText("pending");
  await page.screenshot({ path: info.outputPath("agreement-confirmed-live.png") });
});

test("the requester reopens a waiting agreement from Dashboard and can view saved terms without signing again", async ({ page }, info) => {
  const state = await fixture(page);
  state.a = "2030-04-10T02:00:00Z";
  await page.goto("/dashboard");
  const card = page.getByRole("article", { name: "Exchange with Synthetic B" });
  await card.getByRole("link", { name: "View Agreement" }).click();
  const waiting = page.getByRole("heading", { name: "Awaiting Partner Approval" });
  await expect(waiting).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Approvals recorded" })).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByRole("spinbutton")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign Agreement" })).toHaveCount(0);
  await page.reload();
  await expect(waiting).toBeVisible();
  for (const dark of [false, true]) {
    await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`awaiting-${dark ? "dark" : "light"}.png`), fullPage: true, animations: "disabled" });
  }
  await page.getByRole("button", { name: "View Agreement", exact: true }).click();
  const approvals = page.getByRole("region", { name: "Recorded agreement approvals" });
  await expect(approvals).toContainText("Agreement version 1");
  await expect(approvals.locator("time")).toHaveCount(1);
  await expect(approvals).toContainText("Approval not recorded");
  await expect(waiting).toHaveCount(0);
  await page.locator("header").getByRole("button", { name: "Back to awaiting approval" }).click();
  await expect(waiting).toBeVisible();
  await page.getByRole("button", { name: "Open Chat" }).click();
  await expect(page).toHaveURL(/\/swap-agreement\/flex$/);
  await expect(page.getByRole("link", { name: "Open full conversation" })).toHaveAttribute("href", "/chat?partnerId=b&swapId=flex");
  await page.goto("/swap-agreement/flex");
  await expect(waiting).toBeVisible();

  state.b = "2030-04-10T02:01:00Z";
  state.status = "CONFIRMED";
  await page.clock.fastForward(10000);
  await expect(waiting).toHaveCount(0);
  await page.getByRole("button", { name: "View Swap Tracking" }).click();
  await expect(page).toHaveURL(/\/swap-details\/flex$/);
  await page.goto("/swap-agreement/flex");
  await expect(page).toHaveURL(/\/swap-details\/flex$/);
  expect(state.posts).toEqual([]);
});

test("revised terms clear the waiting state and explicit revisions never approve on a student's behalf", async ({ page }) => {
  const state = await fixture(page);
  const firstApproval = "2030-04-10T02:00:00Z";
  state.a = firstApproval;
  await page.goto("/swap-agreement/flex");
  await expect(page.getByRole("heading", { name: "Awaiting Partner Approval" })).toBeVisible();

  Object.assign(state, { a: null, b: null, version: 2, sessions: 3, proposalBy: "b", proposalAt: firstApproval });
  await page.clock.fastForward(10000);
  await expect(page.getByText("The terms were revised. Review and approve the current agreement.")).toBeVisible();
  const next = page.getByRole("button", { name: "Continue", exact: true });
  await next.click();
  await expect(page.getByLabel("Total Sessions", { exact: true })).toHaveValue("3");
  await expect(page.getByRole("region", { name: "Your partner’s proposal" })).toContainText("3 sessions");

  state.a = firstApproval;
  await page.clock.fastForward(10000);
  await page.getByRole("button", { name: "Revise session plan" }).click();
  await expect(page.getByText("Saving revised terms clears both approvals.")).toBeVisible();
  const propose = page.getByRole("button", { name: "Propose session count" });
  await expect(propose).toBeDisabled();
  await page.getByLabel("Total Sessions", { exact: true }).fill("6");
  await propose.click();
  await expect.poll(() => state.proposalPosts).toEqual([{ sessions: 6, agreementVersion: 2 }]);
  await expect(page.getByText("The terms were revised. Review and approve the current agreement.")).toBeVisible();
  await next.click();
  await expect(page.getByLabel("Total Sessions", { exact: true })).toHaveValue("6");
  expect(state.a).toBeNull();
  expect(state.b).toBeNull();
  expect(state.posts).toEqual([]);

  state.a = firstApproval;
  await page.clock.fastForward(10000);
  await expect(page.getByRole("heading", { name: "Awaiting Partner Approval" })).toBeVisible();
  state.status = "CANCELLED";
  await page.clock.fastForward(10000);
  await expect(page.getByText(/Exchange cancelled. The saved terms and approvals remain available/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Open Chat" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Revise session plan" })).toHaveCount(0);
});

test("an incoming session proposal preserves an unsaved draft and coalesces foreground refreshes", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/swap-agreement/flex");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const count = page.getByLabel("Total Sessions", { exact: true });
  await expect(page.getByRole("region", { name: /proposal/i })).toHaveCount(0);
  await count.fill("5");
  const before = state.detailReads;
  Object.assign(state, { sessions: 3, version: 2, proposalBy: "b", proposalAt: "2030-04-10T02:00:00Z" });
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("pageshow"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByRole("status").filter({ hasText: "Your draft uses a different session count" })).toBeVisible();
  expect(state.detailReads - before).toBe(1);
  await expect(count).toHaveValue("5");
  await page.getByRole("button", { name: "Use proposed count" }).click();
  await expect(count).toHaveValue("3");
  expect(state.posts).toHaveLength(0);
  await count.fill("4");
  await page.getByRole("button", { name: "Propose session count" }).click();
  await expect(page.getByText("Session count saved. Each student approves the terms independently.")).toBeVisible();
  expect(state.proposalPosts).toEqual([{ sessions: 4, agreementVersion: 2 }]);
  expect(state.posts).toHaveLength(0);
});

test("session plan separates saved proposals, draft changes and one-sided approvals", async ({ page }, info) => {
  const state = await fixture(page);
  const savedAt = "2030-04-10T02:00:00Z";
  Object.assign(state, {
    sessions: 1, version: 2, proposalBy: "b", proposalAt: savedAt, b: savedAt,
  });
  await page.goto("/swap-agreement/flex");
  const next = page.getByRole("button", { name: "Continue", exact: true });
  const previous = page.getByRole("button", { name: "Previous Step" });
  await next.click();
  const count = page.getByLabel("Total Sessions", { exact: true });
  const partnerProposal = page.getByRole("region", { name: "Your partner’s proposal" });
  const mismatch = page.getByRole("status").filter({ hasText: "Your draft uses a different session count." });
  const approval = page.getByRole("status").filter({ hasText: "Your partner approved the current terms" });
  await expect(partnerProposal.getByText("1 session", { exact: true })).toBeVisible();
  await expect(approval).toContainText("Review and approve the same terms");
  await expect(mismatch).toHaveCount(0);
  await page.getByRole("button", { name: "Increase total sessions" }).click();
  await expect(partnerProposal.getByText("1 session", { exact: true })).toBeVisible();
  await expect(page.locator("#session-commitment")).toHaveText("2 sessions in your draft");
  await expect(mismatch).toContainText("Saving revised terms clears earlier approvals.");

  for (const dark of [false, true]) {
    await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({
      path: info.outputPath(`proposal-${dark ? "dark" : "light"}.png`),
      fullPage: true,
      animations: "disabled",
    });
  }

  await next.click();
  await page.getByRole("checkbox").check();
  await expect(page.getByRole("button", { name: "Sign Agreement" })).toBeDisabled();
  await previous.click();
  const useSaved = page.getByRole("button", { name: "Use proposed count" });
  await useSaved.focus();
  await page.keyboard.press("Enter");
  await expect(count).toBeFocused();
  await expect(count).toHaveValue("1");
  await expect(mismatch).toHaveCount(0);
  expect(state.posts).toEqual([]);
  expect(state.proposalPosts).toEqual([]);
  expect(state.b).toBe(savedAt);

  await count.fill("3");
  await page.getByRole("button", { name: "Propose session count" }).click();
  const ownProposal = page.getByRole("region", { name: "Your saved proposal" });
  await expect(ownProposal.getByText("3 sessions", { exact: true })).toBeVisible();
  await expect(partnerProposal).toHaveCount(0);
  await expect(approval).toHaveCount(0);
  await expect(mismatch).toHaveCount(0);
  expect(state.proposalPosts).toEqual([{ sessions: 3, agreementVersion: 2 }]);
  expect([state.a, state.b]).toEqual([null, null]);

  await next.click();
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Sign Agreement" }).click();
  await expect(page.getByRole("dialog", { name: "Approval Saved" })).toContainText("approval is pending");
  expect(state.posts).toEqual([{ sessions: 3, agreementVersion: 3, agreedToTerms: true }]);
  expect(state.b).toBeNull();

  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Awaiting Partner Approval" })).toBeVisible();
  await page.getByRole("button", { name: "Open Chat" }).click();
  await expect(page).toHaveURL(/\/swap-agreement\/flex$/);
  await expect(page.getByRole("link", { name: "Open full conversation" })).toHaveAttribute("href", "/chat?partnerId=b&swapId=flex");
});

for (const [caller, theme, partner] of [["a", "light", "b"], ["b", "dark", "a"]]) {
  test(`Session Plan returns from Chat with the ${theme} draft for participant ${caller}`, async ({ page }, info) => {
    const state = await fixture(page);
    state.caller = caller;
    await page.addInitScript(({ caller, theme }) => localStorage.setItem(`theme_${caller}`, theme), { caller, theme });
    await page.goto("/swap-agreement/flex");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    const count = page.getByLabel("Total Sessions", { exact: true });
    await count.fill("6");
    let failMessages = true;
    await page.route(`**/api/chat/conversation/${partner}?**`, route => failMessages
      ? route.fulfill({ status: 503, json: { error: "Synthetic network failure." } })
      : route.fulfill({ json: [] }));
    const openChat = page.getByRole("button", { name: "Open Chat", exact: true });
    const partnerName = caller === "a" ? "Synthetic B" : "Synthetic A";
    const panel = page.getByRole(info.project.name === "mobile" ? "dialog" : "region", { name: `Chat with ${partnerName}`, exact: true });
    await openChat.click();
    await expect(page).toHaveURL(/\/swap-agreement\/flex$/);
    const retry = panel.getByRole("button", { name: "Retry messages" });
    await expect(retry).toBeVisible();
    failMessages = false;
    await retry.click();
    await expect(panel.getByText("No messages in this exchange.")).toBeVisible();
    await expect(panel.getByRole("group", { name: /Quick messages/ }).getByRole("button").first())
      .toHaveText("Hi! When are you available for our skill swap?");
    await expect(count).toHaveValue("6");
    await panel.getByRole("textbox", { name: "Message", exact: true }).fill("Keep this chat draft");
    await page.screenshot({ path: info.outputPath("agreement-floating-chat.png"), animations: "disabled" });
    if (info.project.name !== "mobile") {
      await openChat.focus();
      await openChat.press("Enter");
      await expect(panel).toHaveCount(1);
    }
    await panel.getByRole("button", { name: "Minimize chat" }).click();
    await expect(count).toHaveValue("6");
    await openChat.click();
    await expect(panel).toHaveCount(1);
    await expect(panel.getByRole("textbox", { name: "Message", exact: true })).toHaveValue("Keep this chat draft");
    await panel.getByRole("button", { name: "Close chat" }).click();
    await expect(page).toHaveURL(/\/swap-agreement\/flex$/);
    await expect(count).toHaveValue("6");
    await openChat.click();
    await panel.getByRole("link", { name: "Open full conversation" }).click();
    await expect(page).toHaveURL(new RegExp(`/chat\\?partnerId=${partner}&swapId=flex$`));
    await expect(page.getByRole("textbox", { name: "Message", exact: true })).toHaveValue("Keep this chat draft");
    await page.getByRole("button", { name: "Return", exact: true }).click();
    await expect(page).toHaveURL(/\/swap-agreement\/flex$/);
    await expect(count).toHaveValue("6");
    expect(state.posts).toEqual([]);
    expect(state.proposalPosts).toEqual([]);
  });
}

test("compact session plan supports keyboard editing, step navigation and the selected approval payload",async({page})=>{
  const state=await fixture(page);await page.goto("/swap-agreement/flex");
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  const count=page.getByLabel("Total Sessions",{exact:true}),summary=page.locator("#session-commitment");
  const less=page.getByRole("button",{name:"Decrease total sessions",exact:true}),more=page.getByRole("button",{name:"Increase total sessions",exact:true});
  await expect(count).toHaveValue("1");await expect(summary).toHaveText("1 session in your draft");await expect(less).toBeDisabled();
  await more.focus();await page.keyboard.press("Enter");await expect(count).toHaveValue("2");await expect(summary).toHaveText("2 sessions in your draft");
  await less.focus();await page.keyboard.press("Space");await expect(count).toHaveValue("1");
  await count.fill("3");await count.press("ArrowUp");await expect(count).toHaveValue("4");
  await page.getByRole("button",{name:"Previous Step",exact:true}).click();await page.getByRole("button",{name:"Continue",exact:true}).click();await expect(count).toHaveValue("4");
  await page.getByRole("button",{name:"Continue",exact:true}).click();await page.getByRole("checkbox").check();
  await page.getByRole("button",{name:"Previous Step",exact:true}).click();await more.click();await expect(summary).toHaveText("5 sessions in your draft");
  await page.getByRole("button",{name:"Continue",exact:true}).click();await expect(page.getByRole("checkbox")).not.toBeChecked();
  expect(state.posts).toHaveLength(0);await page.getByRole("checkbox").check();await page.getByRole("button",{name:"Sign Agreement",exact:true}).click();
  await expect.poll(()=>state.posts.length).toBe(1);expect(state.posts[0]).toEqual({sessions:5,agreementVersion:1,agreedToTerms:true});
});

test("session plan retains integer and 1–30 validation for manual values",async({page})=>{
  const state=await fixture(page);await page.goto("/swap-agreement/flex");await page.getByRole("button",{name:"Continue",exact:true}).click();
  const count=page.getByLabel("Total Sessions",{exact:true}),more=page.getByRole("button",{name:"Increase total sessions",exact:true});
  await expect(count).toHaveAttribute("min","1");await expect(count).toHaveAttribute("max","30");
  for(const value of ["","0","31","1.5"]){
    await count.fill(value);await expect(page.locator("#session-commitment")).toHaveText("Choose 1–30 sessions.");
    await page.getByRole("button",{name:"Continue",exact:true}).click();await page.getByRole("checkbox").check();await page.getByRole("button",{name:"Sign Agreement",exact:true}).click();
    await expect(page.getByText(/Please check:\s*Choose 1–30 sessions\./)).toBeVisible();expect(state.posts).toHaveLength(0);
    await page.getByRole("button",{name:"Previous Step",exact:true}).click();await expect(count).toHaveValue(value);
  }
  await count.fill("30");await expect(more).toBeDisabled();await expect(page.locator("#session-commitment")).toHaveText("30 sessions in your draft");
  await page.getByRole("button",{name:"Decrease total sessions",exact:true}).click();await expect(count).toHaveValue("29");
  await count.fill("");await more.click();await expect(count).toHaveValue("1");expect(state.posts).toHaveLength(0);
});

test("session plan stays compact in both themes and preserves existing proposals and historical terms",async({page},info)=>{
  const state=await fixture(page);state.version=3;state.sessions=7;
  await page.goto("/swap-agreement/flex");await page.getByRole("button",{name:"Continue",exact:true}).click();
  const count=page.getByLabel("Total Sessions",{exact:true}),controls=page.getByRole("group",{name:"Total session controls",exact:true});
  await expect(count).toHaveValue("7");await expect(page.getByText("Agreed Session Commitment",{exact:true})).toHaveCount(0);
  await expect(page.getByText("Python Programming Fundamentals",{exact:true})).toBeVisible();await expect(page.getByText("SQL Fundamentals",{exact:true})).toBeVisible();
  for(const width of [320,375,390,430,1280]){
    await page.setViewportSize({width,height:900});
    for(const dark of [false,true]){
      await page.evaluate(d=>document.documentElement.classList.toggle("dark",d),dark);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      const box=(await controls.boundingBox())!;expect(box.width).toBeLessThanOrEqual(200);expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);
      for(const button of await controls.getByRole("button").all())expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(page.locator("#session-commitment")).toHaveText("7 sessions in your draft");
      if(width===320)await page.screenshot({path:info.outputPath(`session-plan-${dark?"dark":"light"}.png`),fullPage:true});
    }
  }
  await page.reload();await page.getByRole("button",{name:"Continue",exact:true}).click();await expect(count).toHaveValue("7");
  state.version=1;state.sessions=4;state.duration=2;await page.reload();await page.getByRole("button",{name:"Continue",exact:true}).click();await expect(count).toHaveValue("4");
  await expect(page.getByText(/These pending terms previously used fixed hours/)).toBeVisible();
  state.duration=null;state.sessions=8;state.a="2030-04-10T02:00:00Z";await page.reload();await expect(page.getByRole("heading",{name:"Awaiting Partner Approval"})).toBeVisible();
  await page.getByRole("button",{name:"Revise session plan"}).click();await expect(count).toHaveValue("8");expect(state.posts).toHaveLength(0);
});
test("calendar saves different individual ranges, rejects invalid ends and retains history on refresh",async({page})=>{
  const state=await fixture(page);state.status="CONFIRMED";state.sessions=5;state.a=state.b="2030-04-10T02:00:00Z";
  await page.goto("/calendar?swapId=flex");const start=page.getByLabel("Date and time (your local time)",{exact:true}),end=page.getByLabel("End date and time (your local time)",{exact:true}),save=page.getByRole("button",{name:"Save Session Schedule",exact:true});
  await start.fill("2030-04-10T12:00");await end.fill("2030-04-10T11:59");await save.click();await expect(page.getByRole("alert")).toContainText("end after its start");expect(state.rows).toHaveLength(0);
  await end.fill("2030-04-10T12:20");await save.click();await expect.poll(()=>state.rows.length).toBe(1);
  await page.getByRole("combobox",{name:"Session number",exact:true}).selectOption("2");await start.fill("2030-04-11T12:00");await end.fill("2030-04-11T13:15");await save.click();await expect.poll(()=>state.rows.length).toBe(2);
  expect(state.rows.map((r:any)=>(Date.parse(r.endsAt)-Date.parse(r.scheduledAt))/60000)).toEqual([20,75]);
  await page.reload();await expect(page.getByRole("heading",{name:"Session 1 with Synthetic Partner",exact:true})).toBeVisible();await expect(page.locator('time[datetime="2030-04-10T04:20:00.000Z"]')).toBeVisible();
  for(const width of [320,375,390,430,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(save).toBeVisible();}
  expect(state.mine).toBe(0);expect(state.theirs).toBe(0);expect(state.status).toBe("CONFIRMED");
  state.rows.push({id:"missing-time",swapId:"flex",sessionNumber:3,scheduledAt:null,endsAt:null,partner:{name:"Synthetic Partner"},exchangeStatus:"CONFIRMED"});
  await page.reload();await expect(page.getByText("Not scheduled yet",{exact:true})).toBeVisible();await expect(page.getByText("Invalid Date",{exact:false})).toHaveCount(0);
});
test("three of five bilateral confirmations display sixty percent without completing the exchange",async({page},info)=>{
  const state=await fixture(page);state.status="CONFIRMED";state.sessions=5;state.mine=state.theirs=3;state.a=state.b="2030-04-10T02:00:00Z";
  state.confirmations = ["a", "b"].flatMap(participantId => [1, 2, 3].map(sessionNumber => ({ participantId, sessionNumber, actualCompletedAt: null })));
  await page.goto("/swap-details/flex");await expect(page.getByRole("progressbar")).toHaveCount(3);for(const bar of await page.getByRole("progressbar").all())await expect(bar).toHaveAttribute("aria-valuenow","60");
  await expect(page.getByRole("heading",{name:"Exchange in progress",exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"Confirm Session 4",exact:true})).toBeEnabled();
  await expect(page.getByText("3 of 5 sessions confirmed by both students")).toBeVisible();
  const history = page.locator("summary").filter({ hasText: "Recorded confirmations (6)" });
  const historyRows = page.getByText("Confirmation recorded; time unavailable", { exact: true });
  await expect(historyRows.first()).toBeHidden();
  await history.focus();
  await page.keyboard.press("Enter");
  await expect(historyRows.last()).toBeVisible();
  await page.screenshot({ path: info.outputPath("tracking-confirmation-history.png"), fullPage: true });
  await page.keyboard.press("Enter");
  await expect(historyRows.first()).toBeHidden();
});
test("historical closed agreements keep saved fixed terms and have no editing controls",async({page})=>{
  const state=await fixture(page);state.status="COMPLETED";state.duration=2;state.a=state.b="2030-04-10T02:00:00Z";
  await page.goto("/swap-agreement/flex");await expect(page.getByText("Hours per session (historical terms)",{exact:true})).toBeVisible();await expect(page.getByText("8 hours per student",{exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"Sign Agreement",exact:true})).toHaveCount(0);
  await page.reload();await expect(page.getByText("8 hours per student",{exact:true})).toBeVisible();expect(state.posts).toHaveLength(0);
});

test("unscheduled participation uses completed-now intent and leaves scheduling untouched",async({page})=>{
  const state=await fixture(page);state.status="CONFIRMED";state.a=state.b="2030-04-10T02:00:00Z";
  await page.goto("/swap-details/flex");
  await page.getByRole("button",{name:"Confirm Session 1",exact:true}).click();
  const dialog=page.getByRole("dialog");
  await expect(dialog.getByLabel("Report an earlier completion time")).toHaveCount(0);
  await expect(dialog.getByLabel("Actual completion time",{exact:true})).toHaveCount(0);
  await expect(dialog.locator('input[type="datetime-local"]')).toHaveCount(0);
  for(const width of [320,375,390,430,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(dialog.getByRole("button",{name:"Confirm Session",exact:true})).toBeVisible();}
  await dialog.getByRole("button",{name:"Confirm Session",exact:true}).click();
  await expect.poll(()=>state.logPosts.length).toBe(1);
  expect(state.logPosts[0]).toEqual({sessionNumber:1,completedNow:true});expect(state.rows).toHaveLength(0);expect(state.theirs).toBe(0);expect(state.status).toBe("CONFIRMED");
  await page.reload();await expect(page.getByRole("button",{name:"Confirm Session 2",exact:true})).toBeEnabled();
});

test("server rejection of unauthorized, duplicate, stale or invalid confirmation never advances either participant", async ({ page }) => {
  const state = await fixture(page); state.status = "CONFIRMED"; state.a = state.b = "2030-04-10T02:00:00Z";
  let rejection = { status: 403, error: "You are not a participant in this exchange." };
  const payloads: unknown[] = [];
  await page.route("**/api/swaps/flex/log-session", route => {
    payloads.push(route.request().postDataJSON());
    return route.fulfill({ status: rejection.status, json: { error: rejection.error } });
  });
  for (const result of [rejection, { status: 409, error: "This session is already confirmed." }, { status: 409, error: "Agreement changed. Refresh before confirming participation." }, { status: 422, error: "Session confirmation is invalid." }]) {
    rejection = result;
    await page.goto("/swap-details/flex");
    await page.getByRole("button", { name: "Confirm Session 1", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Confirm Session", exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText(result.error);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByRole("progressbar", { name: "Your Confirmations", exact: true })).toHaveAttribute("aria-valuenow", "0");
    await expect(page.getByRole("progressbar", { name: "Partner Confirmations", exact: true })).toHaveAttribute("aria-valuenow", "0");
    expect(state.mine).toBe(0); expect(state.theirs).toBe(0); expect(state.rows).toHaveLength(0);
  }
  expect(payloads).toEqual(Array.from({ length: 4 }, () => ({ sessionNumber: 1, completedNow: true })));
});

test("completion dialog has branded actions and a usable close target in both themes",async({page},info)=>{
  const state=await fixture(page);state.status="CONFIRMED";state.a=state.b="2030-04-10T02:00:00Z";
  await page.setViewportSize({width:320,height:740});await page.goto("/swap-details/flex");
  await page.getByRole("button",{name:"Confirm Session 1",exact:true}).click();
  const dialog=page.getByRole("dialog");
  await expect(dialog.getByLabel("Report an earlier completion time")).toHaveCount(0);
  await expect(dialog.getByLabel("Actual completion time",{exact:true})).toHaveCount(0);
  await expect.poll(()=>dialog.evaluate(el=>getComputedStyle(el).opacity)).toBe("1");
  await page.screenshot({path:info.outputPath("completion-dialog-review.png")});
  await page.mouse.move(0, 0);
  const close=dialog.getByRole("button",{name:"Close",exact:true});
  const box=await close.boundingBox();expect(box!.width).toBeGreaterThanOrEqual(32);expect(box!.height).toBeGreaterThanOrEqual(32);
  for(const dark of [false,true]){
    await page.evaluate(d=>document.documentElement.classList.toggle("dark",d),dark);
    await expect.poll(() => dialog.getByRole("button",{name:"Confirm Session",exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(await page.evaluate(()=>{const sample=document.createElement("span");sample.style.backgroundColor="var(--color-blue-600)";document.body.append(sample);const color=getComputedStyle(sample).backgroundColor;sample.remove();return color;}));
    expect(await dialog.evaluate(el=>el.scrollHeight<=el.clientHeight)).toBe(true);
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
  await page.keyboard.press("Escape");await expect(dialog).toHaveCount(0);expect(state.logPosts).toHaveLength(0);
  await expect(page.getByRole("button",{name:"Confirm Session 1",exact:true})).toBeFocused();
});

test("last session confirmation restores focus to its section heading when its opener disappears",async({page})=>{
  const state=await fixture(page);state.status="CONFIRMED";state.sessions=1;state.a=state.b="2030-04-10T02:00:00Z";
  await page.goto("/swap-details/flex");await page.getByRole("button",{name:"Confirm Session 1",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Confirm Session",exact:true}).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Confirm Session 1",exact:true})).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Session Progress",exact:true})).toBeFocused();
  expect(state.logPosts).toEqual([{sessionNumber:1,completedNow:true}]);expect(state.mine).toBe(1);expect(state.theirs).toBe(0);expect(state.status).toBe("CONFIRMED");
});

test("confirmation dialog respects reduced motion",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});const state=await fixture(page);state.status="CONFIRMED";state.a=state.b="2030-04-10T02:00:00Z";
  await page.goto("/swap-details/flex");await page.getByRole("button",{name:"Confirm Session 1",exact:true}).click();
  const dialog=page.getByRole("dialog");await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(el=>getComputedStyle(el).animationName)).toBe("none");
  expect(await page.locator('[data-slot="dialog-overlay"]').evaluate(el=>getComputedStyle(el).animationName)).toBe("none");
  await page.keyboard.press("Escape");await expect(dialog).toHaveCount(0);
});


test("Session Plan emerald text has the requested scoped colors and readable contrast in both themes",async({page})=>{
  await fixture(page);await page.goto("/swap-agreement/flex");await page.getByRole("button",{name:"Continue",exact:true}).click();
  const label=page.getByText("You Learn",{exact:true}),skill=label.locator("..").getByText("SQL Fundamentals",{exact:true});
  for(const dark of [false,true]){
    await page.evaluate(d=>document.documentElement.classList.toggle("dark",d),dark);
    // Wait for existing global theme transitions before measuring contrast.
    for(const [element,token] of [[label,dark?"emerald-400":"emerald-700"],[skill,dark?"emerald-400":"emerald-800"]] as const){
      const read=()=>element.evaluate((el,token)=>{
        const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d")!;
        const rgba=(color:string)=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};
        const sample=document.createElement("span");sample.style.color=`var(--color-${token})`;document.body.append(sample);const expected=rgba(getComputedStyle(sample).color);sample.remove();
        let bg=[255,255,255];const ancestors:Element[]=[];for(let node:Element|null=el;node;node=node.parentElement)ancestors.unshift(node);
        for(const node of ancestors){const c=rgba(getComputedStyle(node).backgroundColor),a=c[3]/255;bg=bg.map((v,i)=>c[i]*a+v*(1-a));}
        const fg=rgba(getComputedStyle(el).color);
        const luminance=(c:number[])=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
        const a=luminance(fg),b=luminance(bg);
        return {matches:fg.every((v,i)=>v===expected[i]),contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
      },token);
      await expect.poll(async()=>(await read()).matches).toBe(true);
      await expect.poll(async()=>(await read()).contrast).toBeGreaterThanOrEqual(4.5);
      console.log(`Session Plan ${dark?"dark":"light"} ${token} contrast ${(await read()).contrast.toFixed(2)}:1`);
    }
  }
});

test("partial participation locks only those sessions including unscheduled participation from either student",async({page})=>{
  const state=await fixture(page);state.status="CONFIRMED";state.sessions=3;state.a=state.b="2030-04-10T02:00:00Z";
  for(const participant of ["mine","theirs"]){
    state.mine=state.theirs=0;state[participant]=2;
    await page.goto("/swap-details/flex");await expect(page.getByRole("button",{name:"Schedule Sessions",exact:true})).toHaveCount(0);
    // Retained scheduling compatibility is tested through its historical URL,
    // not as a required step of the ordinary exchange journey.
    await page.goto("/calendar?swapId=flex");
    await expect(page.getByRole("combobox",{name:"Session number",exact:true})).toHaveValue("3");
    for(const n of [1,2])await expect(page.getByRole("option",{name:`Session ${n} — acknowledged, locked`,exact:true})).toBeDisabled();
    await expect(page.getByText("Participation recorded without a schedule:",{exact:false})).toContainText("Session 1, Session 2");
    await expect(page.getByRole("button",{name:"Save Session Schedule",exact:true})).toBeEnabled();
    expect(state.schedulePosts).toHaveLength(0);expect(state.rows).toHaveLength(0);expect(state.status).toBe("CONFIRMED");
  }
  // A session-level flag also locks that row independently of counter refresh.
  state.mine=state.theirs=0;state.rows=[{id:"scheduled",swapId:"flex",sessionNumber:1,scheduledAt:"2030-04-10T04:00:00Z",endsAt:"2030-04-10T04:30:00Z",confirmedByPartner:true,partner:{name:"Synthetic Partner"},exchangeStatus:"CONFIRMED"}];
  await page.reload();await expect(page.getByRole("combobox",{name:"Session number",exact:true})).toHaveValue("2");
  await expect(page.locator('time[datetime="2030-04-10T04:30:00Z"]')).toBeVisible();
});

test("saved session history remains accessible with independent confirmations and locked schedules",async({page})=>{
  const state=await fixture(page);state.status="CONFIRMED";state.sessions=3;state.a=state.b="2030-04-10T02:00:00Z";
  state.rows=[{id:"saved",swapId:"flex",sessionNumber:1,scheduledAt:"2030-04-10T02:00:00Z",endsAt:"2030-04-10T02:20:00Z",meetingLink:"https://example.invalid/original",partner:{name:"Synthetic Partner"},exchangeStatus:"CONFIRMED",confirmedByMe:false,confirmedByPartner:true}];
  const before=JSON.stringify(state.rows);
  for(const [mine,theirs] of [[3,0],[0,3],[3,3]]){
    Object.assign(state,{mine,theirs});await page.goto("/swap-details/flex");
    await expect(page.getByRole("button",{name:"Schedule Sessions",exact:true})).toHaveCount(0);
    if(mine===0)await expect(page.getByRole("button",{name:"Confirm Session 1",exact:true})).toBeEnabled();
    await page.getByRole("link",{name:"View saved session history",exact:true}).click();
    await expect(page.getByText("All agreed sessions have recorded participation.",{exact:false})).toBeVisible();
    await expect(page.getByRole("button",{name:"Save Session Schedule",exact:true})).toBeDisabled();
    await expect(page.getByLabel("Date and time (your local time)",{exact:true})).toBeDisabled();
    await expect(page.getByLabel("HTTPS meeting link (optional)",{exact:true})).toBeDisabled();
    await expect(page.locator('time[datetime="2030-04-10T02:20:00Z"]')).toBeVisible();
    await page.reload();await expect(page.getByRole("button",{name:"Save Session Schedule",exact:true})).toBeDisabled();
    await page.goto("/swap-agreement/flex?view=saved");await expect(page.getByRole("link",{name:"View saved session history",exact:true})).toBeVisible();
    await expect(page.getByRole("button",{name:"Schedule Later",exact:true})).toHaveCount(0);
    expect(state.status).toBe("CONFIRMED");expect(state.schedulePosts).toHaveLength(0);expect(state.logPosts).toHaveLength(0);expect(JSON.stringify(state.rows)).toBe(before);
  }
});

test("stale calendar rechecks participation before saving and refresh selects the next eligible session",async({page})=>{
  const state=await fixture(page);state.status="CONFIRMED";state.a=state.b="2030-04-10T02:00:00Z";
  await page.goto("/calendar?swapId=flex");await page.getByLabel("Date and time (your local time)",{exact:true}).fill("2030-04-10T12:00");
  await page.getByLabel("End date and time (your local time)",{exact:true}).fill("2030-04-10T12:30");state.theirs=1;
  await page.getByRole("button",{name:"Save Session Schedule",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("acknowledged session cannot be rescheduled");expect(state.schedulePosts).toHaveLength(0);
  await page.getByRole("button",{name:"Refresh calendar",exact:true}).click();
  await expect(page.getByRole("combobox",{name:"Session number",exact:true})).toHaveValue("2");await expect(page.getByLabel("Date and time (your local time)",{exact:true})).toHaveValue("");
  await page.getByLabel("Date and time (your local time)",{exact:true}).fill("2030-04-10T12:00");await page.getByLabel("End date and time (your local time)",{exact:true}).fill("2030-04-10T12:30");
  await page.getByRole("button",{name:"Save Session Schedule",exact:true}).click();await expect.poll(()=>state.schedulePosts.length).toBe(1);
  expect(state.schedulePosts[0].sessionNumber).toBe(2);expect(state.mine).toBe(0);expect(state.theirs).toBe(1);expect(state.rows).toHaveLength(1);
});

 test("completed-now confirmation ignores the client clock and keeps independent progress",async({page})=>{
  const state=await fixture(page);state.status="CONFIRMED";state.a=state.b="2030-04-10T02:00:00Z";
  await page.goto("/swap-details/flex");await page.getByRole("button",{name:"Confirm Session 1",exact:true}).click();const dialog=page.getByRole("dialog");
  await expect(dialog).toContainText("Your partner must confirm separately.");await expect(dialog.getByLabel("Actual completion time",{exact:true})).toHaveCount(0);
  await page.clock.setSystemTime(new Date("2040-01-01T00:00:00Z"));await dialog.getByRole("button",{name:"Confirm Session",exact:true}).click();
  await expect.poll(()=>state.logPosts.length).toBe(1);expect(state.logPosts[0]).toEqual({sessionNumber:1,completedNow:true});expect(state.theirs).toBe(0);expect(state.rows).toHaveLength(0);expect(state.status).toBe("CONFIRMED");
});

test("Chat Return keeps the exact Swap Tracking entry", async ({ page }, info) => {
  const state = await fixture(page);
  state.status = "CONFIRMED";
  state.a = state.b = "2030-04-10T02:00:00Z";
  await page.goto("/swap-details/flex?source=fixture");
  await page.getByRole("button", { name: "Open Chat", exact: true }).click();
  await expect(page).toHaveURL(/\/swap-details\/flex\?source=fixture$/);
  await page.getByRole("link", { name: "Open full conversation" }).click();
  await expect(page).toHaveURL(/\/chat\?partnerId=b&swapId=flex$/);
  const back = page.getByRole("button", { name: "Return", exact: true });
  if (info.project.name === "mobile") {
    await back.click();
    await expect(page.getByRole("searchbox", { name: "Search conversations" })).toBeVisible();
  }
  await back.click();
  await expect(page).toHaveURL(/\/swap-details\/flex\?source=fixture$/);
});
