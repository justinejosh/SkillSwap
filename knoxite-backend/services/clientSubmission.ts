import { Prisma } from "@prisma/client";
import { HttpError } from "../lib/http";

export function clientSubmissionId(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value))
    throw new HttpError(422, "Invalid submission identifier.");
  return value;
}

export async function createOnce<T>(id: string | undefined, create: () => Promise<T>, matchingRecord: (id: string) => Promise<T | null>) {
  try {
    return await create();
  } catch (error) {
    if (!id || !(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    const record = await matchingRecord(id);
    if (!record) throw new HttpError(409, "This submission could not be retried. Edit the draft and try again.");
    return record;
  }
}
