import { describe, expect, it } from "vitest";
import { parseIcal } from "@/lib/services/channels";

describe("live iCal connector", () => {
  it("parses a standards-based calendar event", () => {
    const input = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:booking-1\nDTSTART;VALUE=DATE:20260701\nDTEND;VALUE=DATE:20260704\nSUMMARY:Reserved\nEND:VEVENT\nEND:VCALENDAR";
    const result = parseIcal(input);
    expect(result).toHaveLength(1);
    expect(result[0].externalId).toBe("booking-1");
    expect(result[0].summary).toBe("Reserved");
  });
  it("unfolds multiline iCal values", () => {
    const input = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:booking-2\nDTSTART;VALUE=DATE:20260701\nDTEND;VALUE=DATE:20260702\nSUMMARY:Long\n value\nEND:VEVENT\nEND:VCALENDAR";
    expect(parseIcal(input)[0].summary).toBe("Longvalue");
  });
  it("rejects non-calendar payloads", () => expect(() => parseIcal("not a calendar")).toThrow("Invalid iCal"));
});
