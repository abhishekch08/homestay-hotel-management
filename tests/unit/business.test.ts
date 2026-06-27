import { describe, expect, it } from "vitest";
import { calculateInvoice, financialMetrics, intervalsOverlap, nightsBetween, outstandingBalance, percentageOf, recommendRate } from "@/lib/business";

describe("stay-night and availability rules", () => {
  it("calculates month-end, year-end and leap-year nights", () => {
    expect(nightsBetween("2026-01-31", "2026-02-02")).toBe(2);
    expect(nightsBetween("2025-12-31", "2026-01-02")).toBe(2);
    expect(nightsBetween("2028-02-28", "2028-03-01")).toBe(2);
  });
  it("rejects an invalid stay", () => expect(() => nightsBetween("2026-06-27", "2026-06-27")).toThrow());
  it("allows same-day turnover because checkout is exclusive", () => {
    expect(intervalsOverlap("2026-07-03", "2026-07-05", "2026-07-01", "2026-07-03")).toBe(false);
  });
  it("detects genuine overlap", () => expect(intervalsOverlap("2026-07-02", "2026-07-04", "2026-07-01", "2026-07-03")).toBe(true));
});

describe("integer money and invoice rules", () => {
  it("uses basis points without floating point storage", () => expect(percentageOf(10_001, 1_200)).toBe(1_200));
  it("calculates tax, fixed discount and rounding", () => {
    const result = calculateInvoice({ lines: [{ quantityMilli: 2_000, unitPriceMinor: 100_000, taxable: true, taxRateBps: 1_200 }], discountType: "FIXED", discountValue: 20_000, roundingMinor: 1 });
    expect(result.subtotalMinor).toBe(200_000);
    expect(result.discountMinor).toBe(20_000);
    expect(result.taxMinor).toBe(21_600);
    expect(result.grandTotalMinor).toBe(201_601);
  });
  it("calculates percentage discount in basis points", () => {
    const result = calculateInvoice({ lines: [{ quantityMilli: 1_000, unitPriceMinor: 100_000, taxable: false }], discountType: "PERCENT", discountValue: 1_000 });
    expect(result.discountMinor).toBe(10_000);
    expect(result.grandTotalMinor).toBe(90_000);
  });
  it("handles partial payments and refunds", () => expect(outstandingBalance(100_000, 60_000, 10_000)).toBe(50_000));
});

describe("property metrics and recommendations", () => {
  it("calculates occupancy, ADR and RevPAR", () => expect(financialMetrics({ roomRevenueMinor: 900_000, occupiedRoomNights: 3, availableRoomNights: 6 })).toEqual({ occupancyBps: 5_000, adrMinor: 300_000, revParMinor: 150_000 }));
  it("explains higher last-room weekend pricing", () => {
    const result = recommendRate({ baseRateMinor: 300_000, occupancyBps: 9_000, daysUntilArrival: 2, weekend: true, remainingRooms: 1 });
    expect(result.recommendedMinor).toBeGreaterThan(300_000);
    expect(result.reasons).toContain("Last room and near arrival");
  });
});
