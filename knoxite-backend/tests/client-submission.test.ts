import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { clientSubmissionId, createOnce } from "../services/clientSubmission";

test("a repeated client submission returns only the already committed matching record", async () => {
  const id = clientSubmissionId("ae89d408-e620-4c85-83cd-5ed6b847980f")!;
  const existing = { id, content: "One committed message" };
  const duplicate = async () => { throw new Prisma.PrismaClientKnownRequestError("Duplicate", { code: "P2002", clientVersion: "fixture" }); };
  assert.deepEqual(await createOnce(id, duplicate, async () => existing), existing);
  await assert.rejects(() => createOnce(id, duplicate, async () => null), { status: 409 });
  await assert.rejects(() => createOnce(undefined, duplicate, async () => existing), { code: "P2002" });
  assert.throws(() => clientSubmissionId("unbounded-text"), { status: 422 });
});
