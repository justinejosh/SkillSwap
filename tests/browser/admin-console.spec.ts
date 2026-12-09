import { test, expect, type Locator, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const catalog=JSON.parse(readFileSync("knoxite-backend/config/skill-catalog.json","utf8")).skills;
const academic=JSON.parse(readFileSync("knoxite-backend/config/academic-catalog.json","utf8"));
const departments=JSON.parse(readFileSync("knoxite-backend/config/provisional-departments.json","utf8"));
async function fixture(page:Page,{role="ADMIN",theme="light",empty=false}={}) {
  page.setDefaultTimeout(10000);
  const state:any={role,requests:[],mutations:[],failure:"",failRetire:false,users:Array.from({length:25},(_,i)=>({id:`u-${i}`,name:`Synthetic Account ${i}`,email:`synthetic-account-${i}-long-address@fixture.test`,role:i===0?"ADMIN":"USER",isSuspended:i===2,createdAt:"2026-11-01T00:00:00Z"})),reports:[{id:"report",reporter:{name:"Synthetic Reporter"},target:{id:"u-1",name:"Synthetic Reported Student"},reason:"NO_SHOW",status:"PENDING",description:"Synthetic concern, not real student data.",createdAt:"2026-11-01T00:00:00Z"}],catalog:catalog.map((p:any,i:number)=>({...p,skillId:`s-${i}`,supply:i===0?0:i===1?9:2,demand:i===0?8:i===1?0:3,availability:"AVAILABLE"}))};
  state.catalog[5]={...state.catalog[5],supply:null,demand:null,availability:"NOT_INITIALIZED"};
  state.banks=empty?[]:catalog.slice(0,15).map((s:any,i:number)=>({id:`bank-${i}`,title:`Synthetic ${s.name}`,skill:{id:`s-${i}`,name:s.name,category:s.category},level:i%2?"ADVANCED":"BASIC",versions:[2,1].map(v=>({id:`v-${i}-${v}`,version:v,status:v===2?"PUBLISHED":"RETIRED",questionCount:i%2?6:10,passingPercent:80,durationMinutes:20,maxStarts:3,windowHours:168,cooldownHours:24,_count:{attempts:i},learningOutcomes:"Synthetic fixture learning objectives.",createdAt:"2026-11-01T00:00Z",validatedAt:"2026-11-02T00:00Z",validatedById:"synthetic-reviewer",publishedAt:"2026-11-03T00:00Z",validationNotes:JSON.stringify({scope:"Local project-owner/team pilot only; not faculty or university approval",sourceHash:"b".repeat(64)}),items:[{kind:i%2?"APPLIED_CHOICE":"MULTIPLE_CHOICE",prompt:"SYNTHETIC PRIVATE PROMPT",competency:"Fixture only",rubric:"Synthetic grading rule",explanation:"Synthetic answer explanation.",options:[{text:"PRIVATE KEY FIXTURE",isCorrect:true},{text:"Synthetic distractor",isCorrect:false}]},{kind:i%2?"APPLIED_CHOICE":"MULTIPLE_CHOICE",prompt:"SECOND SYNTHETIC PROMPT",options:[{text:"Synthetic answer",isCorrect:true}]}]}))}));
  if(!empty)state.banks[0].versions.unshift({...state.banks[0].versions[0],id:"draft",version:3,status:"DRAFT",validatedAt:null,validationNotes:null});
  state.programs=academic.programs.map((p:any)=>{const d=departments.departments.find((d:any)=>d.programCodes.includes(p.code));return{...p,id:p.code,department:{id:d.code,name:d.name},mappingValidatedAt:"2026-11-01T00:00Z",mappingValidatedById:"synthetic-admin",mappingVersion:1,mappingNotes:"Synthetic mapping evidence; not an institutional approval.",yearLevels:academic.yearLevels.slice(0,["BSIT","BSIHM-CA","BSIHM-HACLO"].includes(p.code)?1:4).map((y:any)=>({...y,id:y.code}))};});
  state.evaluations=empty?[]:Array.from({length:8},(_,i)=>({id:`evaluation-${i}`,reviewer:{name:`Synthetic Reviewer ${i}`},reviewee:{name:`Synthetic Partner ${i}`},rating:i%5+1,comment:i===0?null:`Synthetic feedback ${i}`,createdAt:`2026-11-${String(i+1).padStart(2,"0")}T12:00:00Z`,isValidated:true,countedInOverview:true,swap:{id:`exchange-${i}`,status:"COMPLETED",offeredSkill:{name:"Python Programming Fundamentals"},wantedSkill:{name:"SQL Fundamentals"}}}));
  state.evalQueries=[];
  state.adminEmail="private-admin@fixture.test";
  state.recentUsers=[];
  state.users[1]={...state.users[1],program:state.programs[0],yearLevel:state.programs[0].yearLevels[0]};
  state.months=[{period:"2026-06",rate:null,completed:0,eligibleConcluded:0,excludedConcluded:0},{period:"2026-07",rate:null,completed:0,eligibleConcluded:0,excludedConcluded:2},{period:"2026-08",rate:0,completed:0,eligibleConcluded:1,excludedConcluded:0},{period:"2026-09",rate:null,completed:0,eligibleConcluded:0,excludedConcluded:0},{period:"2026-10",rate:null,completed:0,eligibleConcluded:0,excludedConcluded:0},{period:"2026-11",rate:80,completed:4,eligibleConcluded:5,excludedConcluded:0}];
  state.mentors=empty?[]:[{id:"ranked",name:"Synthetic Mentor",rating:4.5,reviews:4,uniqueCompletedPartners:2}];state.activity=empty?[]:[{id:"ranked",name:"Synthetic Mentor",uniqueCompletedPartners:2,completionRate:.8,totalSwaps:12}];
  state.replies=[{id:"reply",content:"Synthetic reply",author:{id:"replier",name:"Synthetic Replier"},createdAt:"2026-11-01T00:00Z"}];
  state.posts=empty?[]:[{id:"post",title:"Synthetic forum thread",content:"Full synthetic discussion",category:"GENERAL",author:{name:"Synthetic Author"},createdAt:"2026-11-01T00:00Z",_count:{comments:1}}];
  await page.addInitScript(({theme})=>{localStorage.setItem("knoxite_token","synthetic-admin-session");localStorage.setItem("knoxite_user",JSON.stringify({id:"admin",role:"ADMIN"}));if(!localStorage.getItem("theme_admin"))localStorage.setItem("theme_admin",theme);(localStorage.setItem("knoxite:onboarding:v1:admin", "true"));},{theme});
  await page.route("**/*",async route=>{const u=new URL(route.request().url()),p=u.pathname,m=route.request().method();if(u.origin==="http://127.0.0.1:5174")return route.continue();if(u.origin!=="http://127.0.0.1:5009")return route.abort();state.requests.push(`${m} ${p}`);
    if(state.failure===p)return route.fulfill({status:503,json:{error:"Synthetic endpoint unavailable"}});
    if(m!=="GET"){const body=route.request().postDataJSON();state.mutations.push({path:p,method:m,body});if(state.failRetire&&p.endsWith("/retire"))return route.fulfill({status:503,json:{error:"Retirement unavailable in fixture"}});if(p.startsWith("/api/forum/posts/post/comments/")&&m==="DELETE"){state.replies=state.replies.filter((r:any)=>r.id!==p.split("/").pop());state.posts[0]._count.comments=state.replies.length;}if(p==="/api/auth/logout")return route.fulfill({json:{message:"Signed out"}});if(p==="/api/admin/reports/report"){state.reports[0]={...state.reports[0],status:body.status,resolution:body.resolution};}return route.fulfill({status:p.endsWith("/versions")?201:200,json:{id:"synthetic-new",message:"Synthetic action saved"}});}
    if(p==="/api/profile")return route.fulfill({json:{id:"admin",name:"Synthetic Admin",role:state.role,email:state.adminEmail,offeredSkills:[],wantedSkills:[],metrics:{}}});
    if(p==="/api/auth/methods")return route.fulfill({json:{hasPassword:true,googleEnabled:false,googleLinked:null}});
    if(p==="/api/auth/admin-recovery")return route.fulfill({json:{status:"pending"}});
    if(p==="/api/auth/session-status")return route.fulfill({json:{enabled:false}});
    if(p==="/api/analytics")return route.fulfill({json:{systemHealth:{totalUsers:2,totalReviews:state.evaluations.filter((r:any)=>r.countedInOverview).length,totalSwaps:5},swapMetrics:{completedSwaps:4,activeSwaps:0,pendingSwaps:1,legacyConcludedSwaps:0},monthlyCompletion:state.months,trends:{months:state.months.map((month:any,i:number)=>({period:month.period,completed:month.completed,cancelled:month.excludedConcluded,registeredStudents:i})),outcomes:[{outcome:"Completed",count:4},{outcome:"Cancelled",count:2}]},skillTrends:{catalog:state.catalog},reporting:{undatedConcluded:0}}});
    if(p==="/api/admin/peer-evaluations"){
      state.evalQueries.push(Object.fromEntries(u.searchParams));
      const mode=u.searchParams.get("validation"),search=(u.searchParams.get("search")||"").toLowerCase(),rating=u.searchParams.get("rating");
      const rows=state.evaluations.filter((r:any)=>(mode==="COUNTED"?r.countedInOverview:mode==="VALIDATED"?r.isValidated:mode==="UNVALIDATED"?!r.isValidated:true)&&(!rating||r.rating===Number(rating))&&`${r.reviewer.name} ${r.reviewee.name}`.toLowerCase().includes(search)).sort((a:any,b:any)=>(u.searchParams.get("sort")==="oldest"?1:-1)*a.createdAt.localeCompare(b.createdAt));
      const page=Number(u.searchParams.get("page")),pageSize=Number(u.searchParams.get("pageSize"));return route.fulfill({json:{reviews:rows.slice((page-1)*pageSize,page*pageSize),page,pageSize,total:rows.length,validation:mode}});
    }
    if(p==="/api/admin/dashboard-data")return route.fulfill({json:{stats:{totalUsers:3,reportedIssues:1},recentUsers:state.recentUsers}});
    if(p==="/api/admin/user-directory-options")return route.fulfill({json:{programs:state.programs,yearLevels:academic.yearLevels.map((y:any)=>({...y,id:y.code}))}});
    if(p==="/api/admin/users"){let rows=state.users.filter((a:any)=>(!u.searchParams.get("role")||a.role===u.searchParams.get("role"))&&(!u.searchParams.get("programId")||a.program?.id===u.searchParams.get("programId"))&&(!u.searchParams.get("yearLevelId")||a.yearLevel?.id===u.searchParams.get("yearLevelId"))&&(!u.searchParams.get("status")||a.isSuspended===(u.searchParams.get("status")==="SUSPENDED"))&&`${a.name} ${a.email}`.toLowerCase().includes((u.searchParams.get("search")||"").toLowerCase()));const page=Number(u.searchParams.get("page"));return route.fulfill({json:{users:rows.slice((page-1)*20,page*20),page,pageSize:20,total:rows.length}});}
    if(p==="/api/admin/assessments")return route.fulfill({json:state.banks});
    if(p==="/api/admin/assessment-catalog")return route.fulfill({json:catalog.map((s:any,i:number)=>({...s,id:`s-${i}`}))});
    if(p==="/api/admin/academic-programs")return route.fulfill({json:{programs:state.programs,departments:departments.departments.map((d:any)=>({...d,id:d.code,isActive:true})),yearLevels:academic.yearLevels.map((y:any)=>({...y,id:y.code})),provisionalDraft:departments}});
    if(p==="/api/admin/moderation-audit")return route.fulfill({json:{records:[],total:0}});
    if(p==="/api/admin/reports")return route.fulfill({json:empty?[]:state.reports});
    if(p==="/api/forum/posts")return route.fulfill({json:state.posts});
    if(p==="/api/forum/posts/post")return route.fulfill({json:{...state.posts[0],comments:state.replies}});
    if(p==="/api/leaderboard")return route.fulfill({json:{topMentors:state.mentors}});if(p==="/api/leaderboard/swaps")return route.fulfill({json:state.activity});
    if(p==="/api/admin/integrity/signals")return route.fulfill({json:{signals:[],users:[]}});if(p==="/api/admin/integrity/reviews")return route.fulfill({json:[]});
    return route.fulfill({json:[]});
  });return state;
}
async function expectUnavailableActivity(cell: Locator) {
  await expect(cell.getByText("Unavailable", { exact: true })).toBeVisible();
  await expect(cell).toHaveAccessibleName(/^(?:Activity\s*)?Unavailable$/);
}
async function openAdministratorAccount(page: Page) {
  await expect(page.locator("#admin-page-title")).toBeVisible();
  const menu = page.getByRole("button", { name: "Administrator navigation", exact: true });
  if (await menu.isVisible() && await menu.getAttribute("aria-expanded") === "false") await menu.press("Enter");
  return page.getByRole("region", { name: "Administrator account", exact: true });
}
async function nav(page:Page,name:string){const toggle=page.getByRole("button",{name:"Administrator navigation",exact:true});if(await toggle.isVisible())await toggle.click();await page.getByRole("navigation",{name:"Admin navigation",exact:true}).getByRole("link",{name,exact:true}).click();}

for (const theme of ["light", "dark"]) {
  test(`${theme} directory overlays and administrator security preserve context`, async ({ page }, info) => {
    const state = await fixture(page, { theme });
    state.adminEmail = "synthetic@knoxite.admin";
    await page.goto("/admin-dashboard?section=students");
    const search = page.getByLabel("Search accounts", { exact: true });
    const selectedEmail = state.users[1].email;
    await search.fill(selectedEmail);
    const trigger = page.getByRole("button", { name: "View details for Synthetic Account 1", exact: true });
    await expect(trigger).toBeVisible();
    await page.screenshot({ path: info.outputPath("directory.png"), fullPage: true });
    const table = page.getByRole("table", { name: "Registered account directory", includeHidden: true });
    const original = await table.evaluate(el => ({ width: el.clientWidth, x: el.getBoundingClientRect().x }));
    await trigger.focus();
    const scroll = await page.evaluate(() => scrollY);
    await page.keyboard.press("Enter");
    const panel = page.getByRole("dialog", { name: "Synthetic Account 1", exact: true });
    await expect(panel.getByText("Unavailable", { exact: true })).toBeVisible();
    await expect(panel).toContainText(state.programs[0].department.name);
    expect(await table.evaluate(el => ({ width: el.clientWidth, x: el.getBoundingClientRect().x }))).toEqual(original);
    await page.screenshot({ path: info.outputPath("student-detail.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(search).toHaveValue(selectedEmail);
    expect(await page.evaluate(() => scrollY)).toBe(scroll);
    state.failure = "/api/admin/users";
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Showing previously loaded accounts");
    await expect(trigger).toBeVisible();
    expect(state.requests.some((entry: string) => entry.includes("session-activity"))).toBe(false);
    const account = await openAdministratorAccount(page);
    await account.getByRole("link", { name: "Account Security", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Account Security", exact: true })).toBeVisible();
    await expect(page.getByText("Admin login ID", { exact: true })).toBeVisible();
    await expect(page.getByText("synthetic@knoxite.admin", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: "Change password", exact: true })).toBeEnabled();
    await expect(page.getByText("Verify recovery contact", { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("account-security.png"), fullPage: true });
    expect(state.mutations).toHaveLength(0);
  });
}

for (const theme of ["light", "dark"]) {
  test(`${theme} student evaluations link matches Overview and supports server filters and pagination`, async ({page},info) => {
    const state=await fixture(page,{theme});
    const exemplar=state.evaluations[0];
    state.evaluations=Array.from({length:25},(_,i)=>({...exemplar,id:`review-${i}`,rating:i%5+1,createdAt:`2026-11-${String(i+1).padStart(2,"0")}T12:00:00Z`,comment:i===0?null:`Synthetic feedback ${i}`}));
    state.evaluations.push({...exemplar,id:"excluded",isValidated:false,countedInOverview:false,comment:"Synthetic unvalidated feedback"});
    await page.goto("/admin-dashboard");
    const metric=page.locator(".admin-metric").filter({has:page.getByRole("heading",{name:"Student Evaluations",exact:true})});
    await expect(metric.locator(".admin-metric-value")).toHaveText("25");
    await metric.getByRole("link",{name:"Student Evaluations",exact:true}).click();
    await expect(page).toHaveURL(/section=evaluations/);
    const table=page.getByRole("table",{name:"Student evaluations",exact:true});
    await expect(table.locator("tbody tr")).toHaveCount(20);
    await expect(page.getByRole("status")).toHaveText("Showing 20 of 25 matching evaluations.");
    const detail = table.getByRole("button", { name: /View details/ }).first();
    await detail.click();
    await expect(page.getByRole("dialog", { name: "Evaluation details" })).toContainText("Python Programming Fundamentals ⇄ SQL Fundamentals");
    await page.keyboard.press("Escape");
    await expect(detail).toBeFocused();
    await expect(table.locator("tbody tr").first()).toContainText("Synthetic feedback 24");
    await page.getByRole("button",{name:"Next",exact:true}).click();
    await expect(table.locator("tbody tr")).toHaveCount(5);
    await expect(table).toContainText("No written feedback.");
    await page.getByLabel("Rating",{exact:true}).selectOption("4");
    await expect(table.locator("tbody tr")).toHaveCount(5);
    await expect(page.getByText("Page 1 of 1",{exact:false})).toBeVisible();
    await page.getByLabel("Search student names",{exact:true}).fill("Synthetic Partner 0");
    await page.getByLabel("Order evaluations",{exact:true}).selectOption("oldest");
    await expect(table.locator("tbody tr").first()).toContainText("Synthetic feedback 3");
    await expect.poll(()=>state.evalQueries.at(-1)).toMatchObject({page:"1",rating:"4",search:"Synthetic Partner 0",sort:"oldest",validation:"COUNTED",pageSize:"20"});
    await page.getByLabel("Rating",{exact:true}).selectOption("");
    await page.getByLabel("Validation status",{exact:true}).selectOption("UNVALIDATED");
    await expect(table.locator("tbody tr")).toHaveCount(1);
    await expect(table).toContainText("Not validated");await expect(table).toContainText("Excluded from Overview");
    await expect(page.getByText("This view may include evaluations outside the Overview count.",{exact:false})).toBeVisible();
    await page.getByLabel("Validation status",{exact:true}).selectOption("ALL");
    await expect(page.getByRole("status")).toHaveText("Showing 20 of 26 matching evaluations.");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath(`evaluations-${theme}.png`),fullPage:true});
    expect(state.mutations).toHaveLength(0);
    await expect(page.getByRole("button",{name:/Delete evaluation|Edit evaluation/})).toHaveCount(0);
  });
}

test("peer evaluation loading, failures, retry and empty results stay distinct", async ({page})=>{
  const state=await fixture(page);let release:()=>void=()=>{};
  const pending=new Promise<void>(resolve=>{release=resolve;});
  await page.route("**/api/admin/peer-evaluations?**",async route=>{await pending;await route.fallback();});
  await page.goto("/admin-dashboard?section=evaluations");
  await expect(page.getByRole("status",{name:"Loading student evaluations...",exact:true})).toBeVisible();
  state.failure="/api/admin/peer-evaluations";release();
  await expect(page.getByRole("alert")).toContainText("Synthetic endpoint unavailable");
  await expect(page.getByText("No student evaluations match this view.",{exact:true})).toHaveCount(0);
  state.failure="";await page.getByRole("button",{name:"Retry evaluations",exact:true}).click();
  await expect(page.getByRole("table",{name:"Student evaluations",exact:true})).toBeVisible();
  await page.getByLabel("Search student names",{exact:true}).fill("Absent Student");
  await expect(page.getByText("No student evaluations match this view.",{exact:true})).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);await expect(page.getByRole("table")).toHaveCount(0);
  expect(state.mutations).toHaveLength(0);
});

test("compact academic controls retain values, evidence and validation when closed",async({page})=>{
  const state=await fixture(page);await page.goto("/admin/assessments?section=academic");
  const add=page.getByRole("button",{name:"Add Academic Option",exact:true,includeHidden:true});
  await expect(add).toHaveAttribute("aria-expanded","false");await add.focus();await page.keyboard.press("Enter");
  const option=page.getByRole("region",{name:"Academic Option",exact:true});
  await expect(page.getByRole("dialog",{name:"Academic Option",exact:true})).toBeVisible(); await expect(add).toHaveAttribute("aria-controls",await option.getAttribute("id")||"");
  await option.getByLabel("Official code",{exact:true}).fill("SYNTHETIC");
  await option.getByRole("button",{name:"Add Official Option",exact:true}).click();
  expect(state.mutations).toHaveLength(0); // Required name validation still blocks submission.
  await option.getByLabel("Official name",{exact:true}).fill("Synthetic option");
  await page.getByRole("button",{name:"Close Academic Option",exact:true}).click();await expect(add).toBeFocused();
  await expect(option).toBeHidden();await add.click();await expect(option.getByLabel("Official code",{exact:true})).toHaveValue("SYNTHETIC");
  await expect(option.getByLabel("Official name",{exact:true})).toHaveValue("Synthetic option");
  await option.getByRole("button",{name:"Add Official Option",exact:true}).click();
  await expect.poll(()=>state.mutations.length).toBe(1);expect(state.mutations[0]).toMatchObject({path:"/api/admin/academic-options",body:{code:"SYNTHETIC",name:"Synthetic option"}}); await expect(option.getByRole("status")).toContainText("Academic option added.");
  await page.getByRole("button",{name:"Close Academic Option",exact:true}).click();await expect(add).toBeFocused();
  await page.getByText("Academic maintenance",{exact:true}).click();
  const review=page.getByRole("button",{name:"Review Mappings",exact:true});await review.click();
  await expect(page.getByRole("region",{name:"Proposed Mappings",exact:true})).toContainText("College of Computer Studies");
  await page.getByRole("button",{name:"Close Proposed Mappings",exact:true}).click();await expect(review).toBeFocused();
  const change=page.getByRole("button",{name:"Change Department",exact:true});await change.click();
  const mapping=page.getByRole("region",{name:"Change Department",exact:true});
  await mapping.getByRole("combobox",{name:/^Program/}).selectOption("BSIT");
  await mapping.getByRole("combobox",{name:/^Official department/}).selectOption(state.programs.find((p:any)=>p.code==="BSIT").department.id);
  await mapping.getByRole("textbox",{name:"Source or reference",exact:true}).fill("Synthetic evidence draft");
  await mapping.getByRole("button",{name:"Save Confirmed Mapping",exact:true}).click();expect(state.mutations).toHaveLength(1);
  await page.getByRole("button",{name:"Close Change Department",exact:true}).click();await change.click();
  await expect(mapping.getByRole("textbox",{name:"Source or reference",exact:true})).toHaveValue("Synthetic evidence draft");
  await expect(mapping.getByRole("checkbox")).not.toBeChecked(); await page.keyboard.press("Escape"); await expect(change).toBeFocused();
  await page.getByRole("button",{name:"Manage Year Levels",exact:true}).click();
  const years=page.getByRole("region",{name:"Manage Year Levels",exact:true});
  await years.getByLabel("Configure year levels for a program",{exact:false}).selectOption("BSCS");
  await years.getByRole("checkbox",{name:"4th Year",exact:true}).uncheck();
  await page.getByRole("button",{name:"Close Manage Year Levels",exact:true}).click();await page.getByRole("button",{name:"Manage Year Levels",exact:true}).click();
  await expect(years.getByRole("checkbox",{name:"4th Year",exact:true})).not.toBeChecked();
  await years.getByRole("button",{name:"Save Program Year Levels",exact:true}).click();
  await expect.poll(()=>state.mutations.length).toBe(2);expect(state.mutations[1]).toMatchObject({path:"/api/admin/academic-programs/BSCS/year-levels",method:"PATCH"});
  expect(state.mutations.map((m:any)=>m.path)).not.toContain("/api/admin/academic-options/initialize"); await page.getByRole("button",{name:"Close Manage Year Levels",exact:true}).click();await expect(years).toBeHidden();
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});for(const dark of [false,true]){await page.evaluate(d=>document.documentElement.classList.toggle("dark",d),dark);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const a=await change.boundingBox(),b=await page.getByRole("button",{name:"Manage Year Levels",exact:true}).boundingBox();expect(a!.x+a!.width).toBeLessThanOrEqual(width);expect(b!.x+b!.width).toBeLessThanOrEqual(width);}}
});

