import { Prisma, PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import { isAdminAlias, isAdminLoginId, namedAdministrators } from "../lib/adminLogin";
import { HttpError } from "../lib/http";
import { password } from "../lib/passwordPolicy";

type Contact = { email: string; verifiedAt: Date | null };

export async function adminRecoveryContact(db: Prisma.TransactionClient, userId: string) {
  const [contact] = await db.$queryRaw<Contact[]>`
    SELECT email, verifiedAt FROM AdminRecoveryContact WHERE userId = ${userId}
  `;
  return contact && !isAdminAlias(contact.email) ? contact : undefined;
}

// Operator-only entry point. Nothing imports this function from a route.
export async function provisionNamedAdministrator(db: PrismaClient, input: {
  loginId: string; recoveryEmail: string; initialPassword: string;
}) {
  const loginId = input.loginId.trim().toLowerCase();
  const recoveryEmail = input.recoveryEmail.trim().toLowerCase();
  if (!isAdminLoginId(loginId)) throw new HttpError(422, "Choose an approved administrator login ID.");
  if (isAdminAlias(recoveryEmail) || recoveryEmail.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail))
    throw new HttpError(422, "Supply a deliverable recovery address.");
  const initialPassword = password(input.initialPassword);
  const passwordHash = await bcrypt.hash(initialPassword, 12);
  return db.$transaction(async tx => {
    const accounts = await tx.$queryRaw<{ id: string; email: string; role: string; passwordHash: string | null }[]>`
      SELECT id, email, role, passwordHash FROM User
      WHERE email IN (${Prisma.join(Object.keys(namedAdministrators))})
      ORDER BY email FOR UPDATE
    `;
    const previous = accounts.find(account => account.email.toLowerCase() === loginId);
    if (previous) {
      const contact = previous.role === "ADMIN" && previous.email === loginId && await adminRecoveryContact(tx, previous.id);
      if (contact && contact.email === recoveryEmail) return { id: previous.id, created: false };
      throw new HttpError(409, "The administrator login ID is already occupied.");
    }
    for (const account of accounts)
      if (account.passwordHash && await bcrypt.compare(initialPassword, account.passwordHash))
        throw new HttpError(422, "Each named administrator needs a different password.");
    const user = await tx.user.create({ data: {
      name: namedAdministrators[loginId], email: loginId, passwordHash, role: "ADMIN",
    }, select: { id: true } });
    await tx.$executeRaw`INSERT INTO AdminRecoveryContact (userId, email) VALUES (${user.id}, ${recoveryEmail})`;
    return { id: user.id, created: true };
  }, { isolationLevel: "Serializable", timeout: 15000 });
}
