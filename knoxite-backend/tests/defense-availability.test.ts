import {test} from "node:test";
import assert from "node:assert/strict";
import {loadConfig} from "../lib/config";
import {assessmentAvailability,startAssessment} from "../services/assessmentService";
test("Advanced access defaults closed and rejects malformed configuration",()=>{
  const env={JWT_SECRET:"synthetic-defense-config-secret-".repeat(3)};
  assert.equal(loadConfig(env).advancedAssessmentsEnabled,false);
  assert.equal(loadConfig({...env,ADVANCED_ASSESSMENTS_ENABLED:"true"}).advancedAssessmentsEnabled,true);
  for(const value of ["TRUE","yes","1",""])assert.throws(()=>loadConfig({...env,ADVANCED_ASSESSMENTS_ENABLED:value}),/ADVANCED_ASSESSMENTS_ENABLED/);
});
test("a published Advanced bank and pinned attempt cannot bypass a disabled policy",async()=>{
  const deadline=new Date(Date.now()+60000);
  const db:any={userOfferedSkill:{findFirst:async()=>({id:"o",skillId:"s",isActive:true,tier:"AMATEUR",skill:{name:"Synthetic"}})},assessmentAttempt:{findMany:async()=>[{id:"pinned",level:"ADVANCED",status:"IN_PROGRESS",expiresAt:deadline,version:{questionCount:6},attemptNumber:1}]},assessmentVersion:{findMany:async()=>[{bank:{level:"ADVANCED"},questionCount:6,passingPercent:80}]},$queryRaw:async()=>[], $transaction:async(fn:any)=>fn(db)};
  const result=await assessmentAvailability(db,"o","owner");const advanced=result.levels.find(l=>l.level==="ADVANCED")!;
  assert.equal(advanced.eligible,false);assert.equal(advanced.supported,false);assert.equal(advanced.activeAttemptId,"pinned");assert.match(advanced.reason,/academic content review/);
  await assert.rejects(startAssessment(db,"o","owner","ADVANCED"),(e:any)=>e.status===409);
});
