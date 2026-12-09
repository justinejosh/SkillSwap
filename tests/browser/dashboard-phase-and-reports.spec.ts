import {test,expect,Page} from "@playwright/test";

async function fixture(page:Page){
  const state:any={calendar:[],calendarFails:false,reports:[],posts:[],swaps:[]};
  await page.addInitScript(()=>{localStorage.setItem("knoxite_token","synthetic-phase-token");localStorage.setItem("knoxite_user",JSON.stringify({id:"viewer",role:"USER",name:"Synthetic Viewer"}));(localStorage.setItem("knoxite:onboarding:v1:viewer", "true"));});
  await page.route("**/*",async route=>{
    const u=new URL(route.request().url());if(u.origin==="http://127.0.0.1:5174")return route.continue();if(u.origin!=="http://127.0.0.1:5009")return route.abort();const p=u.pathname;
    if(p==="/api/profile")return route.fulfill({json:{id:"viewer",name:"Synthetic Viewer",role:"USER",offeredSkills:[],wantedSkills:[]}});
    if(p==="/api/users/peer/profile")return route.fulfill({json:{id:"peer",name:"Synthetic Reported Student",avatarUrl:null,
      program:{label:"Computer Science"},yearLevel:{name:"Second Year"},department:{name:"College of Computing"}}});
    if(p==="/api/auth/session-status")return route.fulfill({json:{enabled:false}});
    if(p==="/api/swaps")return route.fulfill({json:state.swaps});
    if(p==="/api/sessions")return route.fulfill(state.calendarFails?{status:503,json:{error:"Calendar unavailable"}}:{json:state.calendar});
    if(p==="/api/reports/capabilities")return route.fulfill({json:{imageEvidenceEnabled:false}});
    if(p==="/api/reports"){
      if(route.request().method()==="POST"){state.posts.push(route.request().postDataJSON());return route.fulfill({status:201,json:{id:"saved",status:"PENDING"}});}
      return route.fulfill({json:state.reports});
    }
    return route.fulfill({json:[]});
  });return state;
}

test("Active Swaps reports agreement, planning, confirmation and review phases independently",async({page})=>{
  const state=await fixture(page);const base={id:"phase",requesterId:"viewer",receiverId:"partner",requester:{id:"viewer",name:"Synthetic Viewer"},receiver:{id:"partner",name:"Synthetic Partner"},offeredSkill:{name:"Python"},wantedSkill:{name:"SQL"},status:"CONFIRMED",integrityVerified:true,agreementVersion:1,sessions:3,requesterApprovedAt:"2026-01-01T00:00Z",receiverApprovedAt:"2026-01-01T00:00Z",requesterSessions:0,receiverSessions:0};
  const cases=[
    {patch:{status:"PENDING_AGREEMENT",requesterApprovedAt:null,receiverApprovedAt:null},text:"Waiting for both students to approve the agreement.",progress:false},
    {patch:{status:"PENDING_AGREEMENT",receiverApprovedAt:null},text:"Waiting for Synthetic Partner to approve the agreement.",progress:false},
    {patch:{status:"PENDING_AGREEMENT",requesterApprovedAt:null},text:"Waiting for you to approve the agreement.",progress:false},
    {patch:{receiverApprovedAt:null},text:"Open the agreement to check its current status.",progress:false},
    {patch:{},text:"Agreement approved. Ready to coordinate your sessions.",progress:false},
    {patch:{},scheduled:true,text:"Agreement approved. Ready to coordinate your sessions.",progress:false},
    {patch:{requesterSessions:1},text:"Exchange in progress",progress:true},
    {patch:{requesterSessions:3},text:"Waiting for your partner to confirm their sessions.",progress:true},
    {patch:{receiverSessions:3},text:"Waiting for you to confirm your sessions.",progress:true},
    {patch:{requesterSessions:3,receiverSessions:3},text:"All sessions confirmed — ready for reviews.",progress:true},
  ];
  for(const item of cases){state.swaps=[{...base,...item.patch}];state.calendar=item.scheduled?[{swapId:"phase",scheduledAt:"2026-12-01T02:00:00Z"}]:[];await page.goto("/dashboard");const card=page.getByRole("article",{name:"Exchange with Synthetic Partner",exact:true});await expect(card).toContainText(item.text);await expect(card.getByRole("progressbar")).toHaveCount(item.progress?1:0);if(item.progress)await expect(card).toContainText(`Your confirmations: ${item.patch.requesterSessions||0} / 3`);else await expect(card).not.toContainText("Your confirmations:");expect(state.posts).toHaveLength(0);}
  state.calendarFails=true;state.swaps=[base];await page.reload();await expect(page.getByRole("article",{name:"Exchange with Synthetic Partner",exact:true})).toContainText("Agreement approved. Ready to coordinate your sessions.");await expect(page.getByText("scheduling pending",{exact:false})).toHaveCount(0);
  state.swaps = [{ ...base, status: "PENDING_AGREEMENT", requesterApprovedAt: null }];
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("article", { name: "Exchange with Synthetic Partner" }))
    .toContainText("Waiting for you to approve the agreement.");
  // Receiver perspective uses the same authoritative independent counts.
  state.swaps=[{...base,requesterId:"partner",receiverId:"viewer",requester:base.receiver,receiver:base.requester,requesterSessions:3,receiverSessions:1}];await page.reload();const card=page.getByRole("article",{name:"Exchange with Synthetic Partner",exact:true});await expect(card).toContainText("Waiting for you to confirm your sessions.");await expect(card).toContainText("Your confirmations: 1 / 3");
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});for(const dark of [false,true]){await page.evaluate(d=>document.documentElement.classList.toggle("dark",d),dark);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}}
});

