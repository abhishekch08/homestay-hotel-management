import { createHash } from "node:crypto";
import { db } from "@/lib/db";

export type ExternalReservationInput = {
  externalId: string;
  guestName: string;
  checkIn: Date;
  checkOut: Date;
  summary?: string;
};

export type SyncResult = { imported: number; duplicates: number; failed: number; message: string };

export interface ChannelAdapter {
  readonly channelName: string;
  readonly mode: "LIVE" | "ICAL_ONLY" | "MOCK" | "NOT_CONFIGURED";
  testConnection(): Promise<{ ok: boolean; message: string }>;
  importReservations(params: { payload?: string }): Promise<ExternalReservationInput[]>;
  sync(params: { payload?: string }): Promise<SyncResult>;
}

export class ManualChannelAdapter implements ChannelAdapter {
  channelName = "Manual / Offline";
  mode = "LIVE" as const;
  async testConnection() { return { ok: true, message: "Manual booking channel is available." }; }
  async importReservations() { return []; }
  async sync() { return { imported: 0, duplicates: 0, failed: 0, message: "Manual bookings do not require synchronization." }; }
}

export class MockOtaAdapter implements ChannelAdapter {
  mode = "MOCK" as const;
  constructor(public channelName: string) {}
  async testConnection() { return { ok: false, message: `${this.channelName} is a sandbox adapter; official credentials are not configured.` }; }
  async importReservations() { return []; }
  async sync() { return { imported: 0, duplicates: 0, failed: 1, message: `Mock ${this.channelName} sync only. No live OTA request was made.` }; }
}

export class ICalChannelAdapter implements ChannelAdapter {
  channelName = "Generic iCal";
  mode = "ICAL_ONLY" as const;
  async testConnection() { return { ok: true, message: "iCal parser ready. Feed fetching is restricted to configured server-side URLs." }; }
  async importReservations({ payload }: { payload?: string }) {
    if (!payload?.includes("BEGIN:VCALENDAR")) throw new Error("Invalid iCal feed.");
    const events = payload.split("BEGIN:VEVENT").slice(1);
    return events.map((event, index) => {
      const read = (key: string) => event.match(new RegExp(`${key}(?:;[^:]*)?:(.+)`))?.[1]?.trim();
      const parseDate = (value?: string) => {
        if (!value || !/^\d{8}/.test(value)) throw new Error("iCal event has an invalid date.");
        return new Date(`${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T00:00:00+05:30`);
      };
      const uid = read("UID") ?? `ical-${index}`;
      return { externalId: uid, guestName: read("SUMMARY") ?? "iCal guest", checkIn: parseDate(read("DTSTART")), checkOut: parseDate(read("DTEND")), summary: read("DESCRIPTION") };
    });
  }
  async sync({ payload }: { payload?: string }) {
    const imported = await this.importReservations({ payload });
    return { imported: imported.length, duplicates: 0, failed: 0, message: `Parsed ${imported.length} iCal event(s). Review is required before room assignment.` };
  }
}

export function adapterFor(channel: { name: string; slug: string; integrationMode: string }): ChannelAdapter {
  if (channel.slug === "manual") return new ManualChannelAdapter();
  if (channel.integrationMode === "ICAL_ONLY") return new ICalChannelAdapter();
  return new MockOtaAdapter(channel.name);
}

export async function runChannelSync(channelId: string, payload?: string) {
  const channel = await db.channel.findUniqueOrThrow({ where: { id: channelId } });
  const adapter = adapterFor(channel);
  const result = await adapter.sync({ payload });
  await db.syncLog.create({ data: { channelId, status: result.failed ? "FAILED" : "SUCCEEDED", ...result } });
  await db.channelConnection.updateMany({ where: { channelId }, data: { lastSyncAt: new Date(), lastError: result.failed ? result.message : null } });
  return { ...result, mode: adapter.mode, fingerprint: createHash("sha256").update(payload ?? channelId).digest("hex").slice(0, 12) };
}
