import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { createDraftInvoice } from "@/lib/services/invoices";

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.invoiceManage);
    const { reservationId, addOns = [] } = await request.json();
    const invoice = await createDraftInvoice(reservationId, session.userId, addOns);
    return NextResponse.json({ ok: true, id: invoice.id }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
