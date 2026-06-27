import { describe, expect, it } from "vitest";
import { adapterFor, ICalChannelAdapter, MockOtaAdapter } from "@/lib/services/channels";

describe("channel adapters", () => {
  it("honestly identifies OTA mocks", async () => {
    const adapter = adapterFor({ name: "Airbnb", slug: "airbnb", integrationMode: "MOCK" });
    expect(adapter).toBeInstanceOf(MockOtaAdapter);
    expect((await adapter.testConnection()).ok).toBe(false);
  });
  it("parses a generic iCal event", async () => {
    const input = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:demo-1\nDTSTART;VALUE=DATE:20260701\nDTEND;VALUE=DATE:20260704\nSUMMARY:Sophie Laurent\nEND:VEVENT\nEND:VCALENDAR";
    const result = await new ICalChannelAdapter().importReservations({ payload: input });
    expect(result).toHaveLength(1);
    expect(result[0].externalId).toBe("demo-1");
    expect(result[0].guestName).toBe("Sophie Laurent");
  });
  it("rejects invalid feeds", async () => await expect(new ICalChannelAdapter().importReservations({ payload: "not a calendar" })).rejects.toThrow("Invalid iCal"));
});
