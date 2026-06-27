import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.settingsManage);
    const { active, name, status } = await request.json();
    const id = (await context.params).id;
    const before = await db.room.findUniqueOrThrow({ where: { id } });
    const room = await db.room.update({ where: { id }, data: { active, name, status: active === false ? "TEMPORARILY_INACTIVE" : status, version: { increment: 1 } } });
    await db.auditLog.create({ data: { actorId: session.userId, action: active === false ? "DEACTIVATE" : "UPDATE", entityType: "Room", entityId: id, before: { active: before.active, name: before.name, status: before.status }, after: { active: room.active, name: room.name, status: room.status } } });
    return NextResponse.json({ ok: true, room });
  } catch (error) {
    return apiError(error);
  }
}
