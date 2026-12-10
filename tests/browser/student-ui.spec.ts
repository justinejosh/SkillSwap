import { test, expect, Page } from "@playwright/test";
import { advancePractice, initialPractice } from "../../src/app/lib/practiceExchange";
import { readFileSync } from "node:fs";

async function fixture(page: Page, status="COMPLETED", theme?: "light"|"dark") {
  const me={id:"student-a",name:"Synthetic Student",role:"USER",bio:"",avatarUrl:null};
  const partner={id:"student-b",name:"Synthetic Partner With A Very Long Name For Responsive Testing",bio:"",avatarUrl:null};
  const state:any={status,version:1,myReview:null,partnerReviewSubmitted:false,posts:0,agreementPosts:0,activeUser:me,requestPosts:0};
  const profile={...me,email:"fixturelag@fixture.test",program:null,yearLevel:null,department:null,offeredSkills:[],wantedSkills:[],metrics:{averageRating:null,ratingCount:0,completedSwaps:0}};
  const swap=()=>({id:"swap-a",requesterId:me.id,receiverId:partner.id,me,partner,requester:me,receiver:partner,offeredSkill:{id:"python",name:"Python Programming Fundamentals"},wantedSkill:{id:"java",name:"Java Programming Fundamentals"},status:state.status,integrityVerified:true,agreementVersion:state.version,duration:1,sessions:2,requesterSessions:2,receiverSessions:state.receiverSessions??2,requesterApprovedAt:state.status==="PENDING_AGREEMENT"?null:"2026-11-14T01:00:00Z",receiverApprovedAt:state.status==="PENDING_AGREEMENT"?null:"2026-11-14T01:01:00Z",canReview:state.status==="CONFIRMED"&&!state.myReview,reviewSummary:{myReview:state.myReview,partnerSubmitted:state.partnerReviewSubmitted}});
  await page.addInitScript(({theme})=>{if(!localStorage.getItem("knoxite_token")){localStorage.setItem("knoxite_token","synthetic-session");localStorage.setItem("knoxite_user",JSON.stringify({id:"student-a",role:"USER"}));}if(theme&&!localStorage.getItem("theme_student-a"))localStorage.setItem("theme_student-a",theme);(localStorage.setItem("knoxite:onboarding:v1:student-a", "true"), localStorage.setItem("knoxite:onboarding:v1:student-b", "true"));},{theme});
  await page.route("**/*",async route=>{
    const u=new URL(route.request().url()),method=route.request().method();
    if(u.origin==="http://127.0.0.1:5174")return route.continue();
    if(u.origin!=="http://127.0.0.1:5009")return route.abort();
    if(u.pathname.replace(/\/$/,"")==="/api/profile")return route.fulfill({json:{...profile,...state.activeUser}});
    if(u.pathname==="/api/auth/login"){state.activeUser={...partner,role:"USER",email:"fixture-b@fixture.test"};return route.fulfill({json:{token:"synthetic-b",user:state.activeUser}});}
    if(u.pathname==="/api/auth/logout")return route.fulfill({json:{message:"Signed out"}});
    if(u.pathname.startsWith("/api/users/"))return route.fulfill({json:{...profile,id:u.pathname.split("/")[3]}});
    if(u.pathname==="/api/auth/session-status")return route.fulfill({json:{enabled:false}});
    if(u.pathname==="/api/swaps/swap-a")return route.fulfill({json:{...swap(),sessionConfirmations:state.sessionConfirmations}});
    if(u.pathname==="/api/swaps")return route.fulfill({json:state.swaps||[]});
    if(u.pathname==="/api/swap-requests")return route.fulfill({json:[{id:"request-a",requesterId:me.id,receiverId:partner.id,requester:me,receiver:partner,status:"ACCEPTED",offeredSkill:swap().offeredSkill,wantedSkill:swap().wantedSkill,linkedSwap:{id:"swap-a",status:state.status},createdAt:new Date().toISOString()}]});
    if(u.pathname==="/api/reputation/submit"&&method==="POST") {state.posts++;const body=route.request().postDataJSON();state.myReview={id:"review-a",rating:body.rating,comment:body.comment,isValidated:true};return route.fulfill({json:state.myReview});}
    if(u.pathname==="/api/swaps/swap-a/agreement"&&method==="POST"){state.agreementPosts++;return route.fulfill({status:409,json:{error:"Agreement is closed."}});}
    if(u.pathname==="/api/auth/providers")return route.fulfill({json:{google:{enabled:false}}});
    if(u.pathname==="/api/leaderboard")return route.fulfill({json:{topMentors:[],viewer:{eligible:false}}});
    if((u.pathname==="/api/matches"||u.pathname==="/api/matches/hub"))return route.fulfill({json:state.matches||[]});
    if(u.pathname==="/api/academic-options")return route.fulfill({json:{programs:[],yearLevels:[]}});
    if(u.pathname==="/api/swaps/request"){state.requestPosts++;return route.fulfill({status:409,json:{error:"An exchange with this student is already pending or active."}});}
    if(u.pathname==="/api/profile/skill-catalog")return route.fulfill({json:{presets:[]}});
    if(u.pathname==="/api/swaps/cancel/swap/swap-a"&&method==="DELETE"){
      state.cancellations=(state.cancellations||0)+1;
      if(state.cancelFailure)return route.fulfill({status:409,json:{error:"Exchange changed. Refresh before trying again."}});
      state.status="CANCELLED";return route.fulfill({json:{message:"Exchange cancelled"}});
    }
    return route.fulfill({json:[]});
  });return state;
}

test("dashboard exchange links and account dropdown support keyboard navigation",async({page})=>{
  const state=await fixture(page,"CONFIRMED","light");
  state.swaps=[{id:"swap-a",status:"CONFIRMED",requesterId:"student-a",receiverId:"student-b",requester:state.activeUser,receiver:{id:"student-b",name:"Synthetic Partner"},sessions:3,requesterSessions:1,receiverSessions:0,offeredSkill:{name:"Python Programming Fundamentals"},wantedSkill:{name:"Java Programming Fundamentals"}}];
  await page.goto("/dashboard");
  const trigger=page.getByTitle("Account Menu",{exact:true});
  await trigger.focus();await page.keyboard.press("Enter");await expect(trigger).toHaveAttribute("aria-expanded","true");
  await page.keyboard.press("Tab");await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();await expect(trigger).toHaveAttribute("aria-expanded","false");
  const exchange=page.getByRole("link",{name:"Track Exchange",exact:true});
  await expect(exchange).toBeVisible();await exchange.focus();await page.keyboard.press("Enter");await expect(page).toHaveURL(/\/swap-details\/swap-a$/);
});

test("exchange cancellation requires explicit confirmation and retains actionable errors",async({page})=>{
  const state=await fixture(page,"CONFIRMED","dark");
  state.receiverSessions=1;
  let nativeDialogs=0;page.on("dialog",async dialog=>{nativeDialogs++;await dialog.dismiss();});
  await page.goto("/swap-details/swap-a");
  await page.getByRole("button",{name:"Cancel Exchange",exact:true}).click();
  const dialog=page.getByRole("alertdialog");
  await expect(dialog).toContainText("agreement, sessions and reviews will remain");expect(state.cancellations||0).toBe(0);
  await dialog.getByRole("button",{name:"Keep Exchange",exact:true}).click();await expect(dialog).toHaveCount(0);await expect(page.getByRole("button",{name:"Cancel Exchange",exact:true})).toBeFocused();
  await page.getByRole("button",{name:"Cancel Exchange",exact:true}).click();state.cancelFailure=true;
  await dialog.getByRole("button",{name:"Cancel Exchange",exact:true}).click();await expect(dialog.getByRole("alert")).toContainText("Refresh before trying again");
  await expect(dialog.getByRole("button",{name:"Cancel Exchange",exact:true})).toBeEnabled();state.cancelFailure=false;
  await dialog.getByRole("button",{name:"Cancel Exchange",exact:true}).click();await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Cancel Exchange",exact:true})).toHaveCount(0);expect(state.cancellations).toBe(2);expect(nativeDialogs).toBe(0);
});
test("closed agreement has no finalize wizard or signing controls",async({page})=>{
  await fixture(page);await page.goto("/swap-agreement/swap-a");
  await expect(page.getByText("Finalize Swap",{exact:true})).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Skill Swap Agreement",exact:true})).toBeVisible();
  await expect(page.getByRole("spinbutton")).toHaveCount(0);
});

test("peer reporting remains visible while direct self-report is disabled",async({page})=>{
  await fixture(page);
  await page.route("**/api/users/student-b/profile", route => route.fulfill({ json: {
    id: "student-b", name: "Synthetic Peer", avatarUrl: null, offeredSkills: [], wantedSkills: [],
    metrics: { averageRating: null, ratingCount: 0, completedSwaps: 0 },
  } }));
  await page.goto("/students/student-b");
  await page.getByRole("link",{name:"Report a concern about this student"}).click();
  await expect(page.getByRole("region", { name: "Reported student" })).toContainText("Synthetic Peer");
  await page.goto("/report?userId=STUDENT-A");await expect(page.getByRole("button",{name:"Submit Report",exact:false})).toBeDisabled();
  await expect(page.getByText(/You cannot report your own account/)).toBeVisible();
});

