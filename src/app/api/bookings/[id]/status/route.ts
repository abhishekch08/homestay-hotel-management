import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { checkIn, checkOut } from "@/lib/services/bookings";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.bookingManage);
    const { id } = await context.params;
    const { action } = await request.json();
    const result = action === "CHECK_IN" ? await checkIn(id, session.userId) : action === "CHECK_OUT" ? await checkOut(id, session.userId) : null;
    if (!result) throw new Error("Unsupported booking action.");
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return apiError(error);
  }
}
