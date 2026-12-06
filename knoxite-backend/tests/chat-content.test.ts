import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { chatModerationVocabulary, validateChatContent } from "../services/chatContent";
import { chatRouter } from "../routes/chat";
import { errorHandler } from "../lib/http";

test("chat content rejects blank, oversized and clear abusive messages", () => {
  for (const input of ["", " \n ", "a".repeat(4001), "You are an idiot.", "Ang bobo mo!", "puta\u200Bngina mo"])
    assert.throws(() => validateChatContent(input), { status: 422 });
});

test("chat content keeps legitimate words, technical URLs, spacing and line breaks intact", () => {
  for (const input of ["  Class assignment\nParse an associative array.  ", "https://example.org/docs/fuck", "example.com/gago", "a".repeat(4000)])
    assert.equal(validateChatContent(input), input);
});

test("distinctive vulgar roots are blocked when embedded or commonly obfuscated", () => {
  for (const input of ["prefixFUCKsuffix", "prefixPUTANGINAsuffix", "pre-t.4.ng!na-post", "abcF**Kdef", "f u c k",
    "preF***Kpost", "preＦＵＣＫpost", "prepuTA\u2060nginasuffix", "prefixG4G0suffix", "g.a.g.o", "buwisitnaman"])
    assert.throws(() => validateChatContent(input), { status: 422, message: "Please revise your message to remove abusive or vulgar language." });
  for (const input of ["class assessment assignment assistant", "Fukuoka class", "Gagawa at gagamit ako ng bagong assessment.",
    "May pag-agos ng tubig.", "Gagaku music", "See https://example.org/docs/fuck for technical context."])
    assert.equal(validateChatContent(input), input);
});

test("Filipino, English and mixed-language abuse is bounded and normalizes common evasions", () => {
  const blocked = ["bobo", "bobong", "obob", "tanga", "tangang", "tang4", "gago", "gaga", "gagong", "g4g0",
    "ulol", "inutil", "puta", "putangina", "putang ina", "tangina", "tanginamo", "pakshet", "pucha",
    "punyeta", "leche", "kupal", "tarantado", "titi", "tite", "t*te", "burat", "kantot",
    "that was b.o.b.o!", "You're so t a n g 4", "sobraaangbooboo", "BO\u200bBO", "ＴＩＴＥ", "ＢＵＲＡＴ", "sh1t", "you are a bitch"];
  for (const message of blocked) assert.throws(() => validateChatContent(message), { status: 422 }, message);
  for (const message of ["Gagawa at gagamit ako ng bagong assignment.", "Class assessment assistant",
    "Leche flan at dulce de leche", "ang pagputak ng manok", "Titingnan ko ang output", "titiisin ko muna",
    "archeological excavation and constitution", "https://example.org/terms/puta"])
    assert.equal(validateChatContent(message), message);
});

test("a direct chat POST rejects embedded abuse before it reaches storage", async () => {
  const messages: string[] = [];
  const db = {
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => run(db),
    $queryRaw: async () => [{ id: "swap" }],
    swap: { findUnique: async () => ({ id: "swap", requesterId: "sender", receiverId: "receiver", status: "CONFIRMED", integrityVerified: true }) },
    message: { create: async ({ data }: { data: { content: string } }) => { messages.push(data.content); return data; } },
  };
  const app = express();
  app.use(express.json(), (req, _res, next) => { req.userId = "sender"; next(); });
  app.use("/chat", chatRouter(db as any));
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/chat/send`;
    const send = (content: string) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ swapId: "swap", receiverId: "receiver", content }) });
    const rejected = await send("prefixPUTANGINAsuffix");
    assert.equal(rejected.status, 422);
    assert.deepEqual(await rejected.json(), { error: "Please revise your message to remove abusive or vulgar language." });
    assert.deepEqual(messages, []);
    const legitimate = "Gagawa ako ng class assessment at assignment.";
    assert.equal((await send(legitimate)).status, 201);
    assert.deepEqual(messages, [legitimate]);
  } finally { server.close(); await once(server, "close"); }
});

test("curated chat rules cover every entry and common obfuscation without blocking academic examples", () => {
  const blocked = [
    "TANGA",
    "BOBO",
    "TARANTADO",
    "KANTUTAN",
    "PUTANGINAMO",
    "8080",
    "b0b0",
    "b.o.b.o",
    "t4ng4",
    "t@ng@",
    "t a n g a",
    "g4g0",
    "g@g0",
    "9a6o",
    "put4ng1n4",
    "t4r4nt4d0",
    "ul0l",
    "kup4l",
    "k*pal",
    "k4nt0t",
    "t1t3",
    "t*te",
    "gunggong",
    "let se",
    "bоbо",
    "ｂо​ｂＯ",
    "taaangaaa",
    "sobrangbobo",
    "You're a weirdo",
    "ang pangit mo",
    "sex tayo",
    "send me nudes",
    "fuck",
    "mamatay ka",
  ];
  const allowed = [
    "WEIRDO",
    "PANGIT",
    "SEX",
    "Pangit ang output pero gagawa at gagamit ako ng bagong template.",
    "Sex-linked inheritance and sexual reproduction are biology topics.",
    "Class assignment: use port 8080 or set PORT=8080.",
    "The model predicts 8080 samples.",
    "Compute 8080 + 7 in Python.",
    "Try https://example.org/docs/kantutan for the URL exercise.",
    "Leche flan and dulce de leche",
    "Taglish po: may gagawin akong assessment at assignment.",
    "Weirdo is the title of the story.",
  ];
  for (const input of [...Object.values(chatModerationVocabulary).flat(), ...blocked]) {
    assert.throws(() => validateChatContent(input.toUpperCase()), { status: 422 }, input);
  }
  for (const input of allowed) assert.equal(validateChatContent(input), input);
  assert.throws(() => validateChatContent("x".repeat(3990) + " b.o.b.o"), { status: 422 });
});
