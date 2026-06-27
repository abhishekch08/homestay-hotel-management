import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { expenseSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.expenseManage);
    const input = expenseSchema.parse(await request.json());
    const property = await db.property.findFirstOrThrow();
    const expense = await db.expense.upsert({
      where: { idempotencyKey: input.idempotencyKey },
      update: {},
      create: { propertyId: property.id, categoryId: input.categoryId, vendorId: input.vendorId || null, date: input.date, description: input.description, amountBeforeTaxMinor: input.amountBeforeTaxMinor, taxMinor: input.taxMinor, totalMinor: input.amountBeforeTaxMinor + input.taxMinor, paymentMethod: input.paymentMethod, recurring: input.recurring, notes: input.notes, createdBy: session.userId, idempotencyKey: input.idempotencyKey },
    });
    await db.auditLog.create({ data: { actorId: session.userId, action: "CREATE", entityType: "Expense", entityId: expense.id, after: { totalMinor: expense.totalMinor, description: expense.description } } });
    return NextResponse.json({ ok: true, id: expense.id }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