for(const status of ["CANCELLED","REJECTED","WITHDRAWN","CONFIRMED"]){
  test(`${status} saved agreement is read-only after direct loading, refresh and back`,async({page})=>{
    const state=await fixture(page,status);await page.goto("/swap-agreement/swap-a?view=saved");
    await expect(page.getByRole("heading",{name:"Skill Swap Agreement",exact:true})).toBeVisible();await expect(page.getByRole("spinbutton")).toHaveCount(0);await expect(page.getByRole("checkbox")).toHaveCount(0);
    if(status==="CONFIRMED")await expect(page.getByText(/exchange is active/)).toBeVisible();
    await page.reload();await expect(page.getByText(/Agreement version 1/)).toBeVisible();
    await page.getByRole("button",{name:"Back to Swap Tracking",exact:true}).click();await page.goBack();await expect(page.getByRole("spinbutton")).toHaveCount(0);expect(state.agreementPosts).toBe(0);
  });
}

test("stale signing tab checks current status before posting and renders closed terms",async({page})=>{
  const state=await fixture(page,"PENDING_AGREEMENT");await page.goto("/swap-agreement/swap-a");
  await page.getByRole("button",{name:"Continue",exact:true}).click();await page.getByLabel("Total Sessions",{exact:true}).fill("3");await page.getByRole("button",{name:"Continue",exact:true}).click();await page.getByRole("checkbox").check();
  state.status="COMPLETED";
  await page.getByRole("button",{name:"Sign Agreement",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Skill Swap Agreement",exact:true})).toBeVisible();await expect(page.getByRole("alert")).toContainText("agreement changed");await expect(page.getByRole("spinbutton")).toHaveCount(0);expect(state.agreementPosts).toBe(0);
});

test("pending approval notices update on focus and completed notifications open historical agreement",async({page})=>{
  const state=await fixture(page,"PENDING_AGREEMENT");await page.goto("/swap-agreement/swap-a");await expect(page.getByRole("button",{name:"Continue",exact:true})).toBeVisible();state.status="COMPLETED";
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));await expect(page.getByRole("heading",{name:"Skill Swap Agreement",exact:true})).toBeVisible();
  await page.goto("/notification");await page.getByRole("tab",{name:/History/}).click();await expect(page.getByText("Completed",{exact:true})).toBeVisible();
  await expect(page.getByRole("link",{name:"Review Agreement",exact:true})).toHaveCount(0);await page.getByRole("button",{name:"View Agreement",exact:true}).click();await expect(page.getByRole("heading",{name:"Skill Swap Agreement",exact:true})).toBeVisible();
});

for(const theme of ["light","dark"] as const){
  test(`${theme}: rating, saved review, completion, focus and responsive layout`,async({page},info)=>{
    const state=await fixture(page,"CONFIRMED",theme);
    state.sessionConfirmations=[1,2].flatMap(sessionNumber=>["student-a","student-b"].map(participantId=>({
      sessionNumber,participantId,confirmedAt:"2026-11-14T03:00:00Z",
    })));
    await page.goto("/reputation?swapId=swap-a&partnerId=forged-recipient");
    await expect(page.getByRole("button",{name:"Submit Review",exact:true})).toBeDisabled();
    await page.getByRole("radio",{name:"3 out of 5 stars"}).focus();await page.keyboard.press("Space");await expect(page.getByRole("radio",{name:"3 out of 5 stars"})).toBeChecked();
    const textarea=page.getByLabel("Comment (optional)");await textarea.fill("Synthetic evaluation, never saved to a shared database.");await textarea.focus();
    expect(await textarea.evaluate(el=>getComputedStyle(el).outlineStyle)).not.toBe("none");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath(`evaluation-${theme}.png`),fullPage:true});
    await page.getByRole("button",{name:"Submit Review",exact:true}).click();await expect(page.getByRole("heading",{name:"Your review submitted"})).toBeVisible();expect(state.posts).toBe(1);
    await page.reload();await expect(page.getByText("Waiting for your partner's review. Your review is saved.",{exact:true})).toBeVisible();await expect(page.getByRole("radio")).toHaveCount(0);
    state.status="COMPLETED";state.partnerReviewSubmitted=true;await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await expect(page.getByRole("heading",{name:"Exchange Completed",exact:true})).toBeVisible();
    await expect(page.getByText("Your completed exchange is recorded in your exchange history.",{exact:true})).toBeVisible();
    await expect(page.getByText("2/2",{exact:true})).toHaveCount(2);
    expect(state.posts).toBe(1);
  });
  test(`${theme}: preference survives routes, refresh, back and forward`,async({page})=>{
    // Seven document navigations, seven reloads and Back/Forward share this budget.
    test.setTimeout(45000);
    await fixture(page,"COMPLETED",theme);
    for(const route of ["/dashboard","/swap-agreement/swap-a","/swap-details/swap-a","/reputation?swapId=swap-a","/students/student-b","/profile","/notification"]){
      await page.goto(route);await expect(page.locator("html")).toHaveCSS("color-scheme",theme);await page.reload();await expect(page.locator("html")).toHaveCSS("color-scheme",theme);await expect(page.locator("html")).toHaveClass(theme==="dark"?/dark/:/^(?!.*dark)/);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    }
    await page.goBack();await expect(page.locator("html")).toHaveCSS("color-scheme",theme);await expect(page.locator("html")).toHaveClass(theme==="dark"?/dark/:/^(?!.*dark)/);await page.goForward();await expect(page.locator("html")).toHaveCSS("color-scheme",theme);await expect(page.locator("html")).toHaveClass(theme==="dark"?/dark/:/^(?!.*dark)/);
  });
}

test("profile toggle syncs two tabs and keeps separate account preferences after logout/login",async({page,context})=>{
  await fixture(page,"COMPLETED","light");const second=await context.newPage();await fixture(second,"COMPLETED","light");
  await page.goto("/dashboard");await second.goto("/swap-agreement/swap-a");await page.getByTitle("Account Menu",{exact:true}).click();await page.getByRole("button",{name:"Dark Mode",exact:true}).click();
  await expect(page.getByRole("button",{name:"Dark Mode",exact:true})).toHaveAttribute("aria-pressed","true");await expect(second.locator("html")).toHaveClass(/dark/);await second.reload();await expect(second.locator("html")).toHaveClass(/dark/);
  await page.evaluate(()=>localStorage.setItem("theme_student-b","light"));
  await page.getByRole("button",{name:"Log Out",exact:true}).click();
  await page.getByRole("alertdialog",{name:"Sign out of Knoxite?"}).getByRole("button",{name:"Sign out",exact:true}).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await page.goto("/login");await page.getByLabel("Email Address",{exact:true}).fill("fixture-b@fixture.test");await page.getByLabel("Password",{exact:true}).fill("synthetic-password-not-a-real-credential");await page.getByRole("button",{name:"Sign in",exact:true}).click();await expect(page).toHaveURL(/dashboard/);await expect(page.locator("html")).not.toHaveClass(/dark/);await expect(second.locator("html")).not.toHaveClass(/dark/);
  expect(await page.evaluate(()=>({a:localStorage.getItem("theme_student-a"),b:localStorage.getItem("theme_student-b")}))).toEqual({a:"dark",b:"light"});
});

test("public pages stay light and the same student regains dark mode after signing in", async ({ page }) => {
  const state = await fixture(page, "COMPLETED", "dark");
  await page.route("**/api/auth/login", route => route.fulfill({ json: { token: "synthetic-same-account", user: state.activeUser } }));
  const root = page.locator("html");
  for (const path of ["/", "/login", "/signup", "/recover-account", "/reset-password"]) {
    await page.goto(path);
    await expect(root).toHaveCSS("color-scheme", "light");
    await page.reload();
    await expect(root).toHaveCSS("color-scheme", "light");
    await expect(root).not.toHaveClass(/\bdark\b/);
  }
  await page.goto("/dashboard");
  await expect(root).toHaveCSS("color-scheme", "dark");
  await page.getByTitle("Account Menu", { exact: true }).click();
  const toggle = page.getByRole("button", { name: "Dark Mode", exact: true });
  await toggle.click();
  await expect(root).toHaveCSS("color-scheme", "light");
  await toggle.click();
  await expect(root).toHaveCSS("color-scheme", "dark");
  await page.getByRole("button", { name: "Log Out", exact: true }).click();
  await page.getByRole("alertdialog", { name: "Sign out of Knoxite?" }).getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(root).toHaveCSS("color-scheme", "light");
  expect(await page.evaluate(() => localStorage.getItem("theme_student-a"))).toBe("dark");
  await page.getByLabel("Email Address", { exact: true }).fill("fixturelag@fixture.test");
  await page.getByLabel("Password", { exact: true }).fill("synthetic-password-not-a-real-credential");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(root).toHaveCSS("color-scheme", "dark");
});

