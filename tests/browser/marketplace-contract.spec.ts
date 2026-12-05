import {test,expect} from "@playwright/test";
for(const shape of ["legacy-array","discovery-v1"] as const) test(`KnoxHub ${shape} distinguishes reciprocal evidence from marketplace browsing`,async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("knoxite_token","synthetic-marketplace-session");localStorage.setItem("knoxite_user",JSON.stringify({id:"viewer",role:"USER"}));(localStorage.setItem("knoxite:onboarding:v1:viewer", "true"));});
  const skill={id:"python",name:"Python Programming Fundamentals",tier:"NOT_ASSESSED",category:"technology"};
  const teach={id:"java",name:"Java Programming Fundamentals",tier:"NOT_ASSESSED",category:"technology"};
  const reciprocal={id:"peer",name:"Synthetic reciprocal student",avatarUrl:null,isReciprocal:true,hasActiveSwap:false,offeredSkills:[skill],wantedSkills:[teach],matchingOfferedSkills:[skill],matchingWantedSkills:[teach],matchScore:null,matchDetails:{averageRating:null,ratingCount:0,uniqueRatingPartners:0,completionRate:null,proximity:{value:null,reason:"Academic evidence unavailable"},missing:["No validated peer ratings","Incomplete academic information"]}};
  // Even an accidentally supplied score must not turn a one-way listing into a ranked match.
  const general={...reciprocal,id:"general",name:"Synthetic marketplace student",isReciprocal:false,wantedSkills:[],matchingWantedSkills:[],matchScore:99,matchDetails:null};
  let requestedFormat="", fail=true;
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());if(url.origin==="http://127.0.0.1:5174")return route.continue();if(url.origin!=="http://127.0.0.1:5009")return route.abort();
    if(url.pathname==="/api/profile")return route.fulfill({json:{id:"viewer",name:"Synthetic viewer",role:"USER",offeredSkills:[teach],wantedSkills:[skill]}});
    if(url.pathname==="/api/auth/session-status")return route.fulfill({json:{enabled:false}});
    if(url.pathname==="/api/matches/hub") {if(fail)return route.fulfill({status:503,json:{error:"Synthetic listings temporarily unavailable"}});requestedFormat=url.searchParams.get("format")||"";return route.fulfill({json:shape==="legacy-array"?[reciprocal,general]:{listings:[reciprocal,general],skillTrends:[{key:skill.id,name:skill.name,category:"technology",offered:2,wanted:1,total:3}]}});}
    if(url.pathname==="/api/users/peer/profile")return route.fulfill({json:{...reciprocal,metrics:{ averageRating:null, ratingCount:0, completedSwaps:null }}});
    return route.fulfill({json:[]});
  });
  await page.goto("/knox-hub");await expect(page.getByRole("heading",{name:"Unable to load KnoxHub",exact:true})).toBeVisible();await expect(page.getByText("Complete Your Skill Profile First")).toHaveCount(0);fail=false;await page.getByRole("button",{name:"Retry listings",exact:true}).click();const supply=page.getByRole("region",{name:"Skill Supply and Demand"});await expect(supply).toBeVisible();expect(requestedFormat).toBe("discovery-v1");await expect(page.getByRole("article")).toHaveCount(0);
  await supply.getByRole("button").filter({has:page.getByText(skill.name,{exact:true})}).click();
  const listing=page.getByRole("article",{name:"Synthetic marketplace student student profile",exact:true});await expect(page.getByRole("heading",{name:"Student Skills",exact:true})).toBeVisible();await expect(listing).not.toContainText("Marketplace listing");await expect(listing).not.toContainText("% Match Score");await listing.getByRole("button",{name:"Show",exact:true}).click();await expect(listing.getByRole("button",{name:"Request Swap",exact:true})).toHaveCount(0);await expect(listing.getByRole("link",{name:"View Profile to See Skills",exact:true})).toBeVisible();
  const match=page.getByRole("article",{name:"Synthetic reciprocal student reciprocal match",exact:true});await expect(match).toContainText("Unranked");await match.getByRole("button",{name:"Show",exact:true}).click();await expect(match.getByText("Match Details",{exact:true})).toHaveCount(0);await expect(match.getByRole("button",{name:"Request Swap",exact:true})).toBeEnabled();
  await supply.getByRole("button",{name:"Compatible Matches",exact:true}).click();await expect(listing).toHaveCount(0);await expect(match).toBeVisible();await expect(page.getByRole("region",{name:"Matches awaiting enough evidence (1)",exact:true})).toBeVisible();
  const show=match.getByRole("button",{name:"Show",exact:true});if(await show.isVisible())await show.click();
  await match.getByRole("link",{name:"View Profile to See Skills",exact:true}).click();await page.getByText("Match evidence",{exact:true}).click();await expect(page.locator("[data-match-evidence]")).toContainText("Incomplete academic information");
});
