import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { createDraftInvoice } from "@/lib/services/invoices";
import { invoiceCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.invoiceManage);
    const input = invoiceCreateSchema.parse(await request.json());
    const invoice = await createDraftInvoice(input.reservationId, session.userId, input);
    return NextResponse.json({ ok: true, id: invoice.id }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
