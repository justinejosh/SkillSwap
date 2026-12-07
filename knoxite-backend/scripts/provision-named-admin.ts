// Deliberately limited to an independently owned local rehearsal fixture.
import { PrismaClient } from "@prisma/client";
import { provisionNamedAdministrator } from "../services/adminRecovery";
import { requireOwnedFixtureDatabase } from "../tests/integration/fixtureDatabase";

async function run() {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error("Private stdin required");
  const url = requireOwnedFixtureDatabase();
  let privateInput = "";
  for await (const chunk of process.stdin.setEncoding("utf8")) {
    privateInput += chunk;
    if (privateInput.length > 4096) throw new Error("Private input invalid");
  }
  const input = JSON.parse(privateInput);
  if (!input || typeof input.loginId !== "string" || typeof input.recoveryEmail !== "string" ||
      typeof input.initialPassword !== "string") throw new Error("Private input invalid");
  const db = new PrismaClient({ datasources: { db: { url } }, log: [] });
  try {
    const result = await provisionNamedAdministrator(db, input);
    process.stdout.write(result.created ? "Named administrator created in disposable fixture.\n" : "Existing named administrator preserved.\n");
  } finally { await db.$disconnect(); }
}

if (require.main === module) void run().catch(() => {
  process.stderr.write("Provisioning refused. Check the owned fixture, contact table, and private input.\n");
  process.exitCode = 1;
});