test("compact import guide and advanced editor preserve malformed JSON and import feedback",async({page})=>{
  const state=await fixture(page);await page.goto("/admin/assessments?section=import");
  const guide=page.getByRole("button",{name:"View Import Guide",exact:true});await guide.click();
  await expect(page.getByRole("region",{name:"Import Guide",exact:true})).toBeVisible();await guide.click();
  await expect(page.getByRole("region",{name:"Import Guide",exact:true})).toBeHidden();
  const advanced=page.getByRole("button",{name:"Advanced Import Options",exact:true});await advanced.click();
  const json=page.getByLabel("Assessment Question Data",{exact:true});await json.fill("{unfinished");
  await advanced.click();await expect(json).toBeHidden();await expect(page.getByRole("button",{name:"Preview questions",exact:true})).toBeVisible();
  await advanced.click();await expect(json).toHaveValue("{unfinished");await page.getByRole("button",{name:"Preview questions",exact:true}).click();
  await expect(page.getByRole("alert")).toBeVisible();await expect(json).toHaveValue("{unfinished");expect(state.mutations).toHaveLength(0);
});

test("compact data-table toggle keeps the filtered accessible data and keyboard semantics",async({page})=>{
  const state=await fixture(page);await page.goto("/admin-dashboard?section=analytics");
  const toggle=page.getByRole("region",{name:"Skill Supply and Demand"}).getByRole("button",{name:"Table",exact:true});await expect(toggle).toHaveAttribute("aria-pressed","false");
  await page.getByLabel("Search skills",{exact:true}).fill("Python");await toggle.focus();await page.keyboard.press("Enter");
  const table=page.getByRole("table",{name:"Current filtered preset skill supply and demand",exact:true});await expect(table.locator("tbody tr")).toHaveCount(1);
  const hide=page.getByRole("region",{name:"Skill Supply and Demand"}).getByRole("button",{name:"Chart",exact:true});await expect(hide).toHaveAttribute("aria-pressed","false");
  const id=await hide.getAttribute("aria-controls");expect(id).toBeTruthy();await expect(page.locator(`[id="${id}"]`)).toContainText("Python Programming Fundamentals");
  await hide.click();await expect(table).toBeHidden();await page.getByRole("region",{name:"Skill Supply and Demand"}).getByRole("button",{name:"Table",exact:true}).click();await expect(table.locator("tbody tr")).toHaveCount(1);expect(state.mutations).toHaveLength(0);
});

