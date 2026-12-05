import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { PrismaClient } from "@prisma/client";
import { createApp } from "../../app";
import { loadConfig } from "../../lib/config";
import { requireOwnedFixtureDatabase } from "./fixtureDatabase";

test("release MySQL concurrency, notification isolation and submission retries", async t => {
  const db = new PrismaClient({datasources:{db:{url:requireOwnedFixtureDatabase()}}});
  const config=loadConfig({JWT_SECRET:"synthetic-release-secret-".repeat(4),INSTITUTION_EMAIL_DOMAINS:"fixture.example",EMAIL_VERIFICATION_REQUIRED:"true"});
  const server=createApp(db,config,async()=>{}).listen(0,"127.0.0.1");
  await once(server,"listening");
  const base="http://127.0.0.1:"+(server.address() as {port:number}).port+"/api";
  async function call(path:string,token?:string,body?:unknown,method=body===undefined?"GET":"POST") {
    const r=await fetch(base+path,{method,headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body===undefined?{}:{"Content-Type":"application/json"})},body:body===undefined?undefined:JSON.stringify(body)});
    return {status:r.status,data:r.status === 204 ? null : await r.json() as any,retry:r.headers.get("Retry-After")};
  }
  try {
    const password="synthetic-password-release";
    const hash=await bcrypt.hash(password,4);
    const users=await Promise.all([0,1,2].map(i=>db.user.create({data:{name:"SYNTHETIC "+i,email:randomUUID()+"lag@fixture.example",passwordHash:hash,emailVerifiedAt:new Date()}})));
    const tokens=await Promise.all(users.map(async u=>{
      const s=await db.authSession.create({data:{userId:u.id,userAgent:"Synthetic DB validation",expiresAt:new Date(Date.now()+3600000)}});
      return jwt.sign({tokenVersion:u.tokenVersion},config.jwtSecret,{subject:u.id,jwtid:s.id,issuer:"knoxite-api",audience:"knoxite",expiresIn:"1h",algorithm:"HS256"});
    }));
    const skill=await db.skill.create({data:{name:"Synthetic "+randomUUID(),category:"technology"}});
    const swap=await db.swap.create({data:{requesterId:users[0].id,receiverId:users[1].id,offeredSkillId:skill.id,wantedSkillId:skill.id,status:"CONFIRMED",integrityVerified:true,sessions:2,requesterApprovedAt:new Date(),receiverApprovedAt:new Date()}});
    await t.test("both participants concurrently confirm each session once with server timestamps",async()=>{
      for(const sessionNumber of [1,2]){
        const before=Date.now();
        const results=await Promise.all([tokens[0],tokens[1],tokens[0],tokens[1]].map(token=>call("/swaps/"+swap.id+"/log-session",token,{sessionNumber,completedNow:true})));
        assert.ok(results.every(r=>r.status===200),JSON.stringify(results));
        const rows=await db.sessionConfirmation.findMany({where:{swapId:swap.id,sessionNumber}});
        assert.equal(rows.length,2);
        for(const row of rows)assert.ok(row.actualCompletedAt && +row.actualCompletedAt>=before && +row.actualCompletedAt<=Date.now());
      }
      const saved=await db.swap.findUniqueOrThrow({where:{id:swap.id}});
      assert.equal(saved.requesterSessions,2);assert.equal(saved.receiverSessions,2);
    });
    await t.test("chat retries commit one row and notifications reach only the recipient",async()=>{
      const id=randomUUID(), body={swapId:swap.id,receiverId:users[1].id,content:"Synthetic repeated message",submissionId:id};
      const results=await Promise.all([1,2,3].map(()=>call("/chat/send",tokens[0],body)));
      assert.deepEqual(results.map(r=>r.status),[201,201,201]);
      assert.ok(results.every(r=>r.data.id===id));
      assert.equal(await db.message.count({where:{id}}),1);
      assert.equal((await call("/chat/send",tokens[0],{...body,content:"Different payload"})).status,409);
      assert.equal((await call("/chat/send",tokens[2],body)).status,403);
      for(let i=0;i<3;i++){
        const feed=await call("/notifications",tokens[i]);assert.equal(feed.status,200);
        assert.equal(feed.data.events.some((e:any)=>e.id==="message:"+id),i===1);
      }
    });
    await t.test("recipient receipt watermark is scoped, monotonic and idempotent", async () => {
      const ids = [randomUUID(), randomUUID(), randomUUID()];
      const timestamps = ids.map((_, i) => new Date(Date.UTC(2026, 0, 1, 0, i)));
      await db.message.createMany({ data: ids.map((id, i) => ({
        id, swapId: swap.id, senderId: users[0].id, receiverId: users[1].id,
        createdAt: timestamps[i], content: "Synthetic receipt test",
      })) });
      const path = "/chat/conversation/" + users[0].id + "/receipt";
      const body = { swapId: swap.id, throughMessageId: ids[1], seen: false };
      const read = () => db.message.findMany({ where: { id: { in: ids } }, orderBy: { createdAt: "asc" } });
      assert.ok((await read()).every(message => !message.deliveredAt && !message.seenAt));
      assert.equal((await call(path, tokens[2], body)).status, 403);
      assert.equal((await call("/chat/conversation/" + users[1].id + "/receipt", tokens[0], body)).status, 404);
      const status = async (seen: boolean) => (await call(path, tokens[1], { ...body, seen })).status;
      assert.deepEqual(await Promise.all([status(false), status(false)]), [204, 204]);
      const delivered = await read();
      assert.deepEqual(delivered.map(message => !!message.deliveredAt), [true, true, false]);
      assert.ok(delivered.every(message => !message.seenAt));
      assert.deepEqual(await Promise.all([status(true), status(false), status(true)]), [204, 204, 204]);
      const seen = await read();
      assert.deepEqual(seen.map(message => !!message.seenAt), [true, true, false]);
      for (let i = 0; i < 2; i++) {
        assert.deepEqual(seen[i].deliveredAt, delivered[i].deliveredAt);
        assert.ok(seen[i].seenAt! >= seen[i].deliveredAt!);
      }
      assert.equal(await status(false), 204);
      assert.deepEqual(await read(), seen);
    });
    await t.test("forum reply retries preserve author ownership and recipient isolation",async()=>{
      const post=await db.post.create({data:{title:"Synthetic",content:"Synthetic thread",authorId:users[1].id,category:"general"}});
      const id=randomUUID(),body={content:"Synthetic reply",submissionId:id},path="/forum/posts/"+post.id+"/comments";
      const results=await Promise.all([1,2,3].map(()=>call(path,tokens[0],body)));
      assert.deepEqual(results.map(r=>r.status),[201,201,201]);
      assert.ok(results.every(r=>r.data.id===id));assert.equal(await db.comment.count({where:{id}}),1);
      assert.equal((await call(path,tokens[2],body)).status,409);
      assert.equal((await call(path,tokens[0],{...body,content:"Different reply"})).status,409);
      for(let i=0;i<3;i++){
        const feed=await call("/notifications",tokens[i]);assert.equal(feed.status,200);
        assert.equal(feed.data.events.some((e:any)=>e.id==="comment:"+id),i===1);
      }
    });
    await t.test("only the partner receives one committed cancellation with the recorded actor and timestamp", async () => {
      const path = "/swaps/cancel/swap/" + swap.id;
      const cancellation = async (token: string) => {
        const feed = await call("/notifications", token);
        assert.equal(feed.status, 200);
        return feed.data.events.filter((event: any) => event.id === "cancelled:" + swap.id);
      };
      assert.equal((await call(path, tokens[2], undefined, "DELETE")).status, 403);
      assert.deepEqual(await cancellation(tokens[1]), []);
      const results = await Promise.all([0, 0, 0].map(i => call(path, tokens[i], undefined, "DELETE")));
      assert.deepEqual(results.map(result => result.status), [200, 200, 200]);
      const saved = await db.swap.findUniqueOrThrow({ where: { id: swap.id } });
      assert.equal(saved.cancelledById, users[0].id);
      assert.equal(saved.status, "CANCELLED");
      assert.equal(saved.requesterSessions, 2);
      assert.equal(saved.receiverSessions, 2);
      const notice = await cancellation(tokens[1]);
      assert.equal(notice.length, 1);
      assert.equal(notice[0].at, saved.cancelledAt?.toISOString());
      assert.equal(notice[0].href, "/swap-details/" + swap.id);
      assert.equal((await call(path, tokens[1], undefined, "DELETE")).status, 200);
      assert.deepEqual(await cancellation(tokens[1]), notice);
      assert.deepEqual(await cancellation(tokens[0]), []);
      assert.deepEqual(await cancellation(tokens[2]), []);
    });
    await t.test("concurrent database login attempts are throttled without creating sessions",async()=>{
      const before=await db.authSession.count({where:{userId:users[2].id}});
      const results=await Promise.all(Array.from({length:12},()=>call("/auth/login",undefined,{email:users[2].email,password:"incorrect-synthetic-password"})));
      assert.ok(results.every(r=>[401,429].includes(r.status)),JSON.stringify(results));
      assert.ok(results.some(r=>r.status===429));
      assert.equal(await db.authSession.count({where:{userId:users[2].id}}),before);
      assert.equal((await call("/auth/login",undefined,{email:users[2].email,password})).status,429);
    });
  } finally {
    server.close();await once(server,"close");await db.$disconnect();
  }
});
