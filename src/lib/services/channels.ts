import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { db } from "@/lib/db";
import { decryptConnectorConfig } from "@/lib/secret-box";

export type IcalConnectionConfig = { feedUrl: string; roomId: string };
type ExternalReservationInput = { externalId: string; checkIn: Date; checkOut: Date; summary?: string };

function privateAddress(address: string) {
  if (address === "::1" || address === "0:0:0:0:0:0:0:1") return true;
  const normalized = address.toLowerCase();
  if (normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe80:")) return true;
  const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1];
  const ipv4 = mapped ?? (isIP(address) === 4 ? address : null);
  if (!ipv4) return false;
  const [a, b] = ipv4.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

async function assertPublicHttpsUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:") throw new Error("Calendar feeds must use HTTPS.");
  if (url.username || url.password) throw new Error("Calendar URLs cannot contain embedded usernames or passwords.");
  if (url.hostname === "localhost" || privateAddress(url.hostname)) throw new Error("Local or private-network feed URLs are not allowed.");
  const addresses = await lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some(({ address }) => privateAddress(address))) throw new Error("The calendar feed must resolve to a public internet address.");
  return url;
}

async function fetchCalendar(feedUrl: string) {
  let current = await assertPublicHttpsUrl(feedUrl);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const response = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(12_000), headers: { "user-agent": "AnjalisHomestayCalendar/1.0" } });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("The calendar provider returned an invalid redirect.");
      current = await assertPublicHttpsUrl(new URL(location, current).toString());
      continue;
    }
    if (!response.ok) throw new Error(`Calendar provider returned HTTP ${response.status}.`);
    const declaredSize = Number(response.headers.get("content-length") ?? 0);
    if (declaredSize > 2_000_000) throw new Error("Calendar feed is larger than 2 MB.");
    const payload = await response.text();
    if (payload.length > 2_000_000) throw new Error("Calendar feed is larger than 2 MB.");
    if (!payload.includes("BEGIN:VCALENDAR")) throw new Error("The linked URL did not return an iCal calendar.");
    return payload;
  }
  throw new Error("The calendar feed redirected too many times.");
}

export function parseIcal(payload: string): ExternalReservationInput[] {
  if (!payload.includes("BEGIN:VCALENDAR")) throw new Error("Invalid iCal feed.");
  const unfolded = payload.replace(/\r?\n[ \t]/g, "");
  return unfolded.split("BEGIN:VEVENT").slice(1).map((event, index) => {
    const read = (key: string) => event.match(new RegExp(`(?:^|\\r?\\n)${key}(?:;[^:]*)?:(.+)`))?.[1]?.trim();
    const parseDate = (value?: string) => {
      if (!value || !/^\d{8}/.test(value)) throw new Error("An iCal event contains an invalid date.");
      return new Date(`${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T00:00:00+05:30`);
    };
    return { externalId: read("UID") ?? `ical-${index}`, checkIn: parseDate(read("DTSTART")), checkOut: parseDate(read("DTEND")), summary: read("SUMMARY") ?? "Reserved" };
  }).filter((event) => event.checkOut > event.checkIn);
}

export function configuredRoomIds(connections: Array<{ configEncrypted: string | null }>) {
  const ids: string[] = [];
  for (const connection of connections) {
    if (!connection.configEncrypted) continue;
    try { ids.push(decryptConnectorConfig<IcalConnectionConfig>(connection.configEncrypted).roomId); } catch { /* Configuration remains hidden if the key changed. */ }
  }
  return ids;
}

export async function runChannelSync(channelId: string, actorId: string) {
  const channel = await db.channel.findUniqueOrThrow({ where: { id: channelId }, include: { connections: true } });
  if (channel.slug === "manual") {
    const result = { imported: 0, duplicates: 0, failed: 0, message: "Manual bookings are already live and do not require synchronization." };
    await db.syncLog.create({ data: { channelId, status: "SUCCEEDED", ...result } });
    return { ...result, mode: "LIVE" };
  }
  if (channel.integrationMode !== "ICAL_ONLY") throw new Error(`${channel.name} requires approved provider or channel-manager credentials before it can be connected.`);
  const configured = channel.connections.filter((connection) => connection.configEncrypted);
  if (!configured.length) throw new Error(`Link at least one room calendar before syncing ${channel.name}.`);

  let imported = 0;
  let duplicates = 0;
  try {
    for (const connection of configured) {
      const config = decryptConnectorConfig<IcalConnectionConfig>(connection.configEncrypted!);
      const room = await db.room.findFirstOrThrow({ where: { id: config.roomId, propertyId: channel.propertyId, deletedAt: null } });
      const events = parseIcal(await fetchCalendar(config.feedUrl));
      const currentTags = new Set<string>();
      for (const event of events) {
        const externalId = `${room.id}:${event.externalId}`;
        const fingerprint = createHash("sha256").update(`${externalId}|${event.checkIn.toISOString()}|${event.checkOut.toISOString()}`).digest("hex");
        const prior = await db.externalReservation.findUnique({ where: { channelId_externalId: { channelId, externalId } } });
        const payload = { roomId: room.id, roomNumber: room.number, summary: event.summary, checkIn: event.checkIn.toISOString(), checkOut: event.checkOut.toISOString() };
        if (prior) { duplicates += 1; await db.externalReservation.update({ where: { id: prior.id }, data: { payload, fingerprint, importedAt: new Date() } }); }
        else { imported += 1; await db.externalReservation.create({ data: { channelId, externalId, payload, fingerprint } }); }
        const tag = `[${channel.slug}:${externalId}]`;
        currentTags.add(tag);
        const block = await db.roomBlock.findFirst({ where: { roomId: room.id, type: "OTA_CALENDAR", reason: tag, deletedAt: null } });
        if (block) await db.roomBlock.update({ where: { id: block.id }, data: { startsAt: event.checkIn, endsAt: event.checkOut } });
        else await db.roomBlock.create({ data: { roomId: room.id, type: "OTA_CALENDAR", startsAt: event.checkIn, endsAt: event.checkOut, reason: tag, createdBy: actorId } });
      }
      const previousBlocks = await db.roomBlock.findMany({ where: { roomId: room.id, type: "OTA_CALENDAR", reason: { startsWith: `[${channel.slug}:` }, deletedAt: null } });
      for (const block of previousBlocks) if (!currentTags.has(block.reason)) await db.roomBlock.update({ where: { id: block.id }, data: { deletedAt: new Date() } });
      await db.channelConnection.update({ where: { id: connection.id }, data: { status: "CONNECTED", lastSyncAt: new Date(), lastError: null } });
    }
    const result = { imported, duplicates, failed: 0, message: `Synchronized ${imported + duplicates} live calendar event(s) across ${configured.length} room feed(s).` };
    await db.syncLog.create({ data: { channelId, status: "SUCCEEDED", ...result } });
    return { ...result, mode: "ICAL_ONLY" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Calendar synchronization failed.";
    await db.syncLog.create({ data: { channelId, status: "FAILED", imported, duplicates, failed: 1, message } });
    await db.channelConnection.updateMany({ where: { channelId }, data: { lastError: message } });
    throw error;
  }
}
