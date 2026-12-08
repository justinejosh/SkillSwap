import {test} from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import express from "express";
import jwt from "jsonwebtoken";
import {once} from "node:events";
import bcrypt from "bcrypt";
import {loadConfig} from "../lib/config";
import {authRouter} from "../routes/auth";
import {authentication,requireAdmin,requireStudent} from "../middleware/authMiddleware";
import {errorHandler} from "../lib/http";
import {authenticateStagingAdministrator} from "../scripts/staging-student-verification";
import {Audit,StudentReview,PrivateStudentAudit,requireStagingOperator,validateStudentReview,processStagingStudent,STAGING_BACKEND,STAGING_FRONTEND} from "../services/stagingStudentVerification";

const secret="SYNTHETIC_AUTH_TEST_KEY_ONLY_".repeat(3),password="Synthetic-student-1!";
const operator={NODE_ENV:"test",KNOXITE_OPERATOR_CONTEXT:"staging",KNOXITE_STAGING_STUDENT_VERIFICATION_ENABLED:"true"};
const authEnv={JWT_SECRET:secret,INSTITUTION_EMAIL_DOMAINS:"student.fatima.edu.ph",CAMPUS_EMAIL_RULE_CONFIRMED:"true",EMAIL_VERIFICATION_REQUIRED:"true",SESSION_TIMEOUTS_ENABLED:"true",REGISTRATION_CONSENT_ENABLED:"true",REGISTRATION_NOTICE_APPROVED:"true",REGISTRATION_NOTICE_VERSION:"SYNTHETIC_TEST_NOTICE_v1"};
async function fixture(){
  const now=new Date(),adminId=crypto.randomUUID(),studentId=crypto.randomUUID(),sessionId=crypto.randomUUID();
  const state:any={now,consent:true,consentAt:new Date(now.getTime()-1000),academic:true,googleIdentities:0,
    admin:{id:adminId,role:"ADMIN",emailVerifiedAt:now,isSuspended:false,tokenVersion:0},
    student:{id:studentId,email:"zzalice1234lag@student.fatima.edu.ph",name:"SYNTHETIC STUDENT",role:"USER",passwordHash:await bcrypt.hash(password,4),emailVerifiedAt:null,isSuspended:false,programId:"synthetic-program",yearLevelId:"synthetic-year",tokenVersion:0},
    adminSession:{id:sessionId,userId:adminId,createdAt:new Date(now.getTime()-60000),expiresAt:new Date(now.getTime()+239*60000),revokedAt:null},adminActivity:new Date(now.getTime()-60000),studentSession:null,studentActivity:null,studentPresent:true,updates:0};
  const tx:any={
    $queryRaw:async(sql:TemplateStringsArray,...values:any[])=>sql.join("").includes("RegistrationConsent")?(state.consent?[{acceptedAt:state.consentAt}]:[]):sql.join("").includes("lastInteractiveAt")?[{lastInteractiveAt:values[0]===sessionId?state.adminActivity:state.studentActivity}]:[],
    $executeRaw:async(sql:TemplateStringsArray,...values:any[])=>{if(sql.join("").includes("INSERT INTO RegistrationConsent")){state.consent=true;state.consentAt=values[3];}if(sql.join("").includes("UPDATE AuthSession"))state.studentActivity=values[0];return 1;},
    program:{findFirst:async()=>state.academic?{id:"synthetic-program"}:null},
    externalIdentity:{count:async()=>state.googleIdentities},
    user:{
      findUnique:async({where}:any)=>where.id===adminId?state.admin:state.studentPresent&&(where.id===studentId||where.email===state.student.email)?state.student:null,
      findUniqueOrThrow:async({where}:any)=>{assert.equal(where.id,studentId);return state.student;},
      create:async({data}:any)=>{state.studentPresent=true;state.student={...state.student,...data};return state.student;},
      update:async({where,data}:any)=>{assert.equal(where.id,studentId);state.updates++;if(data.tokenVersion)state.student.tokenVersion+=data.tokenVersion.increment;if("emailVerifiedAt" in data)state.student.emailVerifiedAt=data.emailVerifiedAt;return state.student;},
    },
    authSession:{
      findUnique:async({where}:any)=>where.id===sessionId?state.adminSession:null,
      findFirst:async({where}:any)=>{const s=state.studentSession;return s&&s.id===where.id&&!s.revokedAt&&s.expiresAt>new Date()?{...s,user:state.student}:null;},
      create:async({data}:any)=>state.studentSession={id:crypto.randomUUID(),revokedAt:null,...data},
      updateMany:async({where,data}:any)=>{const s=state.studentSession;if(s&&(!where.id||where.id===s.id)&&(!where.userId||where.userId===s.userId)){s.revokedAt=data.revokedAt;return{count:1};}return{count:0};},
    },
    emailVerificationToken:{create:async()=>({id:crypto.randomUUID()}),update:async()=>({})},
  };
  const db:any={...tx,$transaction:async(fn:any,options:any)=>{if(options)assert.equal(options.isolationLevel,"Serializable");const snapshot=structuredClone(state);try{return await fn(tx);}catch(e){for(const key of Object.keys(state))delete state[key];Object.assign(state,snapshot);throw e;}}};
  const review:StudentReview={format:1,purpose:"TEMPORARY_STAGING_STUDENT_TEST_VERIFICATION",frontend:STAGING_FRONTEND,backend:STAGING_BACKEND,serverUuid:crypto.randomUUID(),approvedByAdminId:adminId,approvalReference:"SYNTHETIC owner review fixture, never actual enrollment evidence",expiresAt:new Date(now.getTime()+86400000).toISOString(),noticeVersion:"SYNTHETIC_TEST_NOTICE_v1",auditKey:crypto.randomBytes(32).toString("base64url"),accounts:[{userId:studentId,email:state.student.email,approvalReference:"SYNTHETIC exact-account approval fixture only"}]};
  const audit:Audit={events:[],append(event){this.events.push({...event});}},authority={userId:adminId,sessionId,tokenVersion:0},notice={approved:true,version:review.noticeVersion};
  const act=(mode:"plan"|"verify"|"revoke",id=studentId,env=operator)=>processStagingStudent(db,review,id,authority,audit,mode,notice,state.now,env);
  return{state,db,review,audit,authority,notice,act};
}
test("temporary verification is disabled unless explicitly enabled in a local staging operator context",()=>{
  assert.throws(()=>requireStagingOperator({}),/DISABLED/);
  assert.doesNotThrow(()=>requireStagingOperator(operator));
  for(const change of [{KNOXITE_STAGING_STUDENT_VERIFICATION_ENABLED:"false"},{KNOXITE_STAGING_STUDENT_VERIFICATION_ENABLED:"1"},{NODE_ENV:"production"},{RENDER:"true"},{VERCEL:"1"},{KNOXITE_OPERATOR_CONTEXT:"production"},{KNOXITE_SYNTHETIC_SANDBOX:"true"},{KNOXITE_LOCAL_OAUTH_PILOT:"true"}])assert.throws(()=>requireStagingOperator({...operator,...change}));
});
test("API deployments reject the operator activation flag and retain mandatory production verification/consent/session gates",()=>{
  const production={...authEnv,NODE_ENV:"production",PUBLIC_APP_URL:STAGING_FRONTEND,CORS_ORIGINS:STAGING_FRONTEND};
  assert.equal(loadConfig(production).verificationRequired,true);
  for(const NODE_ENV of ["production","development","test"])assert.throws(()=>loadConfig({...production,NODE_ENV,KNOXITE_STAGING_STUDENT_VERIFICATION_ENABLED:"true"}),/operator-only/);
  for(const change of [{EMAIL_VERIFICATION_REQUIRED:"false"},{SESSION_TIMEOUTS_ENABLED:"false"},{REGISTRATION_CONSENT_ENABLED:"false"}])assert.throws(()=>loadConfig({...production,...change}));
});
test("review requires exact staging targets, known administrator, expiry, approved notice and exact eligible identities",async()=>{
  const f=await fixture(),valid=f.review;validateStudentReview(valid,valid.serverUuid,f.authority.userId,false,f.state.now);
  const changes=[{frontend:"https://skill-swap-neon-beta.vercel.app"},{backend:"https://skillswap-50cf.onrender.com"},{serverUuid:crypto.randomUUID()},{approvedByAdminId:crypto.randomUUID()},{expiresAt:"bad"},{expiresAt:"2000-01-01T00:00:00Z"},{approvalReference:""},{noticeVersion:"placeholder"},{auditKey:"bad"},{accounts:[]},
    ...["zzalice1234lag@gmail.com","zzalice1234ant@student.fatima.edu.ph","alice@student.fatima.edu.ph"].map(email=>({accounts:[{...valid.accounts[0],email}]})),{accounts:[valid.accounts[0],valid.accounts[0]]},{accounts:[{...valid.accounts[0],approvalReference:""}]}];
  for(const change of changes)assert.throws(()=>validateStudentReview({...valid,...change} as any,valid.serverUuid,f.authority.userId,false,f.state.now));
});
test("plan never changes the student and approved verification preserves identity, password, roles and academic records",async()=>{
  const f=await fixture(),before=structuredClone(f.state.student);assert.equal((await f.act("plan")).status,"ELIGIBLE_PENDING_ADMIN_ACTION");assert.equal(f.state.updates,0);assert.equal(f.audit.events.length,0);
  assert.equal((await f.act("verify")).status,"TEST_VERIFIED");assert.equal(f.state.student.emailVerifiedAt.toISOString(),f.state.now.toISOString());
  const {emailVerifiedAt,...after}=f.state.student,{emailVerifiedAt:old,...expected}=before;assert.deepEqual(after,expected);assert.equal(f.audit.events.length,2);
  assert.equal((await f.act("verify")).status,"ALREADY_TEST_VERIFIED");assert.equal(f.state.updates,1);assert.equal(f.audit.events.length,2);
});
test("disabled mutator, unapproved UUID and changed email cannot receive test verification",async()=>{
  const f=await fixture();await assert.rejects(()=>f.act("verify",f.authority.userId,{} as any),/DISABLED/);await assert.rejects(()=>f.act("verify",crypto.randomUUID()),/NOT_EXPLICITLY/);
  f.state.student.email="zzother1234lag@student.fatima.edu.ph";await assert.rejects(()=>f.act("verify"),/EXACT_PASSWORD/);assert.equal(f.state.updates,0);
});
test("only a current unsuspended administrator session can authorize verification",async()=>{
  for(const alter of [(s:any)=>s.admin.role="USER",(s:any)=>s.admin.isSuspended=true,(s:any)=>s.admin.emailVerifiedAt=null,(s:any)=>s.admin.tokenVersion++, (s:any)=>s.adminSession.userId=crypto.randomUUID(),(s:any)=>s.adminSession.revokedAt=new Date(),(s:any)=>s.adminSession.expiresAt=new Date(0),(s:any)=>s.adminActivity=new Date(s.now.getTime()-15*60000),(s:any)=>s.adminSession.createdAt=new Date(s.now.getTime()-4*3600000)]){
    const f=await fixture();alter(f.state);await assert.rejects(()=>f.act("verify"));assert.equal(f.state.updates,0);
  }
});
test("student suspension, nonstudent roles, Google identities, invalid academic choices and missing consent remain protected",async()=>{
  for(const alter of [(s:any)=>s.student.isSuspended=true,(s:any)=>s.student.role="ADMIN",(s:any)=>s.student.passwordHash=null,(s:any)=>s.student.programId=null,(s:any)=>s.academic=false,(s:any)=>s.consent=false,(s:any)=>s.consentAt=new Date(s.now.getTime()+1000),(s:any)=>s.googleIdentities=1]){
    const f=await fixture();alter(f.state);await assert.rejects(()=>f.act("verify"));assert.equal(f.state.updates,0);assert.equal(f.audit.events.length,0);
  }
  const f=await fixture();f.notice.version="SYNTHETIC_OTHER_NOTICE";await assert.rejects(()=>f.act("verify"),/NOTICE_REVIEW/);
});
test("existing genuine verification is never overwritten or removed",async()=>{
  const f=await fixture();f.state.student.emailVerifiedAt=new Date(f.state.now.getTime()-5000);await assert.rejects(()=>f.act("verify"),/OUTSIDE_TEST/);await assert.rejects(()=>f.act("revoke"),/NOT_TEST_OWNED/);assert.equal(f.state.updates,0);
  const linked=await fixture();await linked.act("verify");linked.state.googleIdentities=1;await assert.rejects(()=>linked.act("revoke"),/GOOGLE_LINKED/);
});
test("cleanup revokes only its own exact test stamp and sessions without deleting accounts or history, including after approval expires",async()=>{
  const f=await fixture();await f.act("verify");f.state.studentSession={id:crypto.randomUUID(),userId:f.state.student.id,revokedAt:null};f.review.expiresAt="2000-01-01T00:00:00Z";
  const before=structuredClone(f.state.student);assert.equal((await f.act("revoke")).status,"TEST_VERIFICATION_REVOKED");assert.equal(f.state.student.emailVerifiedAt,null);assert.equal(f.state.student.tokenVersion,before.tokenVersion+1);assert.ok(f.state.studentSession.revokedAt);assert.equal(f.state.student.id,before.id);assert.equal(f.state.student.passwordHash,before.passwordHash);
});
test("subsequent real verification is preserved and incomplete audit intents stop retries",async()=>{
  const f=await fixture();await f.act("verify");f.state.student.emailVerifiedAt=new Date(f.state.now.getTime()+1000);await assert.rejects(()=>f.act("revoke"),/CHANGED_OR_NOT_TEST_OWNED/);
  const pending=await fixture();pending.audit.events.push({action:"VERIFY_INTENT",operationId:crypto.randomUUID(),userId:pending.state.student.id,adminId:pending.authority.userId,verificationAt:pending.state.now.toISOString(),reviewHash:"synthetic"});await assert.rejects(()=>pending.act("verify"),/PENDING_OPERATION/);assert.equal(pending.state.updates,0);
});
test("unwritable audit prevents verification; database failure rolls back and leaves a clearly pending intent",async()=>{
  const f=await fixture();f.audit.append=()=>{throw Error("SYNTHETIC audit failure");};await assert.rejects(()=>f.act("verify"));assert.equal(f.state.student.emailVerifiedAt,null);
  const failure=await fixture();failure.db.user.update=async()=>{throw Error("SYNTHETIC SQL failure");};await assert.rejects(()=>failure.act("verify"));assert.equal(failure.state.student.emailVerifiedAt,null);assert.equal(failure.audit.events[0].action,"VERIFY_INTENT");await assert.rejects(()=>failure.act("verify"),/PENDING_OPERATION/);
});
test("private audit detects modified events, wrong signing key, wrong target and truncation",()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"knoxite-student-audit-fixture-")),file=path.join(dir,"audit.jsonl"),key=crypto.randomBytes(32).toString("base64url"),server=crypto.randomUUID();
  try{
    const a=new PrivateStudentAudit(file,key,server);a.append({action:"VERIFY_INTENT",operationId:crypto.randomUUID(),userId:crypto.randomUUID(),adminId:crypto.randomUUID(),verificationAt:new Date().toISOString(),reviewHash:"SYNTHETIC"});
    assert.equal(new PrivateStudentAudit(file,key,server).events.length,1);assert.throws(()=>new PrivateStudentAudit(file,crypto.randomBytes(32).toString("base64url"),server));assert.throws(()=>new PrivateStudentAudit(file,key,crypto.randomUUID()));
    const original=fs.readFileSync(file,"utf8");fs.writeFileSync(file,original.replace("VERIFY_INTENT","VERIFIED"));assert.throws(()=>new PrivateStudentAudit(file,key,server));fs.writeFileSync(file,original.trim());assert.throws(()=>new PrivateStudentAudit(file,key,server),/TRUNCATED/);
  }finally{fs.unlinkSync(file);fs.rmdirSync(dir);}
});
test("normal administrator HTTPS authentication is required and does not accept a student or protected-endpoint denial",async()=>{
  const id=crypto.randomUUID(),token=jwt.sign({tokenVersion:0},secret,{subject:id,jwtid:crypto.randomUUID()});
  const request=(role:string,adminStatus=200)=>async(url:any)=>{
    const u=String(url);assert.ok(u.startsWith(STAGING_BACKEND+"/api/"));
    if(u.endsWith("/auth/login"))return new Response(JSON.stringify({token,user:{id,role}}),{status:200});
    if(u.includes("/admin/users"))return new Response("{}",{status:adminStatus});
    return new Response(JSON.stringify({enabled:true,serverNow:new Date().toISOString(),idleExpiresAt:new Date(Date.now()+14*60000).toISOString(),absoluteExpiresAt:new Date(Date.now()+239*60000).toISOString()}),{status:200});
  };
  for(const [role,status] of [["USER",200],["ADMIN",403]] as const)await assert.rejects(()=>authenticateStagingAdministrator({id,email:"synthetic-admin@fixture.invalid"},"SYNTHETIC_PASSWORD",request(role,status) as typeof fetch));
  const good=await authenticateStagingAdministrator({id,email:"synthetic-admin@fixture.invalid"},"SYNTHETIC_PASSWORD",request("ADMIN") as typeof fetch);assert.equal(good.authority.userId,id);await good.logout();
});
test("normal registration, consent, password login, authorization and logout remain intact without real delivery",async()=>{
  const f=await fixture();f.state.studentPresent=false;f.state.consent=false;
  const mailer:any=async()=>{throw Error("SYNTHETIC UNAVAILABLE DELIVERY");};mailer.isConfigured=()=>false;
  const config=loadConfig(authEnv),app=express();app.use(express.json());app.use("/api/auth",authRouter(f.db,config,mailer));app.get("/student",authentication(f.db,config),requireStudent,(_req,res)=>res.json({allowed:true}));app.get("/admin",authentication(f.db,config),requireAdmin,(_req,res)=>res.json({allowed:true}));app.use(errorHandler);
  const server=app.listen(0,"127.0.0.1");await once(server,"listening");const base=`http://127.0.0.1:${(server.address() as any).port}`;
  const post=(route:string,body:any)=>fetch(base+route,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const registration={name:"SYNTHETIC NEW STUDENT",email:f.review.accounts[0].email,password,programId:"synthetic-program",yearLevelId:"synthetic-year",termsAccepted:true,noticeVersion:config.registrationConsent!.version};
  try{
    for(const change of [{termsAccepted:false},{noticeVersion:"WRONG"},{email:"personal@gmail.com"},{email:"zzalice1234ant@student.fatima.edu.ph"}]){const r=await post("/api/auth/register",{...registration,...change});assert.ok([409,422].includes(r.status));await r.json();assert.equal(f.state.studentPresent,false);}
    let r=await post("/api/auth/register",registration);assert.equal(r.status,201);assert.equal((await r.json()).verificationSent,false);assert.equal(f.state.student.emailVerifiedAt,null);assert.ok(f.state.consent);assert.ok(await bcrypt.compare(password,f.state.student.passwordHash));
    r=await post("/api/auth/staging-test-verification",{email:registration.email});assert.equal(r.status,404);await r.text();
    r=await post("/api/auth/login",{email:registration.email,password});assert.equal(r.status,403);await r.json();
    f.state.now=new Date();await f.act("verify");
    r=await post("/api/auth/login",{email:registration.email,password:"WRONG_PASSWORD"});assert.equal(r.status,401);await r.json();
    r=await post("/api/auth/login",{email:registration.email,password});assert.equal(r.status,200);const login=await r.json(),headers={Authorization:"Bearer "+login.token};assert.equal(login.user.role,"USER");
    r=await fetch(base+"/student",{headers});assert.equal(r.status,200);await r.json();r=await fetch(base+"/admin",{headers});assert.equal(r.status,403);await r.json();
    r=await fetch(base+"/api/auth/session-status",{headers});const timing=await r.json();assert.equal(timing.enabled,true);assert.ok(Math.abs(Date.parse(timing.idleExpiresAt)-Date.parse(timing.serverNow)-30*60000)<10000);assert.ok(Math.abs(Date.parse(timing.absoluteExpiresAt)-Date.parse(timing.serverNow)-8*3600000)<10000);
    r=await fetch(base+"/api/auth/logout",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:"{}"});assert.equal(r.status,200);await r.json();r=await fetch(base+"/student",{headers});assert.equal(r.status,401);await r.json();
    r=await post("/api/auth/login",{email:registration.email,password});assert.equal(r.status,200);const secondLogin=await r.json();
    f.state.now=new Date();await f.act("revoke");
    r=await fetch(base+"/student",{headers:{Authorization:"Bearer "+secondLogin.token}});assert.equal(r.status,401);await r.json();
    r=await post("/api/auth/login",{email:registration.email,password});assert.equal(r.status,403);await r.json();
  }finally{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
