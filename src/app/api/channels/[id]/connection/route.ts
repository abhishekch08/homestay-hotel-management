import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { decryptConnectorConfig, encryptConnectorConfig } from "@/lib/secret-box";
import type { IcalConnectionConfig } from "@/lib/services/channels";

const connectionSchema = z.object({ roomId: z.string().uuid(), feedUrl: z.string().url().refine((value) => value.startsWith("https://"), "Feed URL must use HTTPS.") });
const roomSchema = z.object({ roomId: z.string().uuid() });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.channelManage);
    const channelId = (await context.params).id;
    const input = connectionSchema.parse(await request.json());
    const channel = await db.channel.findUniqueOrThrow({ where: { id: channelId }, include: { connections: true } });
    if (channel.integrationMode !== "ICAL_ONLY") throw new Error(`${channel.name} is not available as a direct iCal connection.`);
    await db.room.findFirstOrThrow({ where: { id: input.roomId, propertyId: channel.propertyId, deletedAt: null } });
    let target = channel.connections.find((connection) => {
      if (!connection.configEncrypted) return false;
      try { return decryptConnectorConfig<IcalConnectionConfig>(connection.configEncrypted).roomId === input.roomId; } catch { return false; }
    });
    target ??= channel.connections.find((connection) => !connection.configEncrypted);
    const configEncrypted = encryptConnectorConfig({ roomId: input.roomId, feedUrl: input.feedUrl });
    const connection = target
      ? await db.channelConnection.update({ where: { id: target.id }, data: { configEncrypted, status: "CONFIGURED", lastError: null } })
      : await db.channelConnection.create({ data: { channelId, configEncrypted, status: "CONFIGURED" } });
    await db.auditLog.create({ data: { actorId: session.userId, action: "CONNECT", entityType: "ChannelConnection", entityId: connection.id, after: { channel: channel.slug, roomId: input.roomId } } });
    return NextResponse.json({ ok: true, id: connection.id });
  } catch (error) { return apiError(error); }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.channelManage);
    const channelId = (await context.params).id;
    const input = roomSchema.parse(await request.json());
    const connections = await db.channelConnection.findMany({ where: { channelId } });
    const matches = connections.filter((connection) => {
      if (!connection.configEncrypted) return false;
      try { return decryptConnectorConfig<IcalConnectionConfig>(connection.configEncrypted).roomId === input.roomId; } catch { return false; }
    });
    await db.channelConnection.deleteMany({ where: { id: { in: matches.map((connection) => connection.id) } } });
    await db.auditLog.create({ data: { actorId: session.userId, action: "DISCONNECT", entityType: "Channel", entityId: channelId, after: { roomId: input.roomId } } });
    return NextResponse.json({ ok: true });
  } catch (error) { return apiError(error); }
}
