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
      const rejected = randomUUID();
      assert.equal((await call("/chat/send", tokens[0], { ...body, content: "that was t.a.n.g.4", submissionId: rejected })).status, 422);
      assert.equal(await db.message.count({ where: { id: rejected } }), 0);
      assert.ok(!(await call("/notifications", tokens[1])).data.events.some((event: any) => event.id === "message:" + rejected));
      for(let i=0;i<3;i++){
        const feed=await call("/notifications",tokens[i]);assert.equal(feed.status,200);
        assert.equal(feed.data.events.some((e:any)=>e.id==="message:"+id),i===1);
      }
      const entries = await call("/chat/summaries", tokens[1]);
      assert.equal(entries.status, 200);
      assert.equal(entries.data.unread, 1);
      assert.equal(entries.data.conversations[0].preview, body.content);
      assert.deepEqual((await call("/chat/summaries", tokens[2])).data, { unread: 0, conversations: [] });
      const noticeId = "message:" + id;
      const update = (actor: number, action: string) =>
        call("/notifications/state", tokens[actor], { ids: [noticeId], action }, "PATCH");
      assert.equal((await update(0, "read")).status, 404);
      assert.equal((await update(1, "read")).status, 204);
      const notice = async () => (await call("/notifications", tokens[1])).data.events.find((event: any) => event.id === noticeId);
      assert.equal((await notice()).read, true);
      const unreadChats = async () => (await call("/chat/summaries", tokens[1])).data.unread;
      assert.equal(await unreadChats(), 0);
      assert.equal((await db.message.findUniqueOrThrow({ where: { id } })).seenAt, null);
      assert.equal((await update(1, "unread")).status, 204);
      assert.equal((await notice()).read, false);
      assert.equal(await unreadChats(), 1);
      assert.equal((await notice()).floatingChat, true);
      const secondId = randomUUID();
      assert.equal((await call("/chat/send", tokens[0], { ...body, content: "Later synthetic message", submissionId: secondId })).status, 201);
      assert.deepEqual((await Promise.all([update(1, "dismiss"), update(1, "dismiss")])).map(result => result.status), [204, 204]);
      assert.equal(await notice(), undefined);
      assert.equal((await update(1, "unread")).status, 204);
      assert.equal(await notice(), undefined);
      assert.equal(await unreadChats(), 1);
      assert.equal(await db.message.count({ where: { id } }), 1);
      assert.ok((await call("/notifications", tokens[1])).data.events.some((event: any) => event.id === "message:" + secondId));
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
      const notices = async () => (await call("/notifications", tokens[1])).data.events;
      const readStatuses = async () => {
        const list = await notices();
        return ids.map(id => list.find((event: any) => event.id === "message:" + id)?.read);
      };
      const unread = () => call("/notifications/state", tokens[1], { ids: ["message:" + ids[0]], action: "unread" }, "PATCH");
      assert.deepEqual(await readStatuses(), [false, false, false]);
      assert.equal((await unread()).status, 204);
      assert.deepEqual(await Promise.all([status(true), status(false), status(true)]), [204, 204, 204]);
      const seen = await read();
      assert.deepEqual(seen.map(message => !!message.seenAt), [true, true, false]);
      for (let i = 0; i < 2; i++) {
        assert.deepEqual(seen[i].deliveredAt, delivered[i].deliveredAt);
        assert.ok(seen[i].seenAt! >= seen[i].deliveredAt!);
      }
      assert.equal(await status(false), 204);
      assert.deepEqual(await read(), seen);
      assert.deepEqual(await readStatuses(), [true, true, false]);
      assert.equal((await unread()).status, 204);
      assert.equal(await status(true), 204);
      assert.deepEqual(await readStatuses(), [false, true, false]);
    });
    await t.test("a new message with the anchor timestamp is not marked seen by an earlier acknowledgement", async () => {
      const stamp = new Date(Date.UTC(2026, 0, 2));
      const incoming = { swapId: swap.id, senderId: users[0].id, receiverId: users[1].id,
        createdAt: stamp, content: "Synthetic messages sharing a timestamp" };
      const anchor = await db.message.create({ data: { ...incoming, id: "same-time-z-" + randomUUID() } });
      const other = await db.message.create({ data: { ...incoming, id: "same-time-a-" + randomUUID() } });
      const response = await call("/chat/conversation/" + users[0].id + "/receipt", tokens[1],
        { swapId: swap.id, throughMessageId: anchor.id, seen: true, coincidentMessageIds: [] });
      assert.equal(response.status, 204);
      const events = (await call("/notifications", tokens[1])).data.events;
      assert.equal(events.find((event: any) => event.id === "message:" + anchor.id)?.read, true);
      assert.equal(events.find((event: any) => event.id === "message:" + other.id)?.read, false);
      assert.equal((await call("/chat/conversation/" + users[0].id + "/receipt", tokens[1],
        { swapId: swap.id, throughMessageId: anchor.id, seen: true, coincidentMessageIds: [other.id] })).status, 204);
      const refreshed = (await call("/notifications", tokens[1])).data.events;
      assert.equal(refreshed.find((event: any) => event.id === "message:" + other.id)?.read, true);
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
      const blocked = await call("/swaps/cancel/swap/" + swap.id, tokens[0], undefined, "DELETE");
      assert.equal(blocked.status, 409);
      const unfinished = await db.swap.create({ data: {
        requesterId: users[0].id, receiverId: users[1].id, offeredSkillId: skill.id, wantedSkillId: skill.id,
        status: "CONFIRMED", integrityVerified: true, sessions: 3, requesterApprovedAt: new Date(), receiverApprovedAt: new Date(),
      } });
      for (const sessionNumber of [1, 2]) {
        for (const token of [tokens[0], tokens[1]]) {
          assert.equal((await call("/swaps/" + unfinished.id + "/log-session", token, { sessionNumber, completedNow: true })).status, 200);
        }
      }
      assert.equal((await call("/chat/send", tokens[0], {
        swapId: unfinished.id, receiverId: users[1].id, content: "Synthetic message before cancellation", submissionId: randomUUID(),
      })).status, 201);
      const path = "/swaps/cancel/swap/" + unfinished.id;
      const cancellation = async (token: string) => {
        const feed = await call("/notifications", token);
        assert.equal(feed.status, 200);
        return feed.data.events.filter((event: any) => event.id === "cancelled:" + unfinished.id);
      };
      assert.equal((await call(path, tokens[2], undefined, "DELETE")).status, 403);
      assert.deepEqual(await cancellation(tokens[1]), []);
      const results = await Promise.all([0, 0, 0].map(i => call(path, tokens[i], undefined, "DELETE")));
      assert.deepEqual(results.map(result => result.status), [200, 200, 200]);
      const saved = await db.swap.findUniqueOrThrow({ where: { id: unfinished.id } });
      assert.equal(saved.cancelledById, users[0].id);
      assert.equal(saved.status, "CANCELLED");
      assert.equal(saved.requesterSessions, 2);
      assert.equal(saved.receiverSessions, 2);
      const notice = await cancellation(tokens[1]);
      assert.equal(notice.length, 1);
      assert.equal(notice[0].at, saved.cancelledAt?.toISOString());
      assert.equal(notice[0].href, "/swap-details/" + unfinished.id);
      assert.equal((await call(path, tokens[1], undefined, "DELETE")).status, 200);
      assert.deepEqual(await cancellation(tokens[1]), notice);
      assert.deepEqual(await cancellation(tokens[0]), []);
      assert.deepEqual(await cancellation(tokens[2]), []);
      const history = "/chat/conversation/" + users[0].id + "?swapId=" + unfinished.id;
      const opened = await call(history, tokens[1]);
      assert.equal(opened.status, 200);
      assert.ok(opened.data.length > 0 && opened.data.every((entry: any) => entry.swapId === unfinished.id));
      assert.equal((await call(history, tokens[2])).status, 403);
      assert.equal((await call("/chat/send", tokens[0], {
        swapId: unfinished.id, receiverId: users[1].id, content: "Late message", submissionId: randomUUID(),
      })).status, 409);
    });
    await t.test("accepted partners can negotiate in Chat, propose one current version, and approve it independently", async () => {
      const pending = await db.swap.create({ data: {
        requesterId: users[0].id, receiverId: users[1].id, offeredSkillId: skill.id, wantedSkillId: skill.id,
        status: "PENDING_AGREEMENT", integrityVerified: true, sessions: 2, requesterApprovedAt: new Date(),
      } });
      const proposal = "/swaps/" + pending.id + "/session-proposal";
      const agreement = "/swaps/" + pending.id + "/agreement";
      assert.equal((await call("/chat/send", tokens[0], {
        swapId: pending.id, receiverId: users[1].id, content: "Synthetic negotiation message", submissionId: randomUUID(),
      })).status, 201);
      assert.equal((await call(proposal, tokens[2], { sessions: 3, agreementVersion: 1 })).status, 403);
      const proposals = await Promise.all([3, 4].map((sessions, i) => call(proposal, tokens[i], { sessions, agreementVersion: 1 })));
      assert.deepEqual(proposals.map(result => result.status).sort(), [200, 409]);
      const winner = proposals.findIndex(result => result.status === 200);
      const loser = 1 - winner;
      const latest = proposals[winner].data.swap;
      assert.equal(latest.sessionProposedById, users[winner].id);
      assert.equal(latest.agreementVersion, 2);
      assert.deepEqual([latest.requesterApprovedAt, latest.receiverApprovedAt], [null, null]);
      for (const viewer of [0, 1, 2]) {
        const feed = await call("/notifications", tokens[viewer]);
        assert.equal(feed.data.events.some((event: any) => event.id === "proposal:" + pending.id + ":2"), viewer === loser);
      }
      const terms = { sessions: latest.sessions, agreementVersion: 2, agreedToTerms: true };
      assert.equal((await call(agreement, tokens[loser], { ...terms, agreementVersion: 1 })).status, 409);
      assert.equal((await call(agreement, tokens[loser], { ...terms, sessions: 30 })).status, 409);
      const results = await Promise.all([0, 1].map(i => call(agreement, tokens[i], terms)));
      assert.deepEqual(results.map(result => result.data.swap.status).sort(), ["CONFIRMED", "PENDING_AGREEMENT"]);
      const final = await db.swap.findUniqueOrThrow({ where: { id: pending.id } });
      assert.equal(final.sessions, latest.sessions);
      assert.equal(final.agreementVersion, 2);
      assert.ok(final.requesterApprovedAt && final.receiverApprovedAt);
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