test("My Skills lists published Basic assessments beyond offered skills and preserves meaningful history", async ({ page }) => {
  const state = await fixture(page, "COMPLETED", "dark");
  await page.setViewportSize({ width: 320, height: 640 });
  state.activeUser.offeredSkills = [
    { id: "python", offeringId: "a", name: "Python", tier: "NOT_ASSESSED", basicAvailable: true, basicStartEligible: true, hasAssessmentHistory: false },
    { id: "drawing", offeringId: "b", name: "Drawing", tier: "NOT_ASSESSED", basicAvailable: false, hasAssessmentHistory: false },
    { id: "writing", offeringId: "c", name: "Writing", tier: "NOT_ASSESSED" },
    { id: "weaving", offeringId: "d", name: "Weaving", tier: "VERIFIED", basicAvailable: false, hasAssessmentHistory: true },
    { id: "music", offeringId: "e", name: "Music", tier: "AMATEUR", basicAvailable: false, hasAssessmentHistory: true },
  ].map(skill => ({ ...skill, category: "technology" }));
  const extraLookups: string[] = [];
  page.on("request", request => {
    if (/\/api\/(assessments|profile\/skill-catalog)(?:\/|$)/.test(new URL(request.url()).pathname)) extraLookups.push(request.url());
  });
  let result: "failed" | "published" | "empty" = "published";
  let release!: () => void;
  const loading = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/assessments/availability", async route => {
    await loading;
    if (result === "failed") return route.fulfill({ status: 503, json: { error: "Unavailable" } });
    return route.fulfill({ json: { skills: result === "empty" ? [] : [
      { id: "python", name: "Python", category: "technology" },
      { id: "sql", name: "SQL", category: "technology" },
    ] } });
  });
  await page.goto("/my-skills");
  await expect(page.getByText(/Basic assessments are optional/)).toBeHidden();
  await expect(page.getByRole("link", { name: "Take Assessment", exact: true })).toHaveCount(1);
  await expect(page.getByText("No assessment has been published for this skill.", { exact: true })).toHaveCount(3);
  await expect(page.getByText("Assessment availability could not be checked.", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Not Assessed", { exact: true })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Assessment History" })).toHaveCount(0);
  await expect(page.getByText("Verified", { exact: true })).toBeVisible();
  await expect(page.getByText("Amateur", { exact: true })).toBeVisible();
  expect(extraLookups).toEqual([]);
  const summary = page.locator("summary").filter({ hasText: "About skills" });
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Basic assessments are optional/)).toBeVisible();
  const trigger = page.getByRole("button", { name: "View available assessments" });
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Available Basic assessments" });
  await expect(dialog.getByRole("status")).toContainText("Loading");
  release();
  await expect(dialog.getByRole("status")).toHaveText("2 available assessments");
  await expect(dialog.getByRole("listitem")).toHaveCount(2);
  await expect(dialog.getByText("SQL", { exact: true })).toBeVisible();
  expect(extraLookups).toHaveLength(1);
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  result = "failed";
  await trigger.click();
  await expect(dialog.getByRole("alert")).toContainText("could not be loaded");
  await expect(dialog.getByText("No Basic assessments are currently published.")).toHaveCount(0);
  result = "empty";
  await dialog.getByRole("button", { name: "Retry" }).click();
  await expect(dialog.getByRole("status")).toHaveText("0 available assessments");
  await expect(dialog.getByText("No Basic assessments are currently published.")).toBeVisible();
});

test("My Skills uses published availability, retake eligibility and genuine history for each card", async ({ page }, info) => {
  const state = await fixture(page);
  const base = { category: "technology", tier: "NOT_ASSESSED", basicAvailable: true,
    basicStartEligible: false, activeBasicAttemptId: null, hasAssessmentHistory: false };
  state.activeUser.offeredSkills = [
    { ...base, id: "ready", offeringId: "ready", name: "Python Programming Fundamentals", basicStartEligible: true },
    { ...base, id: "failed", offeringId: "failed", name: "Java Programming Fundamentals With a Long Workshop Title",
      hasAssessmentHistory: true, basicNextEligibleAt: "2030-04-12T00:00:00Z" },
    { ...base, id: "resume", offeringId: "resume", name: "JavaScript Fundamentals", activeBasicAttemptId: "pinned" },
    { ...base, id: "passed", offeringId: "passed", name: "Web Fundamentals", hasAssessmentHistory: true, tier: "AMATEUR" },
    { ...base, id: "retired", offeringId: "retired", name: "Historical Weaving", basicAvailable: false, tier: "VERIFIED", hasAssessmentHistory: true },
    { ...base, id: "unavailable", offeringId: "unavailable", name: "Basic Japanese Conversation", basicAvailable: false, category: "language" },
  ];
  state.activeUser.wantedSkills = [{ ...base, id: "wanted", name: "SQL Fundamentals" }];
  await page.goto("/my-skills");
  const card = (name: string | RegExp) => page.getByRole("article", { name });
  const take = "Take Assessment", resume = "Resume Assessment", history = "Assessment History";
  const ready = card("Python Programming Fundamentals");
  await expect(ready.getByRole("link", { name: take })).toHaveAttribute("href", "/assessments/offerings/ready");
  await expect(ready.getByRole("link", { name: history })).toHaveCount(0);
  const failed = card(/Java Programming Fundamentals/);
  await expect(failed.getByText(/Available again/)).toBeVisible();
  await expect(failed.getByRole("link", { name: take })).toHaveCount(0);
  await expect(failed.getByRole("link", { name: history })).toHaveAttribute("href", "/assessments/offerings/failed");
  const active = card("JavaScript Fundamentals");
  await expect(active.getByRole("link", { name: resume })).toHaveAttribute("href", "/assessments/pinned");
  await expect(active.getByRole("link", { name: take })).toHaveCount(0);
  await expect(active.getByRole("link", { name: history })).toHaveCount(0);
  const passed = card("Web Fundamentals");
  await expect(passed.getByText("Amateur", { exact: true })).toBeVisible();
  await expect(passed.getByRole("link", { name: history })).toBeVisible();
  await expect(passed.getByRole("link", { name: take })).toHaveCount(0);
  const retired = card("Historical Weaving");
  await expect(retired.getByText("Verified", { exact: true })).toBeVisible();
  await expect(retired.getByRole("link")).toHaveCount(0);
  const unavailable = card("Basic Japanese Conversation");
  await expect(unavailable.getByText("No assessment has been published for this skill.")).toBeVisible();
  await expect(unavailable.getByText("Not Assessed", { exact: true })).toHaveCount(0);
  await expect(unavailable.getByRole("link")).toHaveCount(0);

  await page.getByText("About skills", { exact: true }).click();
  await expect(page.getByText(/You can teach, learn, and swap without an assessment/)).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/\bWRMR\b/i);
  for (const dark of [false, true]) {
    await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`can-teach-${dark ? "dark" : "light"}.png`), fullPage: true, animations: "disabled" });
  }
  const learn = page.getByRole("tab", { name: "Want to Learn (1)" });
  await page.getByRole("tab", { name: "Can Teach (6)" }).press("ArrowRight");
  await expect(learn).toHaveAttribute("aria-selected", "true");
  await expect(card("SQL Fundamentals").getByRole("link")).toHaveCount(0);
  await expect(card("SQL Fundamentals").getByText(/Not Assessed|Amateur|Verified/)).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("want-to-learn.png"), fullPage: true, animations: "disabled" });
  await page.getByRole("tab", { name: "Can Teach (6)" }).click();
  await failed.getByRole("link", { name: history }).press("Enter");
  await expect(page).toHaveURL(/\/assessments\/offerings\/failed$/);
});

test("My Skills keeps empty lists and profile availability errors distinct", async ({ page }) => {
  await fixture(page);
  let profileReads = 0;
  await page.route("**/api/profile", async route => {
    profileReads++;
    if (profileReads === 2) return route.fulfill({ status: 503, json: { error: "Profile unavailable" } });
    return route.fallback();
  });
  await page.goto("/my-skills");
  await expect(page.getByRole("alert")).toContainText("Your skills and assessment availability could not be loaded.");
  await expect(page.getByText("No assessment has been published for this skill.")).toHaveCount(0);
  await expect(page.getByText("You haven't added any skills to teach yet.")).toHaveCount(0);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByText("You haven't added any skills to teach yet.")).toBeVisible();
  await page.getByRole("tab", { name: "Want to Learn (0)" }).click();
  await expect(page.getByText("What skill would you like to learn next?")).toBeVisible();
  const add = page.getByRole("button", { name: "Add Your First Skill" });
  await add.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
});

