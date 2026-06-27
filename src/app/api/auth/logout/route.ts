import { NextResponse } from "next/server";
import { assertSameOrigin, destroySession } from "@/lib/auth";
import { apiError } from "@/lib/http";

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
    await destroySession();
    return NextResponse.redirect(new URL("/login", request.url), 303);
  } catch (error) {
    return apiError(error);
  }
}
