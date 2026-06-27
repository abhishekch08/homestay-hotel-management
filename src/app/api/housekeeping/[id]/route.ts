import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.housekeepingManage);
    const { status } = await request.json();
    if (!new Set(["CLEANING_REQUIRED", "CLEANING_IN_PROGRESS", "INSPECTION_PENDING", "READY"]).has(status)) throw new Error("Invalid housekeeping status.");
    const task = await db.housekeepingTask.update({ where: { id: (await context.params).id }, data: { status, startedAt: status === "CLEANING_IN_PROGRESS" ? new Date() : undefined, completedAt: status === "READY" ? new Date() : undefined } });
    await db.room.update({ where: { id: task.roomId }, data: { status, version: { increment: 1 } } });
    await db.auditLog.create({ data: { actorId: session.userId, action: "STATUS_CHANGE", entityType: "HousekeepingTask", entityId: task.id, after: { status } } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
