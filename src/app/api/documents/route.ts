import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { signedDocumentToken, storePrivateFile } from "@/lib/storage";

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.documentManage);
    const form = await request.formData();
    const file = form.get("file");
    const guestId = String(form.get("guestId") ?? "");
    const reservationId = String(form.get("reservationId") ?? "") || null;
    const type = String(form.get("type") ?? "OTHER");
    if (!(file instanceof File) || !guestId) throw new Error("Choose a guest and document.");
    const stored = await storePrivateFile(file);
    const document = await db.guestDocument.create({ data: { guestId, reservationId, type, uploadedBy: session.userId, scanStatus: "PENDING_PROVIDER", ...stored } });
    await db.auditLog.create({ data: { actorId: session.userId, action: "UPLOAD", entityType: "GuestDocument", entityId: document.id, after: { type, mimeType: stored.mimeType, sizeBytes: stored.sizeBytes } } });
    const expiresAt = Date.now() + 5 * 60_000;
    return NextResponse.json({ ok: true, id: document.id, previewUrl: `/api/documents/${document.id}/download?token=${signedDocumentToken(document.id, expiresAt)}` });
  } catch (error) {
    return apiError(error);
  }
}