test("student server role cannot mount administrative workspaces or fetch private keys",async({page})=>{
  const state=await fixture(page,{role:"USER"});for(const url of ["/admin-dashboard","/admin-dashboard?section=evaluations","/admin/assessments","/admin/integrity"]){await page.goto(url);await expect(page).toHaveURL(/\/dashboard$/);await expect(page.getByRole("navigation",{name:"Admin navigation",exact:true})).toHaveCount(0);}expect(state.requests.filter((p:string)=>p.includes("/admin/")||p.endsWith("/analytics"))).toEqual([]);
});
test("shared admin navigation supports all workspaces, direct links, Back and truthful overview metrics",async({page},info)=>{
  const state=await fixture(page);await page.goto("/admin-dashboard");await expect(page.getByRole("heading",{name:"Registered Students",exact:true}).locator("..")).toContainText("2");await expect(page.getByRole("heading",{name:"Completed Swaps",exact:true}).locator("..")).toContainText("4");await expect(page.getByText("All registered accounts (including administrators)",{exact:true}).locator("..")).toContainText("3");
  for(const title of ["Analytics & Trends","Student Evaluations","Student Management","Assessment Management","Forum Moderation","Reports","Leaderboard Audit","Integrity Review","Academic Configuration","Overview"]){await nav(page,title);await expect(page.getByRole("heading",{level:1,name:title,exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await page.reload();await page.getByRole("button",{name:"Refresh",exact:true}).click();expect(state.mutations).toHaveLength(0);await page.screenshot({path:info.outputPath("overview.png"),fullPage:true});await page.goto("/analytics");await expect(page).toHaveURL(/section=analytics/);await expect(page.getByRole("heading",{name:"Skill Supply vs. Demand",exact:true})).toBeVisible();
});
test("supply/demand filters, sorting, zero and missing values keep full skill names and readable chart data",async({page},info)=>{
  await fixture(page);await page.goto("/admin-dashboard?section=analytics");await page.getByRole("combobox",{name:"Skill category",exact:true}).selectOption("technology");await page.getByRole("combobox",{name:"Entries shown",exact:true}).selectOption("all");await page.getByRole("region",{name:"Skill Supply and Demand"}).getByRole("button",{name:"Table",exact:true}).click();const table=page.getByRole("table",{name:"Current filtered preset skill supply and demand",exact:true});await expect(table.locator("tbody tr")).toHaveCount(10);const python=table.getByRole("row").filter({hasText:"Python Programming Fundamentals"});await expect(python.locator("td")).toHaveText(["Python Programming Fundamentals","technology","0","8","+8"]);await page.getByLabel("Search skills",{exact:true}).fill("PYTHON");await expect(table.locator("tbody tr")).toHaveCount(1);await page.getByLabel("Search skills",{exact:true}).fill("");await page.getByRole("combobox",{name:"Sort skills",exact:true}).selectOption("supply");await expect(table.locator("tbody tr").first()).toContainText("Java Programming Fundamentals");await page.getByRole("combobox",{name:"Sort skills",exact:true}).selectOption("shortage");await expect(table.locator("tbody tr").first()).toContainText("Python Programming Fundamentals");
  const moduleResult=await page.evaluate(async()=>{const {skillRows}=await import(String("/src/app/components/admin/AdminAnalytics.tsx"));const rows=[{key:"zero",name:"Z",category:"technology",supply:0,demand:0},{key:"b",name:"B",category:"technology",supply:3,demand:5},{key:"a",name:"A",category:"technology",supply:1,demand:4},{key:"missing",name:"Unknown",category:"technology",supply:null,demand:null}];return["demand","supply","shortage","alphabetical"].map(sort=>skillRows(rows,"","",sort).map((r:any)=>r.key));});expect(moduleResult).toEqual([["b","a","zero","missing"],["b","a","zero","missing"],["a","b","zero","missing"],["a","b","missing","zero"]]);
  await page.getByRole("combobox",{name:"Skill category",exact:true}).selectOption("business");await expect(table.locator("tbody tr")).toHaveCount(10);await expect(table).toContainText("Accounting Information Systems Basics");await page.screenshot({path:info.outputPath("analytics.png"),fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test("chart skill labels expose counts on keyboard focus and hover without squeezing mobile tables",async({page})=>{
  await fixture(page);await page.goto("/admin-dashboard?section=analytics");
  await page.getByRole("combobox",{name:"Skill category",exact:true}).selectOption("technology");
  const label=page.getByRole("img",{name:"Python Programming Fundamentals",exact:true});
  await label.focus();await expect(label.getByRole("tooltip")).toContainText("Supply: 0; Demand: 8");
  await page.keyboard.press("Escape");await expect(label.getByRole("tooltip")).toHaveCount(0);
  await page.getByLabel("Search skills",{exact:true}).focus();await label.hover();
  await expect(label.getByRole("tooltip")).toContainText("Supply: 0; Demand: 8");
  await page.getByRole("region",{name:"Skill Supply and Demand"}).getByRole("button",{name:"Table",exact:true}).click();
  expect(await page.getByRole("table",{name:"Current filtered preset skill supply and demand",exact:true}).evaluate(el=>el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(640);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("monthly evidence distinguishes real zero from no outcomes and excluded evidence",async({page})=>{
  await fixture(page);await page.goto("/admin-dashboard?section=analytics");await page.getByRole("group",{name:"Monthly completion view"}).getByRole("button",{name:"Table",exact:true}).click();const table=page.getByRole("table",{name:"Monthly completion evidence in UTC",exact:true});await expect(table.getByRole("row").filter({hasText:"Aug 2026"})).toContainText("0.0%");await expect(table.getByRole("row").filter({hasText:"Jun 2026"})).toContainText("No concluded exchanges");await expect(table.getByRole("row").filter({hasText:"Jul 2026"})).toContainText("No eligible outcomes");await expect(table.getByRole("row").filter({hasText:"Nov 2026"})).toContainText("80.0%");await page.getByRole("combobox",{name:"Reporting period",exact:true}).selectOption("3");await expect(table.locator("tbody tr")).toHaveCount(3);
  const recorded = page.getByRole("table", { name: "Monthly counts", exact: true });
  await expect(recorded.locator("tbody tr")).toHaveCount(3);
  await expect(recorded.getByRole("row", { name: /Nov 2026/ }).locator("td")).toHaveText(["4","0","5"]);
  await expect(page.getByRole("region", { name: "Monthly completion rates" })).toContainText("80.0% Nov 2026");
});
test("assessment directory filters and pagination keep private details collapsed and versions deep-linkable",async({page},info)=>{
  await fixture(page);await page.goto("/admin/assessments");const table=page.getByRole("table");await expect(table.locator("tbody tr")).toHaveCount(10);await expect(page.getByText("PRIVATE KEY FIXTURE",{exact:false})).toHaveCount(0);await page.getByRole("button",{name:"Next",exact:true}).click();await expect(page.getByText("Page 2 of 4",{exact:false})).toBeVisible();await page.getByLabel("Search assessment banks",{exact:true}).fill("Python");await expect(table.locator("tbody tr")).toHaveCount(3);await page.getByRole("combobox",{name:"Publication status",exact:true}).selectOption("PUBLISHED");await expect(table.locator("tbody tr")).toHaveCount(1);await page.getByRole("button",{name:"Details for Python Programming Fundamentals BASIC version 2",exact:true}).click();await expect(page).toHaveURL(/version=v-0-2/);const details=page.getByRole("region",{name:"Assessment version details",exact:true});await expect(details).toBeFocused();await expect(details).toBeInViewport();await expect(details.getByText("Passing score",{exact:true})).toBeVisible();await expect(details.getByText("80%",{exact:true})).toBeVisible();await details.getByRole("tab",{name:"Review & publication",exact:true}).click();await expect(details.getByText("b".repeat(64),{exact:false})).toBeHidden();const technicalTrigger=details.getByRole("button",{name:"Technical record",exact:true});
  await technicalTrigger.press("Enter");
  const technicalDialog=page.getByRole("dialog",{name:"Technical record",exact:true});
  await expect(technicalDialog.getByText("b".repeat(64),{exact:false})).toBeVisible();
  await expect.poll(()=>technicalDialog.evaluate(dialog=>dialog.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(technicalDialog).toBeHidden();
  await expect(technicalTrigger).toBeFocused();
  await expect(details).toContainText("does not establish faculty or university approval");await details.getByRole("tab",{name:"Questions",exact:true}).click();await expect(details.getByText("PRIVATE KEY FIXTURE",{exact:true})).toBeVisible();await expect(details.getByText("Correct answer",{exact:true})).toBeVisible();await expect(details.getByRole("radio")).toHaveCount(0);await expect(details.getByText("Multiple choice",{exact:true})).toBeVisible();await expect(details.getByRole("button",{name:"Previous question"})).toBeDisabled();await details.getByRole("button",{name:"Next question"}).press("Enter");await expect(details.getByRole("heading",{name:"Question 2 of 2"})).toBeVisible();await expect(details.getByRole("button",{name:"Next question"})).toBeDisabled();await details.getByRole("button",{name:"Previous question"}).click();await expect(details.getByRole("heading",{name:"Question 1 of 2"})).toBeVisible();await page.screenshot({path:info.outputPath("assessment-questions.png"),fullPage:true});await page.reload();await expect(page.getByRole("region",{name:"Assessment version details",exact:true})).toBeVisible();await page.getByRole("button",{name:"Close details",exact:true}).click();await page.goBack();await expect(page.getByRole("region",{name:"Assessment version details",exact:true})).toBeVisible();await page.screenshot({path:info.outputPath("assessments.png"),fullPage:true});
});
test("assessment retirement identifies the exact version, requires confirmation and reports failures",async({page})=>{
  const state=await fixture(page);state.failRetire=true;await page.goto("/admin/assessments?version=v-0-2");await page.getByRole("tab",{name:"Review & publication",exact:true}).click();await page.getByRole("button",{name:"Retire Version",exact:true}).click();await expect(page.getByRole("alertdialog")).toContainText("Python Programming Fundamentals · Basic · Version 2");await page.getByRole("button",{name:"Cancel",exact:true}).click();expect(state.mutations).toHaveLength(0);await page.getByRole("button",{name:"Retire Version",exact:true}).click();await page.getByRole("button",{name:"Confirm",exact:true}).click();await expect(page.getByRole("alert")).toContainText("Retirement unavailable");expect(state.mutations).toHaveLength(1);expect(state.banks[0].versions.find((v:any)=>v.id==="v-0-2").status).toBe("PUBLISHED");
});
test("import validates JSON and confirms DRAFT-only behavior without automatic setup",async({page})=>{
  const state=await fixture(page);await page.goto("/admin/assessments?section=import");await page.getByText("Advanced Import Options",{exact:true}).click();await page.getByLabel("Assessment Question Data",{exact:true}).fill("{broken");await page.getByRole("button",{name:"Preview questions",exact:true}).click();await expect(page.getByRole("alert")).toContainText("Invalid question-bank JSON");expect(state.mutations).toHaveLength(0);await page.getByLabel("Assessment Question Data",{exact:true}).fill(JSON.stringify({skillId:"s-0",level:"BASIC",title:"SYNTHETIC FIXTURE ONLY",learningOutcomes:"Unreviewed synthetic test fixture",questionCount:10,passingPercent:80,durationMinutes:20,items:Array.from({length:10},(_,i)=>({kind:"MULTIPLE_CHOICE",prompt:`Synthetic test-only item ${i}`,competency:"Synthetic test fixture",rubric:"Fixture only",points:1,options:[0,1,2,3].map(n=>({text:`Fixture option ${n}`,isCorrect:n===0}))}))}));await page.getByRole("button",{name:"Preview questions",exact:true}).click();const preview=page.getByRole("alertdialog");await expect(preview).toContainText("before saving");await expect(preview.getByRole("region",{name:"Question preview"}).locator("ol > li")).toHaveCount(10);await expect(preview.getByText("Synthetic test-only item 9",{exact:true})).toBeVisible();expect(state.mutations).toHaveLength(0);await preview.getByRole("button",{name:"Import draft",exact:true}).click();await expect(
  page.getByRole("status").filter({ hasText: "Draft imported." })
).toContainText("unavailable to students");expect(state.mutations.map((m:any)=>m.path)).toEqual(["/api/admin/assessments/versions"]);
});
test("academic workspace preserves thirteen mappings and first-year-only program options without writes",async({page})=>{
  const state=await fixture(page);await page.goto("/admin/assessments?section=academic");await page.getByLabel("Search academic programs",{exact:true}).fill("BSIT");const program=page.getByRole("table",{name:"Academic program directory",exact:true}).locator("tbody tr");await expect(program).toHaveCount(1);await expect(program).toContainText("1st Year");await expect(program).toContainText("Validation recorded");await page.getByLabel("Stored mapping evidence for BSIT",{exact:true}).click();await expect(page.getByText("Synthetic mapping evidence; not an institutional approval.",{exact:true})).toBeVisible();await page.keyboard.press("Escape");await page.getByRole("button",{name:"Manage Year Levels",exact:true}).click();await page.getByLabel("Configure year levels for a program",{exact:false}).selectOption("BSIT");await expect(page.getByRole("checkbox",{name:"1st Year",exact:true})).toBeChecked();for(const name of ["2nd Year","3rd Year","4th Year"])await expect(page.getByRole("checkbox",{name,exact:true})).not.toBeChecked();expect(state.programs).toHaveLength(13);expect(state.mutations).toHaveLength(0);
});
test("academic directory shows canonical program labels without redundant internal codes",async({page})=>{
  const state=await fixture(page);
  const original=JSON.stringify(state.programs);
  await page.goto("/admin/assessments?section=academic");
  const rows=page.getByRole("table",{name:"Academic program directory",exact:true}).locator("tbody tr");
  await expect(rows).toHaveCount(13);
  await expect(rows.locator("td:first-child")).toHaveText(state.programs.map((p:any)=>p.label));
  await expect(rows.locator("td:first-child .admin-record-caption")).toHaveCount(0);
  for(const [code,label] of [["BS_PHARM","BS PHARM"],["BS_PSYCH","BS PSYCH"],["BSTOM","BSTom"]]){
    await page.getByLabel("Search academic programs",{exact:true}).fill(code);
    await expect(rows).toHaveCount(1);
    await expect(rows.locator("td:first-child")).toHaveText(label);
  }
  expect(JSON.stringify(state.programs)).toBe(original);
  expect(state.mutations).toHaveLength(0);
});

test("account management distinguishes admins, limits result pages and confirms consequential actions",async({page})=>{
  const state=await fixture(page);
  await page.goto("/admin-dashboard?section=students");
  const table=page.getByRole("table",{name:"Registered account directory"});
  await expect(table.locator("tbody tr")).toHaveCount(20);
  await expect(table).not.toContainText("Synthetic Account 0");
  await expectUnavailableActivity(table.locator('td[data-label="Activity"]').first());
  await expect(page.getByText("Live activity data is unavailable. Account status describes access.")).toBeVisible();
  await page.getByRole("combobox",{name:"Program",exact:true}).selectOption(state.programs[0].id);
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await expect(table).toContainText(state.programs[0].code);
  await page.getByRole("button",{name:"Clear filters",exact:true}).click();
  await page.getByRole("button",{name:"Next",exact:true}).click();
  await expect(table.locator("tbody tr")).toHaveCount(4);
  await expect(page.getByRole("navigation",{name:"Result pages"})).toContainText("Showing 21–24");
  await page.getByLabel("Search accounts",{exact:true}).fill("Synthetic Account 1");
  await expect(page.getByText("Page 1 of 1",{exact:false})).toBeVisible();
  const trigger=table.getByRole("button",{name:"View details for Synthetic Account 1",exact:true});
  await trigger.click();
  const details=page.getByRole("dialog",{name:"Synthetic Account 1",exact:true});
  await expect(details).toContainText(state.programs[0].label);
  await expect(details).toContainText("Stored academic profile");
  const suspension = details.getByRole("button",{name:"Suspend account",exact:true});
  await suspension.click();
  await expect(page.getByRole("alertdialog")).toContainText("revoke existing sessions");
  await page.getByRole("button",{name:"Cancel",exact:true}).click();
  await expect(suspension).toBeFocused();
  await suspension.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(page.getByLabel("Search accounts",{exact:true})).toHaveValue("Synthetic Account 1");
  await page.getByText("More filters",{exact:true}).click();
  await page.getByRole("combobox",{name:"Account role",exact:true}).selectOption("ADMIN");
  await page.getByLabel("Search accounts",{exact:true}).clear();
  await page.getByRole("button",{name:"View details for Synthetic Account 0",exact:true}).click();
  await expect(page.getByRole("dialog",{name:"Synthetic Account 0"})).toContainText("Not applicable");
  await expect(page.getByRole("button",{name:"Suspend account",exact:true})).toHaveCount(0);
  expect(state.mutations).toHaveLength(0);
});
test("forum inspection and reports preserve explicit moderation actions and case notes",async({page})=>{
  const state=await fixture(page);await page.goto("/admin-dashboard?section=forum");await page.getByRole("button",{name:"Inspect",exact:true}).click();await expect(page.getByRole("dialog",{name:"Thread details",exact:true})).toContainText("Synthetic reply");await page.getByRole("button",{name:"Delete thread",exact:true}).click();await page.getByRole("button",{name:"Cancel",exact:true}).click();expect(state.mutations).toHaveLength(0);await page.goto("/admin/assessments?section=reports");await page.getByRole("button",{name:/View report about/}).click();await page.getByLabel("Resolution notes for Synthetic Reported Student",{exact:true}).fill("Synthetic reviewed disposition");await page.getByRole("button",{name:"Dismiss",exact:true}).click();await page.getByRole("button",{name:"Confirm",exact:true}).click();const report=page.getByRole("dialog",{name:"Report details"});await expect(report.getByRole("heading",{name:"Resolution",exact:true})).toBeVisible();await expect(report.getByText("Synthetic reviewed disposition",{exact:true})).toBeVisible();expect(state.mutations.map((m:any)=>m.path)).toEqual(["/api/admin/reports/report"]);
});
test("leaderboard audit shows approved metrics and honest empty states without invented points",async({page})=>{
  const state=await fixture(page);await page.goto("/admin-dashboard?section=leaderboard");await expect(page.getByRole("table")).toContainText("4.5/5");await page.getByRole("tab",{name:"Most Active",exact:true}).click();await expect(page.getByRole("table")).toContainText("80.0%");await expect(page.getByRole("columnheader",{name:"Raw completed exchanges",exact:true})).toBeVisible();state.mentors=[];state.activity=[];await page.getByRole("button",{name:"Refresh",exact:true}).click();await expect(page.getByRole("status")).toContainText("two different students");expect(state.mutations).toHaveLength(0);
});
test("dark mode persists across admin routes, and read failures do not fabricate empty records",async({page},info)=>{
  const state=await fixture(page,{theme:"dark",empty:true});await page.goto("/admin-dashboard");await expect(page.locator("html")).toHaveClass(/dark/);await page.goto("/admin/assessments");await expect(page.getByRole("status")).toContainText("No question banks");await page.goto("/admin/integrity");await expect(page.getByText("No repeated-partner signals are available.",{exact:true})).toBeVisible();await page.reload();await expect(page.locator("html")).toHaveClass(/dark/);await page.screenshot({path:info.outputPath("integrity-dark.png"),fullPage:true});state.failure="/api/admin/assessments";await page.goto("/admin/assessments");await expect(page.getByRole("alert")).toContainText("unavailable");await expect(page.getByText("No question banks.",{exact:false})).toHaveCount(0);await expect(page.getByRole("button",{name:"Retry loading records",exact:true})).toBeVisible();state.failure="";await page.getByRole("button",{name:"Retry loading records",exact:true}).click();await expect(page.getByRole("alert")).toHaveCount(0);await expect(page.getByRole("status")).toContainText("No question banks");expect(state.mutations).toHaveLength(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

async function readableContrast(page:Page, foreground:string, background:string) {
  const ratio=await page.evaluate(({foreground,background})=>{
    const context=document.createElement("canvas").getContext("2d")!;
    function luminance(color:string){
      context.clearRect(0,0,1,1);context.fillStyle=color;context.fillRect(0,0,1,1);
      const [r,g,b]=Array.from(context.getImageData(0,0,1,1).data).slice(0,3).map(v=>{const c=v/255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);});
      return .2126*r+.7152*g+.0722*b;
    }
    const text=luminance(getComputedStyle(document.querySelector(foreground)!).color);
    const surface=luminance(getComputedStyle(document.querySelector(background)!).backgroundColor);
    return (Math.max(text,surface)+.05)/(Math.min(text,surface)+.05);
  },{foreground,background});
  expect(ratio).toBeGreaterThanOrEqual(4.5);
}

for (const theme of ["light", "dark"]) {
  test(`${theme} visual polish keeps admin metrics, workspaces and evidence readable without mutations`, async ({ page }, info) => {
    test.setTimeout(45000);
    const state = await fixture(page, { theme });
    await page.goto("/admin-dashboard");
    const root = page.locator(".admin-console");
    const metrics = page.locator(".admin-metric");
    await expect(metrics).toHaveCount(4);
    await expect(page.locator(".admin-metric-icon svg")).toHaveCount(4);
    await expect(page.locator(".admin-metric-value")).toHaveText(["2", "0", "4", "8"]);
    const heights = await metrics.evaluateAll(nodes => nodes.map(n => Math.round(n.getBoundingClientRect().height)));
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2);
    const typography = await root.evaluate(el => ({
      font: getComputedStyle(el).fontFamily,
      pattern: getComputedStyle(el, "::before").maskImage,
      animation: getComputedStyle(el, "::before").animationName,
      metricSize: parseFloat(getComputedStyle(el.querySelector(".admin-metric-value")!).fontSize),
    }));
    expect(typography.font).toContain("system-ui");expect(typography.pattern).toBe("none");
    expect(typography.animation).toBe("none");expect(typography.metricSize).toBeGreaterThanOrEqual(40);
    await readableContrast(page,".admin-metric-description",".admin-metric");
    await readableContrast(page,".admin-metric h2",".admin-metric");
    await page.screenshot({ path: info.outputPath(`overview-${theme}.png`), fullPage: true });
    const destinations = ["/admin-dashboard?section=analytics", "/admin-dashboard?section=evaluations", "/admin/assessments", "/admin/assessments?section=academic", "/admin-dashboard?section=students", "/admin-dashboard?section=forum", "/admin/assessments?section=reports", "/admin-dashboard?section=leaderboard", "/admin/integrity"];
    for (const url of destinations) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.goto("/admin/assessments?section=academic");
    const table = page.getByRole("table", { name: "Academic program directory", exact: true });
    await expect(table.locator("tbody tr")).toHaveCount(13);
    await readableContrast(page,".admin-table th",".admin-table th");
    for (const code of ["BSIT", "BSIHM-CA", "BSIHM-HACLO"]) {
      // Read by the stored fixture ID, rather than deriving academic configuration.
      const actual = state.programs.find((p: any) => p.code === code);
      expect(actual.yearLevels).toHaveLength(1);
    }
    state.programs[0].mappingValidatedAt = null;
    await page.reload();
    await expect(table).toContainText("Provisional");
    await page.screenshot({ path: info.outputPath(`academic-${theme}.png`), fullPage: true });
    await page.goto("/admin/assessments?version=v-0-2");
    await expect(page.getByRole("region", { name: "Assessment version details", exact: true })).toBeFocused();
    await page.getByRole("tab", { name: "Review & publication", exact: true }).click();
    await expect(page.getByText("b".repeat(64), { exact: false })).toBeHidden();
    const technicalTrigger = page.getByRole("button", { name: "Technical record", exact: true });
    await technicalTrigger.press("Enter");
    const technical = page.getByRole("dialog", { name: "Technical record", exact: true });
    await expect(technical.getByText("b".repeat(64), { exact: false })).toBeVisible();
    // Wait for modal autofocus so Escape reaches the active dialog.
    const copyVersionId = technical.getByRole("button", { name: "Copy Version ID", exact: true });
    await expect(copyVersionId).toBeFocused();
    await copyVersionId.press("Escape");
    await expect(technical).toHaveCount(0);
    await expect(technicalTrigger).toBeFocused();
    await page.screenshot({ path: info.outputPath(`assessment-${theme}.png`), fullPage: true });
    await page.getByRole("button", { name: "Retire Version", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toHaveClass(/admin-dialog/);
    await readableContrast(page,".admin-dialog [data-slot=alert-dialog-description]",".admin-dialog");
    await page.screenshot({ path: info.outputPath(`confirmation-${theme}.png`) });
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.reload();
    if (theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
    else await expect(page.locator("html")).not.toHaveClass(/dark/);
    const account = await openAdministratorAccount(page);
    await account.getByRole("button", {name:"Dark Mode",exact:true}).click();
    if(theme === "dark")await expect(page.locator("html")).not.toHaveClass(/dark/);
    else await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    if(theme === "dark")await expect(page.locator("html")).not.toHaveClass(/dark/);
    else await expect(page.locator("html")).toHaveClass(/dark/);
    expect(state.mutations).toHaveLength(0);
  });
}


test("narrow-screen admin UI review",async({page},info)=>{
  const state=await fixture(page,{theme:"dark"});await page.setViewportSize({width:320,height:740});
  const issues:any[]=[];
  for(const path of ["/admin-dashboard","/admin-dashboard?section=analytics","/admin-dashboard?section=evaluations","/admin-dashboard?section=students","/admin-dashboard?section=forum","/admin-dashboard?section=leaderboard","/admin/assessments","/admin/assessments?section=academic","/admin/assessments?section=reports","/admin/integrity"]){
    await page.goto(path);await page.getByRole("heading",{level:1}).waitFor();await page.waitForTimeout(100);
    if(path==="/admin/assessments?section=academic") {
      const addOption = page.getByRole("button", { name: "Add Academic Option", exact: true });
      const optionDialog = page.getByRole("dialog", { name: "Academic Option", exact: true });
      await expect(addOption).toHaveAttribute("aria-expanded", "false");
      await addOption.press("Enter");
      await expect(optionDialog).toBeInViewport({ ratio: 1 });
      expect(await optionDialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      await optionDialog.getByRole("button", { name: "Close Academic Option", exact: true }).press("Enter");
      await expect(optionDialog).toHaveCount(0);
      await expect(addOption).toBeFocused();
      await expect(addOption).toHaveAttribute("aria-expanded", "false");

      await page.getByText("Academic maintenance",{exact:true}).click();
      const initialize=page.getByRole("button",{name:"Initialize Team-Approved Programs",exact:true});
      // Exercise wider platform/font metrics without shrinking or hiding text.
      await initialize.evaluate(el=>{el.style.transition="none";el.style.fontSize="16px";});
      await initialize.scrollIntoViewIfNeeded();await expect(initialize).toBeInViewport();
    }
    await page.screenshot({path:info.outputPath(path.replace(/[^a-z0-9]/gi,"_")+".png")});
    const result=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,controls:[...document.querySelectorAll<HTMLElement>("button,a,input,select")].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&(r.left<0||r.right>innerWidth+1)&&!el.closest(".admin-scroll")}).map(el=>({text:el.textContent?.trim().slice(0,70),tag:el.tagName,x:el.getBoundingClientRect().x,width:el.getBoundingClientRect().width}))}));
    if(result.width>result.viewport||result.controls.length)issues.push({path,...result});
  }
  expect(issues).toEqual([]);expect(state.mutations).toHaveLength(0);
});


for (const widths of [[320, 360, 390, 430], [768, 820, 1024, 1440]]) test(`admin navigation contains theme and sign-out controls at ${widths.join(", ")}px`, async ({ page }, info) => {
  const state = await fixture(page);
  await page.goto("/admin-dashboard");
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 820 ? 430 : 840 });
    const toggle = page.getByRole("button", { name: "Administrator navigation", exact: true });
    const mobile = width < 1024;
    if (mobile) {
      expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await toggle.press("Enter");
      const drawer = page.getByRole("dialog", { name: "Knoxite administration" });
      await expect(drawer.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
      await expect.poll(() => drawer.evaluate(element => element.contains(document.activeElement))).toBe(true);
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(toggle).toBeFocused();
    } else await expect(toggle).toBeHidden();
    const account = await openAdministratorAccount(page);
    const navigationArea = mobile ? page.getByRole("dialog", { name: "Knoxite administration" }) : page.locator("aside.admin-sidebar");
    await expect(navigationArea.getByRole("region", { name: "Administrator account" })).toBeVisible();
    const theme = account.getByRole("button", { name: "Dark Mode", exact: true });
    const signout = account.getByRole("button", { name: "Sign Out", exact: true });
    for (const mode of ["light", "dark"]) {
      if ((await theme.getAttribute("aria-pressed")) !== (mode === "dark" ? "true" : "false")) await theme.click();
      await expect(page.locator("html")).toHaveCSS("color-scheme", mode);
      await expect(navigationArea).toHaveCSS("background-color", mode === "dark" ? "rgb(17, 30, 50)" : "rgb(255, 255, 255)");
      await expect(theme).toHaveCSS("min-height", "44px");
      await expect(signout).toHaveCSS("min-height", "44px");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (width === 320 || width === 1440) await page.screenshot({ path: info.outputPath(`navigation-${width}-${mode}.png`), animations: "disabled" });
    }
    if (mobile) {
      await signout.scrollIntoViewIfNeeded();
      await expect(navigationArea.getByRole("button", { name: "Close", exact: true })).toBeInViewport();
    }
    await signout.click();
    const confirm = page.getByRole("alertdialog", { name: "Sign out of Knoxite?" });
    await expect(confirm).toContainText("Your current session will be revoked by the server.");
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(mobile ? toggle : signout).toBeFocused();
  }
  expect(state.mutations).toHaveLength(0);
});


test("larger text and a short tablet viewport keep admin navigation and form actions reachable", async ({ page, context, browserName }, info) => {
  await fixture(page, { theme: "dark" });
  await page.setViewportSize({ width: 820, height: 430 });
  await page.goto("/admin/assessments?section=academic");
  await page.evaluate(() => { document.documentElement.style.fontSize = "20px"; });
  const menu = page.getByRole("button", { name: "Administrator navigation" });
  await menu.click();
  const navigation = page.getByRole("dialog", { name: "Knoxite administration" });
  const current = navigation.getByRole("link", { name: "Academic Configuration" });
  await expect(current).toHaveAttribute("aria-current", "page");
  await current.scrollIntoViewIfNeeded();
  await expect(current).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  const trigger = page.getByRole("button", { name: "Add Academic Option", exact: true });
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Academic Option" });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  const close = dialog.getByRole("button", { name: "Close Academic Option" });
  await close.scrollIntoViewIfNeeded();
  await expect(close).toBeInViewport();
  await page.screenshot({ path: info.outputPath("short-tablet-large-text.png") });
  await close.press("Enter");
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (browserName === "chromium") {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1.25 });
    await expect.poll(() => page.evaluate(() => window.visualViewport?.scale)).toBe(1.25);
    await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--visible-height"))).toBe("");
    await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
    await expect(trigger).toBeFocused();
    await cdp.detach();
  }
});


test("academic years display ascending without mutating full, partial or first-year-only sets",async({page})=>{
  const state=await fixture(page);const before=JSON.stringify(state.programs);
  state.programs[0].yearLevels=[state.programs[0].yearLevels[3],state.programs[0].yearLevels[2],state.programs[0].yearLevels[0],state.programs[0].yearLevels[1]];
  state.programs[1].yearLevels=state.programs[1].yearLevels.filter((y:any)=>["1st Year","3rd Year"].includes(y.name));
  const reviewed=JSON.stringify(state.programs);
  await page.goto("/admin/assessments?section=academic");const table=page.getByRole("table",{name:"Academic program directory",exact:true});
  const full=table.locator("tbody tr").filter({hasText:state.programs[0].label});await expect(full.locator('[data-label="Allowed years"]').getByText("1st–4th Year",{exact:true})).toBeVisible();
  const partial=table.locator("tbody tr").filter({hasText:state.programs[1].label});await expect(partial).toContainText("1st Year, 3rd Year");
  await full.getByRole("button",{name:`Stored mapping evidence for ${state.programs[0].label}`,exact:true}).click();
  const detail=page.getByRole("region",{name:"Program mapping details",exact:true});await expect(detail).toContainText("1st Year, 2nd Year, 3rd Year, 4th Year");
  await expect(detail).toContainText("Synthetic mapping evidence; not an institutional approval.");await detail.getByRole("button",{name:"Technical record",exact:true}).click();const technical=page.getByRole("dialog",{name:"Technical record"});await expect(technical).toContainText("synthetic-admin");await expect.poll(()=>technical.evaluate(element=>element.contains(document.activeElement))).toBe(true);await page.keyboard.press("Escape");
  await page.getByRole("dialog",{name:"Program mapping details",exact:true}).getByRole("button",{name:"Close",exact:true}).click();await expect(detail).toHaveCount(0);
  const actionMenu = full.getByRole("button", { name: `Program actions for ${state.programs[0].label}` });
  await actionMenu.press("Enter");
  const editMapping = page.getByRole("menuitem", { name: "Edit mapping" });
  await expect(editMapping).toBeFocused();
  await editMapping.press("Enter");
  const mapping = page.getByRole("dialog", { name: "Change Department", exact: true });
  await expect(mapping.getByRole("combobox", { name: /^Program/ })).toHaveValue(state.programs[0].id);
  await expect.poll(() => mapping.evaluate(element => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(actionMenu).toBeFocused();
  await actionMenu.click();
  await page.getByRole("menuitem", { name: "Manage year levels" }).click();
  const years = page.getByRole("dialog", { name: "Manage Year Levels", exact: true });
  await expect(years.getByRole("checkbox", { name: "4th Year", exact: true })).toBeChecked();
  await years.getByRole("button", { name: "Close Manage Year Levels" }).click();
  await expect(actionMenu).toBeFocused();
  for(const code of ["BSIT","BSIHM-CA","BSIHM-HACLO"])await expect(table.locator("tbody tr").filter({has:page.getByText(code,{exact:true})})).toContainText("1st Year");
  expect(JSON.stringify(state.programs)).toBe(reviewed);expect(state.mutations).toHaveLength(0);expect(before).not.toBe(reviewed);
});

for (const theme of ["light", "dark"]) {
  test(`${theme} academic program rows stay readable across screen sizes`, async ({ page }, info) => {
    await fixture(page, { theme });
    await page.goto("/admin/assessments?section=academic");
    const table = page.getByRole("table", { name: "Academic program directory" });
    await expect(table.getByRole("button", { name: /Stored mapping evidence/ }).first()).toBeVisible();
    for (const width of (info.project.name === "mobile" ? [320, 390] : [820, 1440])) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const container = page.getByLabel("Scrollable academic program directory");
      expect(await container.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await expect(table.locator('[data-label="Allowed years"]').getByText("1st–4th Year", { exact: true }).first()).toBeVisible();
      await page.screenshot({ path: info.outputPath(`academic-${theme}-${width}.png`), animations: "disabled" });
    }
  });
}

test("assessment skill selector preserves JSON content and keeps raw IDs and advanced editor secondary",async({page})=>{
  const state=await fixture(page);await page.goto("/admin/assessments?section=import");
  await expect(page.getByLabel("Assessment Question Data",{exact:true})).toBeHidden();await page.getByLabel("Search skills",{exact:true}).fill("Python");
  const select=page.getByRole("combobox",{name:"Assessment skill",exact:true});await expect(select.locator("option")).toHaveCount(2);await select.selectOption("s-0");
  await page.getByText("Advanced Import Options",{exact:true}).click();const data=page.getByLabel("Assessment Question Data",{exact:true});
  const original=JSON.parse(await data.inputValue());expect(original.skillId).toBe("s-0");original.title="Synthetic preserved draft";original.items=[{fixture:"unchanged"}];await data.fill(JSON.stringify(original));
  await page.getByLabel("Search skills",{exact:true}).fill("SQL Fundamentals");await select.selectOption("s-4");const changed=JSON.parse(await data.inputValue());expect(changed).toEqual({...original,skillId:"s-4"});
  await data.fill("{unfinished");await select.selectOption("");await expect(page.getByRole("alert")).toContainText("entered text has been retained");await expect(data).toHaveValue("{unfinished");expect(state.mutations).toHaveLength(0);
});

test("admin can inspect and remove one reply with confirmation and recoverable errors",async({page})=>{
  const state=await fixture(page);state.replies.push({id:"keep",content:"Keep this unrelated reply",author:{id:"other",name:"Another Student"},createdAt:"2026-11-01T00:00Z"});state.posts[0]._count.comments=2;
  await page.goto("/admin-dashboard?section=forum");await page.getByRole("button",{name:"Inspect",exact:true}).click();const inspector=page.getByRole("dialog",{name:"Thread details",exact:true});
  await expect(inspector.getByRole("region",{name:"Original thread",exact:true})).toContainText("Synthetic Author");
  const remove=page.getByRole("button",{name:"Delete reply by Synthetic Replier",exact:true});await remove.click();await page.getByRole("button",{name:"Keep Reply",exact:true}).click();expect(state.mutations).toHaveLength(0);
  state.failure="/api/forum/posts/post/comments/reply";await remove.click();await page.getByLabel("Moderation reason",{exact:true}).selectOption("SPAM");await page.getByRole("alertdialog").getByRole("button",{name:"Delete Reply",exact:true}).click();await expect(page.getByRole("alertdialog").getByRole("alert")).toContainText("Synthetic endpoint unavailable");
  state.failure="";await page.getByRole("alertdialog").getByRole("button",{name:"Delete Reply",exact:true}).click();await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(inspector.getByText("Synthetic reply",{exact:true})).toHaveCount(0);await expect(inspector.getByText("Keep this unrelated reply",{exact:true})).toBeVisible();await expect(inspector.getByText("Full synthetic discussion",{exact:true})).toBeVisible();
  await page.keyboard.press("Escape");await expect(page.getByRole("button",{name:"Inspect",exact:true})).toBeFocused();await expect(page.getByRole("table").locator("tbody tr")).toContainText("1");expect(state.posts).toHaveLength(1);expect(state.replies).toHaveLength(1);expect(state.mutations.map((m:any)=>m.path)).toEqual(["/api/forum/posts/post/comments/reply"]);
});


for (const theme of ["light", "dark"]) {
  test(`${theme} minimalist admin surfaces preserve data, full IDs and actions`, async ({page},info)=>{
    test.setTimeout(60000);
    const state=await fixture(page,{theme});
    const uuid="12345678-1234-4abc-8abc-123456789abc";
    state.evaluations[0]={...state.evaluations[0],rating:5,swap:{...state.evaluations[0].swap,id:uuid}};
    state.evaluations.push({...state.evaluations[0],id:"unvalidated",isValidated:false,countedInOverview:false});
    state.users[3]={...state.users[3],isSuspended:true,activeSuspensionId:"synthetic-restriction"};
    state.programs[1].mappingValidatedAt=null;state.programs[2].mappingValidatedAt=null;state.programs[2].department=null;
    const originalViewport=page.viewportSize()!;
    state.recentUsers = [state.users[1], state.users[2]];
    await page.goto("/admin-dashboard");
    const header = page.locator(".admin-header");
    const account = await openAdministratorAccount(page);
    await expect(header.getByText("Administrator", { exact: true })).toHaveCount(0);
    await expect(account.getByRole("link", { name: "Account Security" })).toBeVisible();
    await expect(account.getByText("Signed in as Synthetic Admin")).toBeVisible();
    const menu = page.getByRole("button", { name: "Administrator navigation", exact: true });
    const drawer = page.getByRole("dialog", { name: "Knoxite administration", exact: true });
    if (await drawer.isVisible()) {
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(menu).toBeFocused();
    }
    const recent = page.locator(".admin-recent-table");
    await expect(recent.getByRole("columnheader")).toHaveText(["Student", "Program / Year"]);
    await expect(page.getByRole("link", { name: "Manage students", exact: true })).toHaveAttribute("href", "/admin-dashboard?section=students");
    await expect(page.locator(".admin-metric-value")).toHaveText(["2","0","4","8"]);
    for(const width of [320,768,1280]){
      await page.setViewportSize({width,height:900});
      const metrics=await page.locator(".admin-metric").evaluateAll(nodes=>nodes.map(el=>({border:getComputedStyle(el).borderTopWidth,borderColor:getComputedStyle(el).borderTopColor,background:getComputedStyle(el).backgroundColor,icon:getComputedStyle(el.querySelector(".admin-metric-icon")!).color,iconBackground:getComputedStyle(el.querySelector(".admin-metric-icon")!).backgroundColor})));
      expect(metrics).toHaveLength(4);for(const metric of metrics)expect(metric).toEqual(metrics[0]);expect(metrics[0].border).toBe("1px");
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    await page.setViewportSize(originalViewport);
    await page.screenshot({path:info.outputPath(`minimal-overview-${theme}.png`),fullPage:true});
    const toggle=page.getByRole("button",{name:"Administrator navigation",exact:true});if(await toggle.isVisible())await toggle.click();
    const active=page.getByRole("navigation",{name:"Admin navigation",exact:true}).getByRole("link",{name:"Overview",exact:true});await expect(active).toHaveAttribute("aria-current","page");await expect(active).toHaveCSS("box-shadow","none");await expect(active).toHaveCSS("border-left-width","0px");
    await expect(active).toHaveCSS("background-color",theme==="light"?"rgb(234, 241, 255)":"rgb(26, 48, 80)");
    await expect(active).toHaveCSS("color",theme==="light"?"rgb(36, 88, 211)":"rgb(191, 219, 254)");
    await expect(page.locator(".admin-nav-dot")).toHaveCount(0);
    await active.focus();await page.keyboard.press("Shift+Tab");await page.keyboard.press("Tab");await expect(active).toBeFocused();await expect(active).toHaveCSS("outline-style","solid");await page.keyboard.press("Tab");
    const ongoing = page.getByRole("navigation", { name: "Admin navigation", exact: true }).getByRole("link", { name: "Ongoing Exchanges", exact: true });
    await expect(ongoing).toBeFocused();
    await expect(ongoing).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Tab");
    const inactive=page.getByRole("navigation",{name:"Admin navigation",exact:true}).getByRole("link",{name:"Analytics & Trends",exact:true});await expect(inactive).toBeFocused();await inactive.hover();await expect(inactive).toHaveCSS("background-color",theme==="light"?"rgb(244, 247, 252)":"rgb(21, 34, 57)");
    await page.goto("/admin-dashboard?section=analytics");
    const legend=page.locator(".admin-legend");await expect(legend.locator("span")).toHaveText(["■ Supply — active teaching links","■ Demand — wanted links"]);
    for(const item of await legend.locator("span").all()){await expect(item).toHaveCSS("border-top-width","0px");await expect(item).toHaveCSS("background-color","rgba(0, 0, 0, 0)");await expect(item).toHaveCSS("border-radius","0px");}
    await page.goto("/admin-dashboard?section=evaluations");
    const table=page.getByRole("table",{name:"Student evaluations",exact:true}),row=table.locator("tbody tr").filter({hasText:"Synthetic Reviewer 0"}).first();
    await expect(row).not.toContainText(uuid);
    await expect(row.getByLabel("5 out of 5 stars",{exact:true}).locator("svg")).toHaveCount(1);
    const validated=row.locator(".admin-status-plain");await expect(validated).toHaveText("Validated");await expect(validated.locator("svg")).toHaveCount(1);
    await expect(validated).toHaveCSS("border-top-width","0px");await expect(validated).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
    await readableContrast(page,".admin-status-plain",".admin-panel");
    const evalTrigger=row.getByRole("button",{name:/View details/});await evalTrigger.click();
    const evaluation=page.getByRole("dialog",{name:"Evaluation details",exact:true});
    const summary=evaluation.getByRole("button",{name:"Technical record",exact:true});
    await expect(evaluation.getByText(uuid,{exact:true})).toBeHidden();
    await summary.press("Enter");
    const technical=page.getByRole("dialog",{name:"Technical record",exact:true});
    await expect(technical.getByText(uuid,{exact:true})).toBeVisible();
    await page.evaluate(() => Object.defineProperty(navigator.clipboard, "writeText", { configurable:true, value: async (value:string) => { document.body.dataset.copied = value; } }));
    await technical.getByRole("button",{name:"Copy Exchange ID",exact:true}).press("Enter");
    await expect(page.locator("body")).toHaveAttribute("data-copied",uuid);
    await page.screenshot({path:info.outputPath("full-exchange-id-"+theme+".png")});
    expect(state.evaluations[0].swap.id).toBe(uuid);
    await page.keyboard.press("Escape");
    await expect(summary).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(evalTrigger).toBeFocused();
    await page.getByLabel("Validation status",{exact:true}).selectOption("UNVALIDATED");await expect(table.locator("tbody tr")).toHaveCount(1);await expect(table.locator(".admin-status-plain")).toHaveText("Not validated");await expect(table.locator(".admin-status-plain svg")).toHaveCount(0);
    await page.goto("/admin-dashboard?section=students");const accounts=page.getByRole("table",{name:"Registered account directory",exact:true});
    for(const [index,status,disabled]of [[1,"Active",false],[2,"Suspended",true],[3,"Suspended",true]] as const){
      const account=accounts.locator("tbody tr").filter({hasText:`synthetic-account-${index}-long-address@fixture.test`});
      await expect(account.locator(".admin-status")).toHaveText(status);
      await expectUnavailableActivity(account.locator('td[data-label="Activity"]'));
      const detail=account.getByRole("button",{name:/View details/});
      await detail.click();
      const suspend=page.getByRole("button",{name:"Suspend account",exact:true});
      if(disabled)await expect(suspend).toBeDisabled();else await expect(suspend).toBeEnabled();
      await expect(page.getByRole("tab",{name:"Suspension history"})).toBeEnabled();
      await page.keyboard.press("Escape");
      await expect(detail).toBeFocused();
    }
    await page.goto("/admin/assessments?section=academic");const programs=page.getByRole("table",{name:"Academic program directory",exact:true});
    await expect(programs.locator("tbody tr")).toHaveCount(13);
    for(const [index,status]of [[0,"Validation recorded"],[1,"Provisional"],[2,"Not recorded"]]as const){const program=programs.locator("tbody tr").nth(index);const label=program.locator(".admin-status-plain");await expect(label).toHaveText(status);await expect(label).toHaveCSS("border-top-width","0px");await expect(label).toHaveCSS("background-color","rgba(0, 0, 0, 0)");await expect(label.locator("svg")).toHaveCount(index===0?1:0);await expect(program.getByRole("button",{name:/Stored mapping evidence/})).toHaveCSS("border-top-width","1px");}
    await programs.locator("tbody tr").first().getByRole("button",{name:/Stored mapping evidence/}).click();await expect(page.getByRole("region",{name:"Program mapping details",exact:true})).toContainText("Synthetic mapping evidence; not an institutional approval.");
    await page.goto("/admin-dashboard?section=forum");const inspect=page.getByRole("button",{name:"Inspect",exact:true});await expect(inspect).toHaveCSS("border-top-width","0px");await expect(inspect).toHaveCSS("box-shadow","none");await inspect.focus();await page.keyboard.press("Enter");await expect(page.getByRole("dialog",{name:"Thread details",exact:true})).toContainText("Synthetic reply");
    expect(state.mutations).toHaveLength(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}

test("student activity updates an open detail view and remains separate from access status", async ({ page }, info) => {
  const state = await fixture(page);
  const student = state.users.find((row: { id: string }) => row.id === "u-1");
  const now = new Date("2026-12-08T09:00:00Z");
  await page.clock.install({ time: now });
  let activity = "ONLINE";
  let lastSeenAt = new Date(now.getTime() - 10_000).toISOString();
  const activityFilters: string[] = [];
  let polls = 0;
  let tracking = true;
  await page.route("**/api/admin/users?*", route => {
    const filter = new URL(route.request().url()).searchParams.get("activity") ?? "";
    activityFilters.push(filter);
    const users = !filter || filter === activity ? [{ ...student, activity, lastSeenAt }] : [];
    return route.fulfill({ json: { users, page: 1, pageSize: 20, total: users.length, presenceAvailable: true } });
  });
  await page.route("**/api/admin/student-presence?*", route => {
    polls++;
    if (!tracking) return route.fulfill({ json: { presenceAvailable: false, activities: {} } });
    return route.fulfill({ json: { presenceAvailable: true, activities: { [student.id]: { activity, lastSeenAt } } } });
  });
  await page.goto("/admin-dashboard?section=students");
  const directory = page.getByRole("region", { name: "Account directory" });
  await expect(directory.getByRole("cell", { name: /^(?:Activity\s*)?Online$/ })).toBeVisible();
  await directory.getByRole("button", { name: "View details for Synthetic Account 1" }).click();
  const panel = page.getByRole("dialog", { name: "Synthetic Account 1" });
  await expect(panel.getByText("Active", { exact: true })).toBeVisible();
  tracking = false;
  await page.clock.fastForward(30_000);
  await expect(panel.getByText("Unavailable", { exact: true })).toBeVisible();
  await expect(panel.getByText("Active", { exact: true })).toBeVisible();
  tracking = true;
  activity = "OFFLINE";
  lastSeenAt = new Date(now.getTime() - 2 * 60_000).toISOString();
  await page.clock.fastForward(30_000);
  await expect.poll(() => polls).toBe(2);
  await expect(panel.getByText("Offline", { exact: true })).toBeVisible();
  await expect(panel.getByText(/Last seen/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("student-activity.png"), fullPage: true });
  await expect(panel.getByText("Active", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(directory.getByRole("button", { name: "View details for Synthetic Account 1" })).toBeFocused();
  await directory.getByRole("combobox", { name: "Activity", exact: true }).selectOption("ONLINE");
  await expect(directory.getByText("No accounts match these filters.")).toBeVisible();
  expect(activityFilters.at(-1)).toBe("ONLINE");
  activity = "ONLINE";
  lastSeenAt = new Date(now.getTime() + 90_000).toISOString();
  await page.clock.fastForward(30_000);
  await expect(directory.getByRole("cell", { name: /^(?:Activity\s*)?Online$/ })).toBeVisible();
  await expect(directory.getByRole("combobox", { name: "Activity", exact: true })).toHaveValue("ONLINE");
  const trigger = directory.getByRole("button", { name: "View details for Synthetic Account 1" });
  await trigger.click();
  const searchesBeforePoll = activityFilters.length;
  activity = "OFFLINE";
  await page.clock.fastForward(30_000);
  await expect(panel.getByText("Offline", { exact: true })).toBeVisible();
  expect(activityFilters).toHaveLength(searchesBeforePoll);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.clock.fastForward(30_000);
  await expect(directory.getByText("No accounts match these filters.")).toBeVisible();
  expect(state.mutations).toHaveLength(0);
});

test("administrator title bar stays useful while scrolling and yields in short viewports", async ({ page }, info) => {
  const width = info.project.name === "mobile" ? 390 : 1440;
  await page.setViewportSize({ width, height: 600 });
  await fixture(page, { theme: info.project.name === "mobile" ? "dark" : "light" });
  await page.goto("/admin-dashboard", { waitUntil: "domcontentloaded" });
  const header = page.getByRole("banner");
  await expect(header.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent registrations", exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect.poll(() => header.evaluate(node => node.getBoundingClientRect().top)).toBe(0);
  await expect(header).toHaveCSS("backdrop-filter", "blur(12px)");
  await page.screenshot({ path: info.outputPath("sticky-administrator-header.png") });
  await page.setViewportSize({ width, height: 400 });
  await expect(header).toHaveCSS("position", "static");
});
