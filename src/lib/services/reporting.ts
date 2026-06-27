import { differenceInCalendarDays, eachDayOfInterval, max, min, startOfDay, subDays } from "date-fns";
import { db } from "@/lib/db";
import { financialMetrics } from "@/lib/business";

export async function reportForRange(propertyId: string, from: Date, to: Date) {
  const start = startOfDay(from);
  const endExclusive = startOfDay(to);
  if (endExclusive <= start) throw new Error("Report end date must be after the start date.");
  const [rooms, blocks, stays, payments, refunds, expenses] = await Promise.all([
    db.room.findMany({ where: { propertyId, deletedAt: null }, select: { id: true, active: true } }),
    db.roomBlock.findMany({ where: { room: { propertyId }, deletedAt: null, startsAt: { lt: endExclusive }, endsAt: { gt: start } } }),
    db.reservationRoom.findMany({ where: { reservation: { propertyId, status: { in: ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] }, deletedAt: null }, checkIn: { lt: endExclusive }, checkOut: { gt: start } }, include: { reservation: { include: { channel: true } }, room: true } }),
    db.payment.findMany({ where: { reservation: { propertyId }, paidAt: { gte: start, lt: endExclusive } } }),
    db.refund.findMany({ where: { payment: { reservation: { propertyId } }, refundedAt: { gte: start, lt: endExclusive } } }),
    db.expense.findMany({ where: { propertyId, deletedAt: null, date: { gte: start, lt: endExclusive } }, include: { category: true } }),
  ]);
  const days = differenceInCalendarDays(endExclusive, start);
  let availableRoomNights = rooms.filter((room) => room.active).length * days;
  for (const block of blocks) {
    const overlapStart = max([start, startOfDay(block.startsAt)]);
    const overlapEnd = min([endExclusive, startOfDay(block.endsAt)]);
    availableRoomNights -= Math.max(0, differenceInCalendarDays(overlapEnd, overlapStart));
  }
  let occupiedRoomNights = 0;
  let roomRevenueMinor = 0;
  const channelRevenue = new Map<string, number>();
  for (const stay of stays) {
    const overlapStart = max([start, startOfDay(stay.checkIn)]);
    const overlapEnd = min([endExclusive, startOfDay(stay.checkOut)]);
    const nights = Math.max(0, differenceInCalendarDays(overlapEnd, overlapStart));
    occupiedRoomNights += nights;
    const revenue = nights * stay.rateMinor;
    roomRevenueMinor += revenue;
    channelRevenue.set(stay.reservation.channel.name, (channelRevenue.get(stay.reservation.channel.name) ?? 0) + revenue);
  }
  const cashCollectedMinor = payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  const refundsMinor = refunds.reduce((sum, refund) => sum + refund.amountMinor, 0);
  const operatingExpensesMinor = expenses.filter((expense) => expense.category.type === "OPERATING").reduce((sum, expense) => sum + expense.totalMinor, 0);
  const taxesCollectedMinor = stays.reduce((sum, stay) => sum + Math.round((stay.reservation.taxMinor * Math.max(1, differenceInCalendarDays(min([endExclusive, stay.checkOut]), max([start, stay.checkIn])))) / Math.max(1, differenceInCalendarDays(stay.reservation.checkOut, stay.reservation.checkIn))), 0);
  const commissionsMinor = stays.reduce((sum, stay) => sum + Math.round((stay.rateMinor * stay.reservation.channel.commissionBps) / 10_000), 0);
  const metrics = financialMetrics({ roomRevenueMinor, occupiedRoomNights, availableRoomNights: Math.max(0, availableRoomNights) });
  return {
    from: start,
    to: endExclusive,
    basis: "Stay-date revenue; payment-date cash; expense-date expenses",
    roomRevenueMinor,
    taxesCollectedMinor,
    commissionsMinor,
    refundsMinor,
    cashCollectedMinor,
    operatingExpensesMinor,
    netRevenueMinor: roomRevenueMinor - refundsMinor - taxesCollectedMinor,
    operatingProfitMinor: roomRevenueMinor - refundsMinor - taxesCollectedMinor - commissionsMinor - operatingExpensesMinor,
    occupiedRoomNights,
    availableRoomNights: Math.max(0, availableRoomNights),
    ...metrics,
    channelRevenue: [...channelRevenue].map(([name, value]) => ({ name, value })),
    dailyLabels: eachDayOfInterval({ start, end: subDays(endExclusive, 1) }),
  };
}