test("report form explains unavailable private image storage and still submits text only",async({page})=>{
  const state=await fixture(page);await page.goto("/report?userId=peer");await expect(page.getByLabel("Supporting Evidence (Optional)",{exact:true})).toHaveCount(0);await expect(page.getByText("Photo attachments are turned off. You can still submit a text-only report.",{exact:true})).toBeVisible();
  const target = page.getByRole("region", { name: "Reported student" });
  await expect(target).toContainText("Synthetic Reported Student");
  await expect(target).toContainText("Computer Science · Second Year · College of Computing");
  await expect(target.locator('[data-slot="avatar-fallback"]')).toHaveText("SS");
  await expect(page.getByLabel("Student ID", { exact: true })).toHaveCount(0);
  await page.getByLabel("Description",{exact:true}).fill("Synthetic testing concern only.");await page.getByRole("button",{name:"Submit Report",exact:true}).click();await expect(page.getByRole("status").filter({hasText:"Report saved"})).toBeVisible();expect(state.posts).toEqual([{targetId:"peer",reason:"NO_SHOW",description:"Synthetic testing concern only."}]);
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});

test("profile initials replace a broken photo without a request loop or losing the saved preference", async ({ page }, info) => {
  await fixture(page);
  const broken = "https://photos.example.invalid/missing.jpg";
  let avatarUrl = broken;
  let imageRequests = 0;
  const changes: unknown[] = [];
  await page.route(broken, route => {
    imageRequests++;
    return route.abort();
  });
  await page.route(/\/api\/profile\/?$/, route => route.fulfill({
    json: { id: "viewer", name: "Synthetic Viewer", email: "viewer@example.invalid", role: "USER",
      avatarUrl, offeredSkills: [], wantedSkills: [], metrics: { averageRating: null, ratingCount: 0, completedSwaps: 0 } },
  }));
  await page.route("**/api/academic-options", route => route.fulfill({ json: { programs: [], yearLevels: [] } }));
  await page.route("**/api/profile/update", route => {
    const change = route.request().postDataJSON();
    changes.push(change);
    if (changes.length === 1) return route.fulfill({ status: 503, json: { error: "Could not save your photo. Try again." } });
    avatarUrl = change.avatarUrl;
    return route.fulfill({ json: { message: "Profile updated." } });
  });
  await page.goto("/profile");
  await expect(page.locator('[data-slot="avatar-fallback"]').first()).toHaveText("SV");
  await expect.poll(() => imageRequests).toBeGreaterThan(0);
  expect(imageRequests).toBeLessThanOrEqual(2);
  expect(changes).toEqual([]);
  await page.getByText("Change photo", { exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: "Upload photo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Use Google photo" })).toHaveCount(0);
  const initialRequests = imageRequests;
  const photo = page.getByRole("dialog", { name: "Profile photo" });
  await photo.getByRole("button", { name: "Use initials" }).press("Enter");
  await expect(photo.getByText("Preview: Initials")).toBeVisible();
  expect(changes).toEqual([]);
  await photo.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Change photo" })).toBeFocused();
  expect(changes).toEqual([]);
  await page.getByRole("button", { name: "Change photo" }).click();
  await photo.getByRole("button", { name: "Use initials" }).click();
  await photo.getByRole("button", { name: "Save changes" }).click();
  await expect(photo.getByRole("alert")).toHaveText("Could not save your photo. Try again.");
  await expect(photo.getByText("Preview: Initials")).toBeVisible();
  await expect(photo.getByText("Your avatar now uses initials.")).toHaveCount(0);
  expect(avatarUrl).toBe(broken);
  await photo.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Your avatar now uses initials.")).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-slot="avatar-fallback"]').first()).toHaveText("SV");
  await page.getByText("Change photo", { exact: true }).press("Enter");
  await expect(page.getByText("Saved: Initials", { exact: true })).toBeVisible();
  expect(imageRequests).toBe(initialRequests);
  expect(changes).toEqual([{ avatarUrl: "" }, { avatarUrl: "" }]);
  await page.screenshot({ path: info.outputPath("profile-initials.png") });
});

