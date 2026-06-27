import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { hasPermission, type PermissionKey } from "@/lib/permissions";

const COOKIE_NAME = "anjali_session";
const SESSION_HOURS = 12;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const requestHeaders = await headers();
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1_000);
  await db.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
      ipAddress: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim(),
      userAgent: requestHeaders.get("user-agent"),
    },
  });
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  store.delete(COOKIE_NAME);
}

export async function getSession() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  return db.session.findFirst({
    where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() }, user: { active: true } },
    include: { user: { include: { role: true } } },
  });
}

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export async function requirePermission(permission: PermissionKey) {
  const session = await getSession();
  if (!session) throw new Error("UNAUTHORIZED");
  if (!hasPermission(session.user.role.name, permission)) throw new Error("FORBIDDEN");
  return session;
}

export async function requirePagePermission(permission: PermissionKey) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session.user.role.name, permission)) redirect("/dashboard?access=denied");
  return session;
}

export async function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const expected = process.env.APP_URL ?? "http://localhost:3000";
  if (origin && origin !== expected) throw new Error("INVALID_ORIGIN");
}

const attempts = new Map<string, { count: number; resetsAt: number }>();

export function consumeLoginAttempt(key: string) {
  const now = Date.now();
  const current = attempts.get(key);
  if (!current || current.resetsAt < now) {
    attempts.set(key, { count: 1, resetsAt: now + 15 * 60_000 });
    return true;
  }
  if (current.count >= 8) return false;
  current.count += 1;
  return true;
}
