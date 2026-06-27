import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { finalizeInvoice } from "@/lib/services/invoices";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.invoiceManage);
    const invoice = await finalizeInvoice((await context.params).id, session.userId);
    return NextResponse.json({ ok: true, invoiceNumber: invoice.invoiceNumber });
  } catch (error) {
    return apiError(error);
  }
}