test("long match lists retain complete reciprocal skills and accessible evidence in the portfolio",async({page})=>{
  const state=await fixture(page);const skills=Array.from({length:12},(_,i)=>({id:`skill-${i}`,name:`Synthetic skill ${i}`,tier:"NOT_ASSESSED"}));
  state.matches=[{id:"student-b",name:"Synthetic Partner With A Very Long Name For Responsive Testing",avatarUrl:null,matchScore:85,offeredSkills:skills,wantedSkills:skills,matchingOfferedSkills:[skills[11]],matchingWantedSkills:[skills[10]],matchDetails:{averageRating:4.5,ratingCount:1,uniqueRatingPartners:1,completionRate:1,proximity:{value:.5,reason:"Synthetic academic fixture"},missing:[]}}];
  await page.goto("/dashboard");const card=page.getByRole("article",{name:/Synthetic Partner/});await expect(card.getByRole("button",{name:"Why this recommendation?",exact:true})).toHaveAttribute("aria-expanded","false");await expect(card.getByText("Peer feedback comes from one swap partner so far.",{exact:false})).toBeHidden();await card.getByRole("button",{name:"Why this recommendation?",exact:true}).click();await expect(card.getByText("Match Details",{exact:true})).toHaveCount(0);
  await expect(card.getByRole("button",{name:"Hide recommendation details",exact:true})).toHaveAttribute("aria-expanded","true");await expect(card.locator("li")).toHaveCount(0);
  await page.route("**/api/users/student-b/profile",route=>route.fulfill({json:{...state.matches[0],bio:"Synthetic full portfolio",program:null,yearLevel:null,department:null,metrics:{averageRating:4.5,ratingCount:1,uniqueRatingPartners:1,completedSwaps:1}}}));
  await card.getByRole("link",{name:"View Profile",exact:true}).click();
  const summary=page.getByText("Recommendation details",{exact:true});await summary.focus();await summary.press("Enter");
  const evidence=page.locator("[data-match-evidence]");
  await expect(evidence.getByRole("group",{name:"Learning",exact:true})).toContainText("Synthetic skill 11");
  await expect(evidence.getByRole("group",{name:"Teaching",exact:true})).toContainText("Synthetic skill 10");
  await expect(evidence.getByText("Peer feedback comes from one swap partner so far.",{exact:false})).toBeVisible();
  await summary.press("Space");
  await expect(evidence.getByRole("group",{name:"Learning",exact:true})).toBeVisible();
  await expect(evidence.getByText("Peer feedback",{exact:true})).toBeHidden();

  await expect(page.getByRole("region",{name:"Skills offered to teach (12)",exact:true}).getByRole("listitem")).toHaveCount(12);
  await expect(page.getByRole("region",{name:"Skills wanted to learn (12)",exact:true}).getByRole("listitem")).toHaveCount(12);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});

test("badge guidance stays concise and historical Verified appears only with its record", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/my-skills");
  await page.getByText("About skills", { exact: true }).click();
  const legend = page.locator("details").filter({ has: page.getByText("About skills", { exact: true }) });
  await expect(legend.locator("dt")).toHaveText(["Not Assessed:", "Amateur:"]);
  await expect(legend).toContainText("Basic knowledge assessment not passed yet.");
  await expect(legend).toContainText("Basic knowledge assessment passed, demonstrating foundational familiarity, not formal certification.");
  await expect(legend).not.toContainText(/Verified|Advanced|inactive|defense configuration/);
  state.activeUser.offeredSkills = [{ id: "python", offeringId: "old", name: "Python Programming Fundamentals", tier: "VERIFIED", category: "technology" }];
  await page.reload();
  await expect(page.getByLabel("Historical Verified: previously passed a Knoxite Advanced assessment for this skill. This retained result is not formal certification.", { exact: true })).toBeVisible();
  await page.getByText("About skills", { exact: true }).click();
  await expect(legend).toContainText("Historical Verified: previously passed a Knoxite Advanced assessment");
  await expect(page.getByRole("button", { name: /Upgrade to Verified|Take Advanced/ })).toHaveCount(0);
});

