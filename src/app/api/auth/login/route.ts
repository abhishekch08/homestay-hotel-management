import { compare } from "bcryptjs";
import { NextResponse } from "next/server";
import { assertSameOrigin, consumeLoginAttempt, createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { loginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    if (!consumeLoginAttempt(forwarded)) return NextResponse.json({ error: "Too many sign-in attempts. Try again in 15 minutes." }, { status: 429 });
    const input = loginSchema.parse(await request.json());
    const user = await db.user.findUnique({ where: { email: input.email }, include: { role: true } });
    const success = Boolean(user?.active && (await compare(input.password, user.passwordHash)));
    await db.loginActivity.create({ data: { userId: user?.id, email: input.email, success, ipAddress: forwarded, userAgent: request.headers.get("user-agent") } });
    if (!success || !user) return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await createSession(user.id);
    return NextResponse.json({ ok: true, role: user.role.name });
  } catch (error) {
    return apiError(error);
  }
}
