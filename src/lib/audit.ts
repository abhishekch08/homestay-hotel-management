import { headers } from "next/headers";
import { db } from "@/lib/db";

export async function audit(input: {
  actorId?: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  sessionId?: string;
}) {
  const requestHeaders = await headers();
  return db.auditLog.create({
    data: {
      ...input,
      before: input.before as never,
      after: input.after as never,
      ipAddress: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim(),
    },
  });
}
