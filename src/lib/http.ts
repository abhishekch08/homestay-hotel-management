import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function apiError(error: unknown) {
  console.error(error instanceof Error ? error.message : "Unexpected request error");
  if (error instanceof ZodError) return NextResponse.json({ error: "Please correct the highlighted fields.", fields: error.flatten().fieldErrors }, { status: 400 });
  const message = error instanceof Error ? error.message : "Something went wrong.";
  const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : message.includes("conflict") || message.includes("blocked") ? 409 : 400;
  const safe = new Set(["UNAUTHORIZED", "FORBIDDEN", "INVALID_ORIGIN"]).has(message) ? (status === 401 ? "Please sign in." : "You do not have permission for this action.") : message;
  return NextResponse.json({ error: safe }, { status });
}