test("a rated reciprocal peer may remain unranked and exposes the actual missing evidence discreetly", async ({ page }) => {
  const state = await fixture(page);
  state.matches = [{ id: "rated", name: "Synthetic Rated Peer", avatarUrl: null, matchScore: null, isReciprocal: true,
    offeredSkills: [{ id: "python", name: "Python", tier: "AMATEUR" }], wantedSkills: [{ id: "sql", name: "SQL" }],
    matchingOfferedSkills: [{ id: "python", name: "Python" }], matchingWantedSkills: [{ id: "sql", name: "SQL" }],
    matchDetails: { averageRating: 4.5, ratingCount: 7, uniqueRatingPartners: 3, completionRate: .8,
      proximity: { value: null, reason: "Missing validated academic mapping" }, missing: ["Academic proximity unavailable"] } }];
  await page.goto("/dashboard");
  await expect(page.getByText("These students are not ranked yet — you can still request a skill swap.", { exact: true })).toBeVisible();
  await expect(page.getByText(/haven't completed a rated swap/)).toHaveCount(0);
  await expect(page.getByText("How matching works", { exact: true })).toHaveCount(0);
  const card = page.getByRole("article", { name: "Synthetic Rated Peer compatible match", exact: true });
  await expect(card.getByText("Missing validated academic mapping", { exact: true })).toBeHidden();
  await card.getByRole("button", { name: "Why this recommendation?", exact: true }).click();
  await expect(card.getByText("Missing validated academic mapping", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Request Swap", exact: true })).toBeEnabled();
  await card.getByRole("link", { name: "View Profile" }).click();
  await page.getByText("Recommendation details", { exact: true }).click();
  const evidence = page.locator("[data-match-evidence]");
  await expect(evidence.getByText("Rated 4.5 out of 5 by 3 exchange partners (7 reviews).", { exact: true })).toBeVisible();
  await expect(evidence.getByText("Peer feedback", { exact: true })).toBeVisible();
  await expect(evidence.getByText("80% completion rate across eligible exchanges.", { exact: true })).toBeVisible();
  await expect(evidence.getByText("Missing validated academic mapping", { exact: false })).toBeVisible();
});

for (const path of ["/dashboard", "/knox-hub"]) {
  for (const theme of ["light", "dark"] as const) {
    test(`compact match at ${path} in ${theme} keeps actions visible and supports keyboard expansion`, async ({ page }) => {
      const state = await fixture(page, "CONFIRMED", theme);
      const offered = { id: "python", name: "Python Programming Fundamentals", tier: "AMATEUR" };
      const wanted = { id: "java", name: "Java Programming Fundamentals" };
      state.matches = [{ id: "student-b", name: "Synthetic Compact Partner", avatarUrl: null, matchScore: null,
        offeredSkills: [offered], wantedSkills: [wanted], matchingOfferedSkills: [offered], matchingWantedSkills: [wanted],
        matchDetails: { averageRating: null, ratingCount: 0, uniqueRatingPartners: 1, completionRate: null,
          proximity: { value: null, reason: "Academic evidence unavailable" }, missing: ["No validated ratings"] } }];
      await page.goto(path);
      if (path === "/knox-hub") await page.getByRole("button", { name: "Compatible Matches", exact: true }).click();
      const card = page.getByRole("article", { name: "Synthetic Compact Partner compatible match", exact: true });
      await expect(card).not.toHaveAttribute("role", "button");
      await expect(card.getByRole("heading", { name: "Synthetic Compact Partner", exact: true })).toBeVisible();
      await expect(card.getByText("Not yet ranked", { exact: true })).toBeVisible();
      await expect(card.getByTitle("You learn: Python Programming Fundamentals", { exact: true })).toBeVisible();
      await expect(card.getByTitle("You teach: Java Programming Fundamentals", { exact: true })).toBeVisible();
      const expand = card.getByRole("button", { name: "Why this recommendation?", exact: true });
      await expect(expand).toHaveAttribute("aria-expanded", "false");
      const id = await expand.getAttribute("aria-controls");
      expect(id).toBeTruthy();
      await expect(page.locator(`[id="${id}"]`)).toBeHidden();
      await expect(card.getByRole("button", { name: "Request Swap", exact: true })).toBeEnabled();
      await expect(card.getByRole("link", { name: "View Profile", exact: true })).toBeVisible();
      await expect(card.getByText("Peer feedback comes from one swap partner so far.", { exact: false })).toBeHidden();
      const collapsed = (await card.boundingBox())!.height;
      await expand.focus(); await page.keyboard.press("Enter");
      const collapse = card.getByRole("button", { name: "Hide recommendation details", exact: true });
      await expect(collapse).toHaveAttribute("aria-expanded", "true");
      await expect(collapse).toBeFocused();
      await expect(card.getByRole("region", { name: "Your Skill Exchange", exact: true })).toHaveCount(0);
      await expect(card.getByRole("button", { name: "Request Swap", exact: true })).toBeEnabled();
      await expect(card.getByText("Match Details", { exact: true })).toHaveCount(0);
      await expect(card.getByRole("link", { name: "View Profile", exact: true })).toBeVisible();
      expect((await card.boundingBox())!.height).toBeGreaterThan(collapsed);
      await collapse.focus(); await page.keyboard.press("Space");
      await expect(expand).toHaveAttribute("aria-expanded", "false");
      await expect(expand).toBeFocused();
      expect((await card.boundingBox())!.height).toBe(collapsed);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.getByText("How matching works", { exact: true })).toHaveCount(0);
      const help = page.getByRole("button", { name: "Help & Support", exact: true });
      await help.focus(); await page.keyboard.press("Enter");
      await page.getByRole("menuitem", { name: "How Knoxite Works" }).press("Enter");
      const helpDialog = page.getByRole("dialog", { name: "How Knoxite Works", exact: true });
      await expect(helpDialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
      await helpDialog.getByRole("button", { name: "Skill matching" }).click();
      await expect(helpDialog).toContainText("Recommendation scores consider student ratings");
      await helpDialog.getByRole("button", { name: "Close", exact: true }).focus();
      await expect(helpDialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(helpDialog).toBeHidden();
      await expect(help).toBeFocused();
      await page.keyboard.press("Enter");
      await page.getByRole("menuitem", { name: "How Knoxite Works" }).press("Enter");
      const closeHelp = helpDialog.getByRole("button", { name: "Close", exact: true });
      await expect(closeHelp).toBeFocused();
      await closeHelp.click();
      await expect(helpDialog).toBeHidden();
      await expect(help).toBeFocused();
    });
  }
}

test("Help handles Escape as its Close button first receives focus", async ({ page }) => {
  await fixture(page, "CONFIRMED", "light");
  await page.goto("/dashboard");
  await page.evaluate(() => {
    function escapeOnInitialFocus(event: FocusEvent) {
      const target = event.target;
      if (!(target instanceof HTMLButtonElement) || target.textContent?.trim() !== "Close") return;
      if (!target.closest('[role="dialog"]')?.querySelector('[data-slot="dialog-title"]')?.textContent?.includes("How Knoxite Works")) return;
      document.removeEventListener("focusin", escapeOnInitialFocus);
      document.documentElement.dataset.escapeOnHelpFocus = "true";
      target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    }
    document.addEventListener("focusin", escapeOnInitialFocus);
  });
  const help = page.getByRole("button", { name: "Help & Support", exact: true });
  await help.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "How Knoxite Works" }).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-escape-on-help-focus", "true");
  await expect(page.getByRole("dialog", { name: "How Knoxite Works", exact: true })).toBeHidden();
  await expect(help).toBeFocused();
});

test("closing Help restores focus to a replacement Help button", async ({ page }) => {
  await fixture(page);
  await page.goto("/dashboard");
  const help = page.getByRole("button", { name: "Help & Support", exact: true });
  await help.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "How Knoxite Works" }).click();
  const dialog = page.getByRole("dialog", { name: "How Knoxite Works", exact: true });
  await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await page.locator("button[data-knoxite-help-trigger]").evaluate(trigger => {
    const replacement = trigger.cloneNode(true) as HTMLButtonElement;
    replacement.dataset.replacement = "true";
    trigger.replaceWith(replacement);
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(help).toHaveAttribute("data-replacement", "true");
  await expect(help).toBeFocused();
});

test("Help explains the reciprocal swap lifecycle and bilateral confirmations", async ({ page }) => {
  await fixture(page);
  await page.goto("/dashboard");
  const help = page.getByRole("button", { name: "Help & Support", exact: true });
  await help.click();
  await page.getByRole("menuitem", { name: "How Knoxite Works" }).click();
  const dialog = page.getByRole("dialog", { name: "How Knoxite Works", exact: true });
  await dialog.getByText("How to complete a skill swap", { exact: true }).click();
  const steps = dialog.getByRole("list", { name: "Skill swap steps" });
  await expect(steps.getByRole("listitem")).toHaveCount(8);
  await expect(steps).toContainText("independently approve the same agreement version");
  await expect(steps).toContainText("each partner independently confirms each finished session");
  await expect(steps.getByRole("listitem").last()).toContainText("both students have submitted their reviews");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(help).toBeFocused();
});

test("practice state rejects out-of-order and duplicate actions", () => {
  for (const type of ["next", "accept-request", "partner-approve", "confirm", "partner-confirm", "review", "partner-review"] as const)
    expect(advancePractice(initialPractice, { type })).toBe(initialPractice);

  let state = advancePractice(initialPractice, { type: "choose" });
  expect(advancePractice(state, { type: "next" })).toBe(state);
  state = advancePractice(state, { type: "send-request" });
  expect(advancePractice(state, { type: "send-request" })).toBe(state);
  state = advancePractice(advancePractice(state, { type: "next" }), { type: "accept-request" });
  state = advancePractice(state, { type: "next" });
  expect(advancePractice(state, { type: "approve" })).toBe(state);
  expect(advancePractice(state, { type: "partner-approve" })).toBe(state);
  state = advancePractice(advancePractice(state, { type: "terms", checked: true }), { type: "approve" });
  state = advancePractice(state, { type: "revise" });
  expect(state.approval).toBe("draft");
  expect(state.termsAccepted).toBe(false);
});

for (const theme of ["light", "dark"] as const) {
  test(`practice swap completes a bilateral two-session exchange without mutation requests in ${theme}`, async ({ page }, info) => {
    test.setTimeout(60000);
    await fixture(page, "COMPLETED", theme);
    await page.goto("/dashboard");
    const mutations: string[] = [];
    const fictionalProfileReads: string[] = [];
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(request.method())) mutations.push(path);
      if (path.includes("practice-mika")) fictionalProfileReads.push(path);
    });
    await page.getByRole("button", { name: "Help & Support" }).click();
    await page.getByRole("menuitem", { name: "Practice a Skill Swap" }).click();
    const workspace = page.getByRole("main", { name: "Skill swap practice" });
    const guide = page.getByRole("complementary", { name: "Practice instructions" });
    const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const next = guide.getByRole("button", { name: "Next", exact: true });
    const previous = guide.getByRole("button", { name: "Previous", exact: true });
    const capture = async (stage: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(stage + ".png"), fullPage: true, animations: "disabled" });
    };

    await expect(page).toHaveURL(/\/practice\/skill-swap$/);
    await expect(page.getByRole("dialog", { name: "How Knoxite Works" })).toHaveCount(0);
    await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*\bdark\b).*$/);
    await expect(workspace.getByText("Practice Mode", { exact: true })).toBeVisible();
    await expect(guide).toContainText("Step 1 of 8");
    const match = workspace.getByRole("article", { name: "Mika Santos compatible match" });
    await expect(match).toContainText("You each teach what the other wants to learn.");
    await expect(next).toBeDisabled();
    await capture("01-match");
    const profile = match.getByRole("button", { name: "View Profile" });
    await profile.press("Enter");
    await expect(page.getByRole("dialog", { name: "Mika Santos’s practice profile" })).toContainText("Mika teaches Spreadsheet Basics and wants to learn Presentation Design.");
    await capture("01-profile");
    await page.keyboard.press("Escape");
    await expect(profile).toBeFocused();
    await expect(page).toHaveURL(/\/practice\/skill-swap$/);

    await click("Request Swap");
    const request = page.getByRole("dialog", { name: "Send a Swap Request" });
    await expect(request.getByRole("group", { name: "Teaching" })).toContainText("Presentation Design");
    await expect(request.getByRole("group", { name: "Learning" })).toContainText("Spreadsheet Basics");
    await capture("02-request");
    await request.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(request).toHaveCount(0);
    await expect(guide).toContainText("Step 1 of 8");
    await click("Request Swap");
    await request.getByLabel("Introductory note").fill("Let’s trade a few tips after class.");
    await request.getByRole("button", { name: "Send Swap Request", exact: true }).click();
    await expect(workspace.getByRole("status")).toContainText("Waiting for Mika to respond");
    await expect(workspace.getByText("Let’s trade a few tips after class.")).toBeVisible();
    await capture("02-pending");
    await previous.click();
    await expect(match.getByRole("button", { name: "Active / Pending Swap" })).toBeDisabled();
    await next.click();
    await next.click();
    await expect(next).toBeDisabled();
    await capture("03-pending");
    await click("Simulate Mika accepting");
    await expect(workspace.getByRole("status")).toContainText("Mika accepted your request.");
    await capture("03-accepted");

    await click("Review Agreement");
    await capture("04-terms");
    await click("Increase practice sessions");
    await expect(workspace.getByLabel("Practice session count")).toHaveText("2");
    const terms = workspace.getByRole("checkbox", { name: "I agree to these practice terms." });
    await expect(workspace.getByRole("button", { name: "Approve Practice Agreement" })).toBeDisabled();
    await terms.check();
    await click("Approve Practice Agreement");
    await expect(workspace.getByRole("status")).toContainText("Awaiting Partner Approval");
    await expect(next).toBeDisabled();
    await capture("04-waiting");
    await click("Revise practice terms");
    await expect(terms).not.toBeChecked();
    await expect(workspace.getByRole("button", { name: "Approve Practice Agreement" })).toBeDisabled();
    await terms.check();
    await click("Approve Practice Agreement");
    await click("Simulate Mika approving");
    await expect(workspace.getByRole("status")).toContainText("Both students approved the same terms.");
    await capture("04-approved");

    await next.click();
    const chat = workspace.getByRole("region", { name: "Practice conversation" });
    const draft = workspace.getByRole("textbox", { name: "Practice message" });
    await expect(chat.getByText("Sent in practice")).toHaveCount(0);
    await capture("05-compose");
    await draft.fill("Can we meet Tuesday after class? I’ll bring a sample presentation.");
    await click("Send Practice Message");
    await expect(chat).toContainText("I’ll bring a sample presentation.");
    await expect(chat.getByRole("status")).toContainText("Tuesday works");
    await capture("05-reply");

    await next.click();
    await expect(workspace.getByText("Knoxite helps you plan.", { exact: false })).toBeVisible();
    await capture("06-learning");
    await click("Simulate a completed session");
    await next.click();
    const overall = workspace.getByRole("progressbar", { name: "Sessions confirmed by both students" });
    const mine = workspace.getByRole("progressbar", { name: "Your confirmations" });
    const partner = workspace.getByRole("progressbar", { name: "Mika’s confirmations" });
    await capture("07-start");
    for (const session of [1, 2]) {
      if (session === 2) {
        await expect(workspace.getByRole("button", { name: "Confirm Practice Session 2", exact: true })).toHaveCount(0);
        await capture("07-next-session");
        await click("Simulate completed Session 2");
      }
      await click(`Confirm Practice Session ${session}`);
      await expect(mine).toHaveAttribute("aria-valuenow", String(session * 50));
      await expect(partner).toHaveAttribute("aria-valuenow", String((session - 1) * 50));
      await expect(overall).toHaveAttribute("aria-valuenow", String((session - 1) * 50));
      await expect(next).toBeDisabled();
      if (session === 1) await capture("07-waiting");
      await click(`Simulate Mika confirming Session ${session}`);
      await expect(overall).toHaveAttribute("aria-valuenow", String(session * 50));
    }
    await capture("07-all-confirmed");
    await next.click();
    const submit = workspace.getByRole("button", { name: "Submit Practice Review" });
    await expect(submit).toBeDisabled();
    await capture("08-rating");
    const four = workspace.getByRole("radio", { name: "4 out of 5 stars" });
    await four.press("Space");
    await expect(four).toBeChecked();
    await workspace.getByRole("textbox", { name: /Practice comment/ }).fill("Mika gave me time to practice.");
    await submit.click();
    await expect(workspace.getByRole("status")).toContainText("Waiting for Mika’s evaluation");
    await expect(guide.getByRole("button", { name: "Finish Tutorial" })).toHaveCount(0);
    await capture("08-waiting");
    await click("Simulate Mika submitting a review");
    await expect(workspace.getByRole("heading", { name: "Practice exchange complete" })).toBeVisible();
    await expect(workspace.getByText("Mika gave me time to practice.")).toBeVisible();
    await capture("08-complete");
    for (let i = 0; i < 3; i++) await previous.click();
    await expect(workspace.getByText("Conversation closed")).toBeVisible();
    await expect(workspace.getByRole("button", { name: "Send Practice Message" })).toHaveCount(0);
    await capture("05-closed");
    for (let i = 0; i < 3; i++) await next.click();
    await click("Finish Tutorial");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(workspace).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Help & Support" })).toBeFocused();
    expect(mutations).toEqual([]);
    expect(fictionalProfileReads).toEqual([]);
  });
}

