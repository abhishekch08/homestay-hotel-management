import { PrismaClient } from "@/generated/prisma/client";
import { PrismaNodeSqliteAdapter } from "@/lib/node-sqlite-adapter";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const configuredUrl = process.env.DATABASE_URL ?? "file:./dev.db";
  const adapter = new PrismaNodeSqliteAdapter(configuredUrl === "file:./dev.db" ? "file:./prisma/dev.db" : configuredUrl);
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
