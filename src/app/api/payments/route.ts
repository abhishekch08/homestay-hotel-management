import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { paymentSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.paymentManage);
    const input = paymentSchema.parse(await request.json());
    const payment = await db.$transaction(async (tx) => {
      const prior = await tx.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (prior) return prior;
      const booking = await tx.reservation.findUniqueOrThrow({ where: { id: input.reservationId } });
      const created = await tx.payment.create({ data: { ...input, invoiceId: input.invoiceId || null, reference: input.reference || null, notes: input.notes || null, collectedBy: session.userId } });
      const paid = await tx.payment.aggregate({ where: { reservationId: booking.id }, _sum: { amountMinor: true } });
      const paidMinor = paid._sum.amountMinor ?? 0;
      await tx.reservation.update({ where: { id: booking.id }, data: { paymentStatus: paidMinor >= booking.totalMinor ? "PAID" : "PARTIALLY_PAID", updatedBy: session.userId, version: { increment: 1 } } });
      if (input.invoiceId) await tx.invoice.update({ where: { id: input.invoiceId }, data: { amountPaidMinor: { increment: input.amountMinor }, status: paidMinor >= booking.totalMinor ? "PAID" : "PARTIALLY_PAID", version: { increment: 1 } } });
      await tx.auditLog.create({ data: { actorId: session.userId, action: "CREATE", entityType: "Payment", entityId: created.id, after: { amountMinor: created.amountMinor, method: created.method } } });
      return created;
    });
    return NextResponse.json({ ok: true, id: payment.id }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