test("practice swap resets on restart and cleans up on skip, Escape, Back and session loss", async ({ page }) => {
  await fixture(page, "CONFIRMED", "dark");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 560 });
  await page.goto("/knox-hub?practice-check=return");
  const help = page.getByRole("button", { name: "Help & Support" });
  const practice = page.getByRole("menuitem", { name: "Practice a Skill Swap" });
  const workspace = page.getByRole("main", { name: "Skill swap practice" });
  const guide = page.locator(".knoxite-practice-guide");
  const next = guide.getByRole("button", { name: "Next", exact: true });
  const choose = workspace.getByRole("button", { name: "Request Swap", exact: true });
  const enter = async () => {
    await help.press("Enter");
    await practice.press("Enter");
    await expect(choose).toBeVisible();
    await expect(workspace.locator("[data-practice-target]")).toHaveCount(1);
  };
  await enter();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(guide).toHaveCSS("animation-name", "none");
  await expect(guide).toBeInViewport({ ratio: 1 });
  expect(await workspace.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 390, height: 500 });
  await expect(guide).toBeInViewport({ ratio: 1 });
  await choose.press("Enter");
  const request = page.getByRole("dialog", { name: "Send a Swap Request" });
  await request.getByRole("button", { name: "Send Swap Request", exact: true }).press("Enter");
  await guide.getByRole("button", { name: "Previous", exact: true }).press("Enter");
  await expect(next).toBeEnabled();
  await guide.getByRole("button", { name: "Restart", exact: true }).press("Enter");
  await expect(next).toBeDisabled();
  await expect(choose).toBeEnabled();
  await guide.getByRole("button", { name: "Skip practice", exact: true }).press("Enter");
  await expect(page).toHaveURL(/\/knox-hub\?practice-check=return$/);
  await expect(help).toBeFocused();
  await enter();
  await expect(next).toBeDisabled();
  await choose.press("Enter");
  // Escape should work as soon as the note receives focus.
  const note = request.getByRole("textbox", { name: "Introductory note" });
  const practiceHeading = workspace.getByRole("heading", { level: 1 });
  await expect(note).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(request).toBeHidden();
  await expect(workspace).toBeVisible();
  await expect(practiceHeading).toBeFocused();
  await choose.press("Enter");
  await expect(note).toBeFocused();
  await request.getByRole("button", { name: "Close", exact: true }).click();
  await expect(request).toBeHidden();
  await expect(practiceHeading).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(workspace).toBeHidden();
  await expect(page.locator(".driver-overlay")).toHaveCount(0);
  await expect(help).toBeFocused();
  await enter();
  await expect(next).toBeDisabled();
  await page.goBack();
  await expect(workspace).toBeHidden();
  await expect(page.locator(".driver-overlay")).toHaveCount(0);
  await expect(help).toBeFocused();
  await enter();
  await page.evaluate(() => {
    localStorage.removeItem("knoxite_token");
    window.dispatchEvent(new Event("knoxite-session-ended"));
  });
  await expect(page).toHaveURL(/\/login$/);
  await expect(workspace).toBeHidden();
  await expect(page.locator(".driver-overlay")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveClass(/driver-active/);
});

test("official Knoxite logo loads in public, student and administrator shells", async ({ page }) => {
  const state = await fixture(page, "COMPLETED", "dark");
  state.swaps = [{ id: "swap-a", status: "CONFIRMED", requesterId: "student-a", receiverId: "student-b",
    requester: state.activeUser, receiver: { id: "student-b", name: "Synthetic Partner" },
    offeredSkill: { name: "Python" }, wantedSkill: { name: "SQL" } }];
  const logo = page.locator("img[data-knoxite-logo]");
  async function expectLogo(path: string, logos = logo) {
    await expect(logos.first(), `Visible logo at ${path}`).toBeVisible();
    await expect.poll(() => logos.evaluateAll(images => images.every(node => {
      if (!(node instanceof HTMLImageElement) || !node.complete || node.naturalWidth === 0) return false;
      const { width, height } = node.getBoundingClientRect();
      return width > 0 && width === height;
    })), { message: `Loaded square logo at ${path}` }).toBe(true);
  }
  for (const path of ["/", "/login", "/signup", "/recover-account", "/reset-password", "/dashboard", "/knox-hub", "/chat"]) {
    await page.goto(path);
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/knoxite.svg");
    await expectLogo(path);
  }
  state.activeUser.role = "ADMIN";
  await page.goto("/admin-dashboard");
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  const menu = page.getByRole("button", { name: "Administrator navigation" });
  if (await menu.isVisible()) await menu.press("Enter");
  const brand = page.getByRole("link", { name: "Knoxite administration", exact: true });
  await expect(brand).toBeVisible();
  const brandLogo = brand.locator("img[data-knoxite-logo]");
  await expect(brandLogo).toHaveAttribute("src", "/knoxite.svg");
  await expectLogo("/admin-dashboard", brandLogo);
});

