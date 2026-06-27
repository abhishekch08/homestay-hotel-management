import { requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { buildInvoicePdf } from "@/lib/services/invoices";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(PERMISSIONS.invoiceManage);
    const bytes = await buildInvoicePdf((await context.params).id);
    return new Response(Buffer.from(bytes), { headers: { "content-type": "application/pdf", "content-disposition": "inline; filename=invoice.pdf", "cache-control": "private, no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