test("report target stays locked until a valid profile is resolved", async ({ page }) => {
  const state = await fixture(page);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let lookupStatus = 503;
  await page.route("**/api/users/peer/profile", async route => {
    await pending;
    if (lookupStatus === 200) return route.fallback();
    await route.fulfill({ status: lookupStatus, json: { error: "Synthetic lookup error" } });
  });
  const submit = page.getByRole("button", { name: "Submit Report" });
  await page.goto("/report");
  await expect(page.getByText(/Open the student's profile/)).toBeVisible();
  await expect(submit).toBeDisabled();
  await page.goto("/report?userId=peer");
  await expect(page.getByText("Loading student profile…")).toBeVisible();
  await expect(submit).toBeDisabled();
  release();
  await expect(page.getByText("We couldn't load this student's profile.")).toBeVisible();
  await expect(submit).toBeDisabled();
  lookupStatus = 404;
  await page.getByRole("button", { name: "Retry profile lookup" }).click();
  await expect(page.getByText(/This report link does not identify a student/)).toBeVisible();
  await expect(submit).toBeDisabled();
  expect(state.posts).toEqual([]);
});

for(const dark of [false,true])test(`report surface and compact back navigation match Dashboard in ${dark?"dark":"light"} mode`,async({page},info)=>{
  const state=await fixture(page);
  await page.addInitScript(d=>{localStorage.setItem("theme_viewer",d?"dark":"light");},dark);
  await page.goto("/dashboard");await expect(page.getByRole("heading",{name:"Recommended Skill Partners",exact:true})).toBeVisible();
  await page.evaluate(d=>document.documentElement.classList.toggle("dark",d),dark);
  const expected=await page.locator(".knoxite-surface").first().evaluate(el=>({base:getComputedStyle(el).backgroundColor,image:getComputedStyle(el).backgroundImage,pattern:getComputedStyle(el,"::before").backgroundImage}));
  await page.goto("/report?userId=peer");await expect(page.getByRole("heading",{name:"Report a concern",exact:true})).toBeVisible();
  await page.evaluate(d=>document.documentElement.classList.toggle("dark",d),dark);
  const surface=page.locator("main.knoxite-surface");
  await expect.poll(()=>surface.evaluate(el=>({base:getComputedStyle(el).backgroundColor,image:getComputedStyle(el).backgroundImage,pattern:getComputedStyle(el,"::before").backgroundImage}))).toEqual(expected);
  const back=page.getByRole("link",{name:"Back to Dashboard",exact:true});await expect(back).toHaveAttribute("href","/dashboard");await expect(back.locator("svg")).toHaveCount(1);
  await expect(back).toHaveClass(/border/);await back.focus();await expect(back).toBeFocused();
  for(const width of [320,375,390,430,1280]){await page.setViewportSize({width,height:844});await expect(page.getByLabel("Description",{exact:true})).toBeVisible();const bounds=await back.boundingBox();expect(bounds!.height).toBeLessThan(50);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await page.screenshot({path:info.outputPath(`report-${dark?"dark":"light"}.png`),fullPage:true});
  await back.focus();await page.keyboard.press("Enter");await expect(page).toHaveURL(/\/dashboard$/);expect(state.posts).toHaveLength(0);
});
test("photo upload validates selections and preserves the saved photo until replacement succeeds", async ({ page }, info) => {
  await fixture(page);
  const uploads: Buffer[] = [];
  let avatarUrl = "";
  await page.route(/\/api\/profile\/?$/, route => route.fulfill({
    json: { id: "viewer", name: "Synthetic Viewer", email: "viewer@example.invalid", role: "USER",
      avatarUrl, offeredSkills: [], wantedSkills: [], metrics: { averageRating: null, ratingCount: 0, completedSwaps: 0 } },
  }));
  await page.route("**/api/academic-options", route => route.fulfill({ json: { programs: [], yearLevels: [] } }));
  await page.route("**/api/profile/photo", route => {
    expect(route.request().headers()["content-type"]).toBe("application/octet-stream");
    uploads.push(route.request().postDataBuffer()!);
    if (uploads.length === 1)
      return route.fulfill({ status: 503, json: { error: "Could not save your photo. Try again." } });
    avatarUrl = "data:image/png;base64," + uploads.at(-1)!.toString("base64");
    return route.fulfill({ json: { avatarUrl } });
  });

  await page.goto("/profile");
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 320;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "blue";
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const png = Buffer.from(image, "base64");
  const opener = page.getByRole("button", { name: "Change photo" });
  await opener.click();
  const photo = page.getByRole("dialog", { name: "Profile photo" });
  const input = photo.locator('input[type="file"]');
  const save = photo.getByRole("button", { name: "Save changes" });
  await expect(photo.getByText("JPG, PNG or WebP. Maximum file size: 5 MB.")).toBeVisible();
  await input.setInputFiles({ name: "oversized.png", mimeType: "image/png", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await expect(photo.getByRole("alert")).toHaveText("Choose a photo no larger than 5 MB.");
  await input.setInputFiles({ name: "invalid.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await expect(photo.getByRole("alert")).toHaveText("Choose a valid JPG, PNG or WebP image.");
  await input.setInputFiles({ name: "truncated.png", mimeType: "image/png", buffer: png.subarray(0, 16) });
  await expect(photo.getByRole("alert")).toHaveText("Choose a valid JPG, PNG or WebP image.");
  await expect(save).toBeDisabled();
  expect(uploads).toHaveLength(0);

  // The bytes, rather than the file picker's declared type, identify the image.
  await input.setInputFiles({ name: "synthetic.png", mimeType: "application/octet-stream", buffer: png });
  await expect(photo.getByText("Preview: Uploaded photo")).toBeVisible();
  await expect(photo.getByText("Saved: Initials")).toBeVisible();
  await expect.poll(() => photo.locator("img").evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([512, 256]);
  for (const width of info.project.name === "mobile" ? [320, 390] : [820, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const dark of [false, true]) {
      await page.evaluate(value => document.documentElement.classList.toggle("dark", value), dark);
      const bounds = await photo.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      await expect(save).toBeInViewport();
      await page.screenshot({ animations: "disabled", path: info.outputPath("profile-photo-" + width + (dark ? "-dark" : "-light") + ".png") });
    }
  }

  if (info.project.name === "mobile") {
    await page.setViewportSize({ width: 667, height: 375 });
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport();
  }
  await save.click();
  await expect(photo.getByRole("alert")).toHaveText("Could not save your photo. Try again.");
  await expect(photo.getByText("Saved: Initials")).toBeVisible();
  await expect(photo.getByText("Preview: Uploaded photo")).toBeVisible();
  await save.click();
  await expect(photo).toBeHidden();
  expect(uploads).toEqual([png, png]);
  await opener.click();
  await expect(photo.getByText("Saved: Uploaded photo")).toBeVisible();
});