for(const path of ["/dashboard","/knox-hub"]){
  for(const theme of ["light","dark"] as const){
    test(`reciprocal exchange panels at ${path} in ${theme} keep both students' perspectives`,async({page},info)=>{
      const state=await fixture(page,"CONFIRMED",theme);
      const catalog=JSON.parse(readFileSync("knoxite-backend/config/skill-catalog.json","utf8")).skills;
      const canonical=(name:string)=>{const p=catalog.find((s:any)=>s.name===name);expect(p).toBeTruthy();return{id:`canonical-${p.key}`,name:p.name,tier:"NOT_ASSESSED"};};
      const first=[canonical("Python Programming Fundamentals"),canonical("JavaScript Fundamentals")];
      const second=[canonical("Bookkeeping Fundamentals"),canonical("English Grammar")];
      for(const viewer of ["student-a","student-b"]){
        state.activeUser={id:viewer,name:`Synthetic ${viewer}`,role:"USER"};
        const learn=viewer==="student-a"?first:second,teach=viewer==="student-a"?second:first;
        state.matches=[{id:viewer==="student-a"?"student-b":"student-a",name:"Synthetic Exchange Partner",avatarUrl:null,matchScore:88.7,offeredSkills:learn,wantedSkills:teach,matchingOfferedSkills:learn,matchingWantedSkills:teach,matchDetails:{averageRating:4,ratingCount:1,uniqueRatingPartners:1,completionRate:1,proximity:{value:.8,reason:"Same department, different year level."},missing:[]}}];
        await page.addInitScript(({viewer,theme})=>localStorage.setItem(`theme_${viewer}`,theme),{viewer,theme});
        await page.goto(path); if(path==="/knox-hub") await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();
        const card=page.getByRole("article",{name:"Synthetic Exchange Partner compatible match",exact:true});
        await card.getByRole("button",{name:"Why this recommendation?",exact:true}).click();
        await expect(card.getByText("Recommendation Score: 88.7/100",{exact:true})).toBeVisible();
        await expect(card.getByRole("button",{name:"Request Swap",exact:true})).toBeEnabled();
        await expect(card.getByRole("region",{name:"Your Skill Exchange",exact:true})).toHaveCount(0);
        await card.getByRole("link",{name:"View Profile",exact:true}).click();
        await page.getByText("Recommendation details",{exact:true}).click();
        const evidence=page.locator("[data-match-evidence]");
        const exchange=evidence.getByRole("region",{name:"Your Skill Exchange",exact:true});
        const learning=exchange.getByRole("group",{name:"Learning",exact:true}),teaching=exchange.getByRole("group",{name:"Teaching",exact:true});
        await expect(exchange.getByRole("heading",{name:"Your Skill Exchange",exact:true})).toBeAttached();
        for(const skill of learn){await expect(learning.getByText(skill.name,{exact:true})).toBeVisible();await expect(teaching).not.toContainText(skill.name);}
        for(const skill of teach){await expect(teaching.getByText(skill.name,{exact:true})).toBeVisible();await expect(learning).not.toContainText(skill.name);}
        await expect(evidence).not.toContainText("You can learn:");await expect(evidence).not.toContainText("You can teach:");
        const exchangeBox=(await exchange.boundingBox())!,ratingBox=(await evidence.getByText("Peer feedback",{exact:true}).boundingBox())!;
        expect(exchangeBox.y+exchangeBox.height).toBeLessThanOrEqual(ratingBox.y);
        await expect(evidence).toContainText("100% completion rate across eligible exchanges.");await expect(evidence).toContainText("Academic similarity");await expect(evidence).toContainText("Peer feedback comes from one swap partner so far.");
        const a=(await learning.boundingBox())!,b=(await teaching.boundingBox())!;
        if(info.project.name==="mobile"){expect(Math.abs(a.x-b.x)).toBeLessThan(1);expect(b.y).toBeGreaterThanOrEqual(a.y+a.height);}
        else{expect(Math.abs(a.y-b.y)).toBeLessThan(1);expect(b.x).toBeGreaterThanOrEqual(a.x+a.width);}
        for(const panel of [learning,teaching]){
          const ratios=await panel.evaluate(el=>{
            const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d")!;
            const pixel=()=>[...ctx.getImageData(0,0,1,1).data].slice(0,3);
            const lum=(v:number[])=>v.map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4}).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
            ctx.fillStyle=getComputedStyle(el.closest("[data-match-evidence]")!.parentElement!).backgroundColor;ctx.fillRect(0,0,1,1);ctx.fillStyle=getComputedStyle(el).backgroundColor;ctx.fillRect(0,0,1,1);const bg=lum(pixel());
            return ["dt","dd"].map(tag=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=getComputedStyle(el.querySelector(tag)!).color;ctx.fillRect(0,0,1,1);const fg=lum(pixel());return(Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05);});
          });
          for(const ratio of ratios)expect(ratio).toBeGreaterThanOrEqual(4.5);
        }
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
        if(viewer==="student-a")await evidence.screenshot({path:info.outputPath(`exchange-${theme}.png`)});
      }
    });
  }
}

for(const path of ["/dashboard","/knox-hub"]){
  test(`request errors at ${path} stay inline without discarding the request form`,async({page})=>{
    const state=await fixture(page);state.matches=[{id:"student-b",name:"Synthetic Partner",avatarUrl:null,matchScore:null,offeredSkills:[],wantedSkills:[],matchingOfferedSkills:[{id:"py",name:"Python"}],matchingWantedSkills:[{id:"js",name:"JavaScript"}],matchDetails:{averageRating:null,ratingCount:0,completionRate:null,proximity:{value:null,reason:"Academic details unavailable"},missing:["No ratings"]}}];
    let dialogs=0;page.on("dialog",d=>{dialogs++;void d.dismiss();});await page.goto(path); if(path==="/knox-hub") await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();await page.getByRole("article").getByRole("button",{name:"Why this recommendation?",exact:true}).click();await page.getByRole("button",{name:"Request Swap",exact:true}).click();const modal=page.getByRole("dialog");await modal.getByRole("button",{name:"Send Swap Request",exact:true}).click();await expect(modal.getByRole("alert")).toContainText("already pending or active");expect(dialogs).toBe(0);expect(state.requestPosts).toBe(1);await expect(modal.getByRole("button",{name:"Send Swap Request",exact:true})).toBeEnabled();
  });
}
test("own public profile has no peer report action",async({page})=>{
  await fixture(page);await page.goto("/students/student-a");await expect(page.getByRole("heading",{name:"Synthetic Student",exact:true})).toBeVisible();
  await expect(page.getByRole("link",{name:"Report a concern about this student"})).toHaveCount(0);
});
test("default light account does not become dark on direct agreement refresh under a dark OS",async({page})=>{
  await page.emulateMedia({colorScheme:"dark"});await fixture(page);await page.goto("/swap-agreement/swap-a");
  await expect(page.locator("html")).not.toHaveClass(/dark/);await page.reload();await expect(page.locator("html")).not.toHaveClass(/dark/);
});
test("evaluation typing has contrast in the saved dark theme",async({page})=>{
  await fixture(page,"CONFIRMED","dark");await page.goto("/reputation?swapId=swap-a&partnerId=student-b");await page.locator("textarea").fill("Synthetic readable evaluation");
  const contrast=await page.locator("textarea").evaluate(el=>{const s=getComputedStyle(el);const rgb=(v:string)=>{const canvas=document.createElement("canvas");canvas.width=canvas.height=1;const ctx=canvas.getContext("2d")!;ctx.fillStyle=v;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3)};const luminance=(v:number[])=>v.map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4}).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);const a=luminance(rgb(s.color)),b=luminance(rgb(s.backgroundColor));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)});
  expect(contrast).toBeGreaterThanOrEqual(4.5);
});

for(const theme of ["light","dark"] as const){
  test(`chat empty state is centered and usable in ${theme}`,async({page},info)=>{
    await fixture(page,"COMPLETED",theme);await page.goto("/chat");
    await expect(page.getByRole("heading",{name:"No active conversations",exact:true})).toBeVisible();
    await expect(page.locator("header")).toContainText("Chat");
    await expect(page.getByRole("button",{name:"Explore KnoxHub"})).toBeVisible();
    await expect(page.getByRole("button",{name:"Past Exchanges"})).toBeVisible();
    const back=page.getByRole("button",{name:"Back to Dashboard",exact:true});
    await expect(back).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath(`chat-empty-${theme}.png`)});
    await back.click();await expect(page).toHaveURL(/\/dashboard$/);
  });
}

test("chat loading skeleton preserves navigation and fits below its header",async({page})=>{
  await fixture(page);let release!:()=>void;const gate=new Promise<void>(r=>{release=r;});
  await page.route("**/api/swaps",async route=>{await gate;await route.fulfill({json:[]});});
  try{
    await page.goto("/chat");const status=page.getByRole("status",{name:"Loading conversations...",exact:true});await expect(status).toBeVisible();
    await expect(page.getByRole("button",{name:"Return",exact:true})).toBeVisible();
    await expect(status).toHaveAttribute("data-loading-layout","messages");
    const box=(await status.boundingBox())!,header=(await page.locator("header").boundingBox())!,viewport=page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(viewport.width);expect(box.y).toBeGreaterThanOrEqual(header.y+header.height);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }finally{release();}
  await expect(page.getByRole("heading",{name:"No active conversations",exact:true})).toBeVisible();
});

