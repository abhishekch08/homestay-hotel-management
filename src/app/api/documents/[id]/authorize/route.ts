import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { signedDocumentToken } from "@/lib/storage";
export async function POST(request:Request,context:{params:Promise<{id:string}>}){try{await assertSameOrigin(request);await requirePermission(PERMISSIONS.documentView);const{id}=await context.params;await db.guestDocument.findFirstOrThrow({where:{id,deletedAt:null}});const expiresAt=Date.now()+5*60_000;return NextResponse.json({url:`/api/documents/${id}/download?token=${signedDocumentToken(id,expiresAt)}`})}catch(error){return apiError(error)}}
