import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { runChannelSync } from "@/lib/services/channels";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.channelManage);
    const result = await runChannelSync((await context.params).id, session.userId);
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return apiError(error);
  }
}