test("chat request failure is not presented as an empty inbox and can be retried",async({page})=>{
  await fixture(page);let available=false;
  await page.route("**/api/swaps",route=>route.fulfill({status:available?200:503,json:available?[]:{error:"Conversations are temporarily unavailable."}}));
  await page.goto("/chat");await expect(page.getByRole("heading",{name:"Unable to load conversations",exact:true})).toBeVisible();await expect(page.getByRole("alert")).toContainText("temporarily unavailable");await expect(page.getByRole("heading",{name:"No active conversations",exact:true})).toHaveCount(0);
  available=true;await page.getByRole("button",{name:"Try again",exact:true}).click();await expect(page.getByRole("heading",{name:"No active conversations",exact:true})).toBeVisible();
});


test("narrow-screen student UI review",async({page},info)=>{
  await fixture(page,"COMPLETED","dark");
  await page.setViewportSize({width:320,height:740});
  const issues:any[]=[];
  for(const path of ["/dashboard","/knox-hub","/my-skills","/notification","/swap-details/swap-a","/swap-agreement/swap-a","/reputation?swapId=swap-a","/profile","/students/student-b","/chat","/calendar","/leaderboard"]){
    await page.goto(path); if(path==="/knox-hub") await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();await page.waitForTimeout(150);
    await page.screenshot({path:info.outputPath(path.replace(/[^a-z0-9]/gi,"_")+".png")});
    const result=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,controls:[...document.querySelectorAll<HTMLElement>("button,a,input,select")].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&(r.left<0||r.right>innerWidth+1)&&!el.closest("[class*=overflow-x-auto],.admin-scroll")}).map(el=>({text:el.textContent?.trim().slice(0,70),tag:el.tagName,x:el.getBoundingClientRect().x,width:el.getBoundingClientRect().width}))}));
    if(result.width>result.viewport||result.controls.length)issues.push({path,...result});
  }
  expect(issues).toEqual([]);
});

test("Dashboard KnoxHub and Notifications headers stay usable at all UAT widths", async ({ page }, info) => {
  const state = await fixture(page, "CONFIRMED");
  const skill = { id: "python", name: "Python Programming Fundamentals", tier: "AMATEUR" };
  state.matches = [{ id: "student-b", name: "Synthetic Peer With A Long Responsive Name", avatarUrl: null,
    matchScore: null, isReciprocal: true, offeredSkills: [skill], wantedSkills: [skill],
    matchingOfferedSkills: [skill], matchingWantedSkills: [skill], matchDetails: null }];
  for (const theme of ["light", "dark"]) {
    await page.addInitScript(theme => localStorage.setItem("theme_student-a", theme), theme);
    for (const path of ["/dashboard", "/knox-hub", "/notification"]) {
      await page.goto(path);
      if (path === "/knox-hub") await page.getByRole("button", { name: "Compatible Matches", exact: true }).click();
      const header = page.locator("header.knoxite-student-header");
      await expect(header).toBeVisible();
      for (const width of [320, 360, 375, 390, 430, 768, 1280]) {
        await page.setViewportSize({ width, height: 750 });
        const horizontal = await header.evaluate(el => {
          const box = el.getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth;
        });
        expect(horizontal, path + " at " + width + "px in " + theme).toBe(true);
      }
      if (path === "/dashboard" || path === "/knox-hub") {
        await page.setViewportSize({ width: 390, height: 750 });
        const card = page.getByRole("article", { name: /Synthetic Peer.*compatible match/ });
        await card.getByRole("button", { name: "Why this recommendation?", exact: true }).click();
        await expect(card.getByRole("link", { name: "View Profile" })).toBeVisible();
        await expect(card.getByText("Match Details", { exact: true })).toHaveCount(0);
        await card.screenshot({ path: info.outputPath(path.slice(1) + "-match-" + theme + ".png") });
      }
    }
  }
});


test("responsive student polish keeps headings readable and full badge guidance accessible",async({page},info)=>{
  // Twenty-four full document loads plus layout checks and screenshots.
  test.setTimeout(60000);
  await fixture(page,"COMPLETED");
  for(const theme of ["light","dark"] as const){
    await page.addInitScript(theme=>localStorage.setItem("theme_student-a",theme),theme);
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:840});await page.goto("/dashboard");
      const headings=page.locator(".dashboard-section-heading");await expect(headings).toHaveCount(2);
      for(const row of await headings.all()){
        const heading=await row.getByRole("heading").boundingBox(),button=await row.getByRole("button").boundingBox();
        if(width<640)expect(button!.y).toBeGreaterThanOrEqual(heading!.y+heading!.height);
        else expect(Math.abs(button!.y-heading!.y)).toBeLessThan(10);
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      if(width===320)await page.screenshot({path:info.outputPath(`dashboard-${theme}.png`)});
      await page.goto("/profile");
      await expect(page.getByRole("main")).not.toHaveCSS("position","fixed");
      const statistics=page.getByRole("group",{name:"Exchange statistics"});
      const noReviews=statistics.getByText("No reviews yet",{exact:true});
      await expect(noReviews).toBeVisible();
      // A wider fallback reproduces Linux's three-line wrap on Windows too.
      for(const font of ["","Arial, sans-serif","Verdana, sans-serif"]){
        await noReviews.evaluate((el,font)=>el.style.fontFamily=font,font);
        expect((await noReviews.boundingBox())!.height).toBeLessThan(44);
        const layout=await noReviews.evaluate(el=>{
          const box=el.getBoundingClientRect(),column=el.parentElement!.parentElement!.getBoundingClientRect();
          const range=document.createRange();range.selectNodeContents(el);
          return {fontSize:parseFloat(getComputedStyle(el).fontSize),visible:getComputedStyle(el).visibility,
            fits:[...range.getClientRects()].every(r=>r.left>=column.left&&r.right<=column.right&&r.top>=box.top&&r.bottom<=box.bottom),
            unclipped:el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight};
        });
        expect(layout.fontSize).toBeGreaterThanOrEqual(12);
        expect(layout.visible).toBe("visible");expect(layout.fits).toBe(true);expect(layout.unclipped).toBe(true);
      }
      await noReviews.evaluate(el=>el.style.fontFamily="");
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      if(width===320)await page.screenshot({path:info.outputPath(`profile-${theme}.png`)});
      await page.goto("/my-skills");
      await expect(page.locator(".knoxite-surface").first()).toBeVisible();
      const summary=page.getByText("About skills",{exact:true});await summary.click();
      await expect(page.getByText("Basic knowledge assessment passed, demonstrating foundational familiarity, not formal certification.",{exact:true})).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await page.goto("/community-forum");await expect(page.locator(".knoxite-surface").first()).toBeVisible();
    }
  }
});


test("remaining student workspaces keep visible content and controls inside narrow viewports",async({page},info)=>{
  // Twelve document loads and six full workspace captures share this budget.
  test.setTimeout(45000);
  await fixture(page,"COMPLETED");
  const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
  await page.route("**/api/analytics/me",route=>route.fulfill({json:{metrics:{completedSwaps:0,averageRating:null},skills:[],exchanges:[]}}));
  await page.route("**/api/forum/posts/ui-post",route=>route.fulfill({json:{id:"ui-post",title:"Synthetic discussion for layout review",content:"Synthetic discussion content.",category:"GENERAL",author:{id:"student-b",name:"Synthetic Partner"},createdAt:"2026-11-01T00:00:00Z",comments:[],_count:{comments:0}}}));
  await page.route("**/api/assessments/offerings/ui-offering",route=>route.fulfill({json:{offeringId:"ui-offering",skillName:"Python Programming Fundamentals",tier:"NOT_ASSESSED",isActive:true,levels:["BASIC","ADVANCED"].map(level=>({level,supported:false,eligible:false,reason:"Assessment unavailable",activeAttemptId:null,nextEligibleAt:null,passingPercent:null,questionCount:null,learningOutcomes:null,attemptCount:0})),attempts:[]}}));
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:840});
    for(const path of ["/achievements","/activity-timeline","/security","/report?userId=student-b","/community-forum/ui-post","/assessments/offerings/ui-offering"]){
      await page.goto(path); if(path==="/knox-hub") await page.getByRole("button",{name:"Compatible Matches",exact:true}).click();await expect(page.locator("main").first()).toBeVisible();await page.waitForTimeout(100);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path).toBe(true);
      if(width===320)await page.screenshot({path:info.outputPath(path.replace(/[^a-z0-9]/gi,"_")+".png")});
    }
  }
  expect(errors).toEqual([]);
});
