import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { catalogItemSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.invoiceManage);
    const input = catalogItemSchema.parse(await request.json());
    const property = await db.property.findFirstOrThrow();
    const item = await db.chargeCatalogItem.upsert({
      where: { propertyId_name: { propertyId: property.id, name: input.name } },
      update: input,
      create: { propertyId: property.id, ...input },
    });
    await db.auditLog.create({ data: { actorId: session.userId, action: "UPSERT", entityType: "ChargeCatalogItem", entityId: item.id, after: { name: item.name, priceMinor: item.priceMinor } } });
    return NextResponse.json({ ok: true, id: item.id }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
