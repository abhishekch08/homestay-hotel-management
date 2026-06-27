import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { readPrivateFile, verifyDocumentToken } from "@/lib/storage";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission(PERMISSIONS.documentView);
    const { id } = await context.params;
    const token = new URL(request.url).searchParams.get("token");
    if (!token || !verifyDocumentToken(id, token)) throw new Error("This secure document link has expired.");
    const document = await db.guestDocument.findFirstOrThrow({ where: { id, deletedAt: null } });
    const bytes = await readPrivateFile(document.storageKey);
    await db.auditLog.create({ data: { actorId: session.userId, action: "VIEW", entityType: "GuestDocument", entityId: id } });
    return new Response(bytes, { headers: { "content-type": document.mimeType, "content-disposition": `inline; filename="document.${document.mimeType.split("/")[1] ?? "bin"}"`, "cache-control": "private, no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
