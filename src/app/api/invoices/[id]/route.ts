import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { updateDraftInvoice } from "@/lib/services/invoices";
import { invoiceUpdateSchema } from "@/lib/validation";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.invoiceManage);
    const input = invoiceUpdateSchema.parse(await request.json());
    const invoice = await updateDraftInvoice((await context.params).id, session.userId, input);
    return NextResponse.json({ ok: true, id: invoice.id, grandTotalMinor: invoice.grandTotalMinor });
  } catch (error) {
    return apiError(error);
  }
}
