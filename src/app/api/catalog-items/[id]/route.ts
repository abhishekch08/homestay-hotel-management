import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { catalogItemSchema } from "@/lib/validation";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.invoiceManage);
    const input = catalogItemSchema.parse(await request.json());
    const item = await db.chargeCatalogItem.update({ where: { id: (await context.params).id }, data: input });
    await db.auditLog.create({ data: { actorId: session.userId, action: "UPDATE", entityType: "ChargeCatalogItem", entityId: item.id, after: { name: item.name, priceMinor: item.priceMinor, active: item.active } } });
    return NextResponse.json({ ok: true, id: item.id });
  } catch (error) {
    return apiError(error);
  }
}
