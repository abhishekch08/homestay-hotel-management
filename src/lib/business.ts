import { differenceInCalendarDays, eachDayOfInterval, endOfDay, startOfDay } from "date-fns";

export const ACTIVE_RESERVATION_STATUSES = [
  "TENTATIVE",
  "CONFIRMED",
  "CHECKED_IN",
] as const;

export function nightsBetween(checkIn: Date | string, checkOut: Date | string) {
  const start = startOfDay(new Date(checkIn));
  const end = startOfDay(new Date(checkOut));
  const nights = differenceInCalendarDays(end, start);
  if (nights < 1) throw new Error("Check-out must be at least one day after check-in.");
  return nights;
}

export function intervalsOverlap(
  newCheckIn: Date | string,
  newCheckOut: Date | string,
  existingCheckIn: Date | string,
  existingCheckOut: Date | string,
) {
  return new Date(newCheckIn) < new Date(existingCheckOut) && new Date(newCheckOut) > new Date(existingCheckIn);
}

export function percentageOf(amountMinor: number, rateBps: number) {
  return Math.round((amountMinor * rateBps) / 10_000);
}

export type InvoiceInput = {
  lines: Array<{
    quantityMilli: number;
    unitPriceMinor: number;
    lineDiscountMinor?: number;
    taxable?: boolean;
    taxRateBps?: number;
  }>;
  discountType?: "FIXED" | "PERCENT";
  discountValue?: number;
  roundingMinor?: number;
};

export function calculateInvoice(input: InvoiceInput) {
  const lines = input.lines.map((line) => {
    const gross = Math.round((line.quantityMilli * line.unitPriceMinor) / 1_000);
    const discountMinor = Math.min(gross, Math.max(0, line.lineDiscountMinor ?? 0));
    const taxableMinor = gross - discountMinor;
    const taxMinor = line.taxable === false ? 0 : percentageOf(taxableMinor, line.taxRateBps ?? 0);
    return { gross, discountMinor, taxableMinor, taxMinor, totalMinor: taxableMinor + taxMinor };
  });
  const subtotalMinor = lines.reduce((sum, line) => sum + line.gross, 0);
  const lineDiscountMinor = lines.reduce((sum, line) => sum + line.discountMinor, 0);
  const afterLineDiscount = subtotalMinor - lineDiscountMinor;
  const invoiceDiscountMinor =
    input.discountType === "PERCENT"
      ? percentageOf(afterLineDiscount, Math.max(0, input.discountValue ?? 0))
      : Math.min(afterLineDiscount, Math.max(0, input.discountValue ?? 0));
  const taxBeforeInvoiceDiscount = lines.reduce((sum, line) => sum + line.taxMinor, 0);
  const proportionalTaxReduction = afterLineDiscount
    ? Math.round((taxBeforeInvoiceDiscount * invoiceDiscountMinor) / afterLineDiscount)
    : 0;
  const taxMinor = Math.max(0, taxBeforeInvoiceDiscount - proportionalTaxReduction);
  const taxableMinor = afterLineDiscount - invoiceDiscountMinor;
  const roundingMinor = input.roundingMinor ?? 0;
  return {
    lines,
    subtotalMinor,
    discountMinor: lineDiscountMinor + invoiceDiscountMinor,
    taxableMinor,
    taxMinor,
    grandTotalMinor: taxableMinor + taxMinor + roundingMinor,
    roundingMinor,
  };
}

export function outstandingBalance(totalMinor: number, paymentsMinor: number, refundsMinor = 0) {
  return Math.max(0, totalMinor - paymentsMinor + refundsMinor);
}

export function financialMetrics(input: {
  roomRevenueMinor: number;
  occupiedRoomNights: number;
  availableRoomNights: number;
}) {
  const { roomRevenueMinor, occupiedRoomNights, availableRoomNights } = input;
  return {
    occupancyBps: availableRoomNights ? Math.round((occupiedRoomNights * 10_000) / availableRoomNights) : 0,
    adrMinor: occupiedRoomNights ? Math.round(roomRevenueMinor / occupiedRoomNights) : 0,
    revParMinor: availableRoomNights ? Math.round(roomRevenueMinor / availableRoomNights) : 0,
  };
}

export function datesInRange(start: Date, end: Date) {
  if (end < start) throw new Error("End date must be after start date.");
  return eachDayOfInterval({ start: startOfDay(start), end: endOfDay(end) });
}

export function formatMoney(amountMinor: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: amountMinor % 100 === 0 ? 0 : 2,
  }).format(amountMinor / 100);
}

export function reservationCode(sequence: number, date = new Date()) {
  return `AH-${date.getFullYear()}-${String(sequence).padStart(5, "0")}`;
}

export function recommendRate(input: {
  baseRateMinor: number;
  occupancyBps: number;
  daysUntilArrival: number;
  weekend: boolean;
  remainingRooms: number;
}) {
  let adjustmentBps = input.weekend ? 1_000 : 0;
  const reasons: string[] = [];
  if (input.weekend) reasons.push("Weekend demand");
  if (input.occupancyBps >= 8_000) {
    adjustmentBps += 1_500;
    reasons.push("Occupancy above 80%");
  } else if (input.occupancyBps <= 3_000) {
    adjustmentBps -= 700;
    reasons.push("Occupancy below 30%");
  }
  if (input.daysUntilArrival <= 3 && input.remainingRooms <= 1) {
    adjustmentBps += 1_000;
    reasons.push("Last room and near arrival");
  }
  const recommendedMinor = input.baseRateMinor + percentageOf(input.baseRateMinor, adjustmentBps);
  return {
    recommendedMinor: Math.max(Math.round(input.baseRateMinor * 0.75), recommendedMinor),
    adjustmentBps,
    confidenceBps: 6_500,
    reasons: reasons.length ? reasons : ["Base rate and current inventory"],
  };
}
