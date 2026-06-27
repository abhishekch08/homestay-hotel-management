import { db } from "@/lib/db";
import { ACTIVE_RESERVATION_STATUSES, nightsBetween, reservationCode } from "@/lib/business";

export type CreateBookingInput = {
  propertyId: string;
  guestName: string;
  phone: string;
  email?: string;
  nationality: string;
  category: "INDIAN" | "FOREIGN";
  checkIn: Date;
  checkOut: Date;
  adults: number;
  children: number;
  roomId: string;
  channelId: string;
  rateMinor: number;
  depositMinor: number;
  status: "TENTATIVE" | "CONFIRMED";
  notes?: string;
  idempotencyKey: string;
  actorId: string;
  overrideReason?: string;
  canOverride?: boolean;
};

export async function availableRooms(propertyId: string, checkIn: Date, checkOut: Date) {
  if (checkOut <= checkIn) throw new Error("Check-out must be after check-in.");
  return db.room.findMany({
    where: {
      propertyId,
      active: true,
      deletedAt: null,
      blocks: {
        none: { deletedAt: null, startsAt: { lt: checkOut }, endsAt: { gt: checkIn } },
      },
      reservationRooms: {
        none: {
          status: "ACTIVE",
          checkIn: { lt: checkOut },
          checkOut: { gt: checkIn },
          reservation: { status: { in: [...ACTIVE_RESERVATION_STATUSES] }, deletedAt: null },
        },
      },
    },
    include: { roomType: true },
    orderBy: { displayOrder: "asc" },
  });
}

export async function createBooking(input: CreateBookingInput) {
  const nights = nightsBetween(input.checkIn, input.checkOut);
  return db.$transaction(async (tx) => {
    const prior = await tx.idempotencyKey.findUnique({ where: { key: input.idempotencyKey } });
    if (prior?.response && typeof prior.response === "object" && "reservationId" in prior.response) {
      return tx.reservation.findUniqueOrThrow({ where: { id: String((prior.response as { reservationId: string }).reservationId) } });
    }

    const room = await tx.room.findFirstOrThrow({ where: { id: input.roomId, propertyId: input.propertyId, active: true, deletedAt: null } });
    const conflict = await tx.reservationRoom.findFirst({
      where: {
        roomId: room.id,
        status: "ACTIVE",
        checkIn: { lt: input.checkOut },
        checkOut: { gt: input.checkIn },
        reservation: { status: { in: [...ACTIVE_RESERVATION_STATUSES] }, deletedAt: null },
      },
      include: { reservation: true },
    });
    const block = await tx.roomBlock.findFirst({
      where: { roomId: room.id, deletedAt: null, startsAt: { lt: input.checkOut }, endsAt: { gt: input.checkIn } },
    });
    if ((conflict || block) && !(input.canOverride && input.overrideReason?.trim())) {
      throw new Error(conflict ? `Room ${room.number} conflicts with ${conflict.reservation.reservationCode}.` : `Room ${room.number} is blocked: ${block?.reason}.`);
    }

    let guest = await tx.guest.findFirst({
      where: { propertyId: input.propertyId, deletedAt: null, OR: [{ phone: input.phone }, ...(input.email ? [{ email: input.email }] : [])] },
    });
    guest ??= await tx.guest.create({
      data: {
        propertyId: input.propertyId,
        legalName: input.guestName,
        phone: input.phone,
        email: input.email || null,
        nationality: input.nationality,
        country: input.category === "INDIAN" ? "India" : input.nationality,
        category: input.category,
        consentAt: new Date(),
      },
    });

    const sequence = (await tx.reservation.count({ where: { propertyId: input.propertyId } })) + 1;
    const roomChargeMinor = input.rateMinor * nights;
    const taxMinor = Math.round(roomChargeMinor * 0.12);
    const totalMinor = roomChargeMinor + taxMinor;
    const booking = await tx.reservation.create({
      data: {
        propertyId: input.propertyId,
        reservationCode: reservationCode(sequence),
        channelId: input.channelId,
        source: "manual",
        status: input.status,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        adults: input.adults,
        children: input.children,
        internalNotes: input.notes,
        roomChargeMinor,
        taxMinor,
        totalMinor,
        depositMinor: input.depositMinor,
        paymentStatus: input.depositMinor >= totalMinor ? "PAID" : input.depositMinor > 0 ? "PARTIALLY_PAID" : "UNPAID",
        createdBy: input.actorId,
        updatedBy: input.actorId,
        overrideReason: input.overrideReason,
        rooms: { create: { roomId: room.id, checkIn: input.checkIn, checkOut: input.checkOut, rateMinor: input.rateMinor } },
        guests: { create: { guestId: guest.id, isPrimary: true } },
      },
    });
    if (input.depositMinor > 0) {
      await tx.payment.create({
        data: {
          reservationId: booking.id,
          amountMinor: input.depositMinor,
          method: "CASH",
          collectedBy: input.actorId,
          notes: "Deposit captured during booking",
          idempotencyKey: `${input.idempotencyKey}:deposit`,
        },
      });
    }
    await tx.idempotencyKey.create({ data: { key: input.idempotencyKey, operation: "BOOKING_CREATE", response: { reservationId: booking.id }, expiresAt: new Date(Date.now() + 86_400_000) } });
    await tx.auditLog.create({ data: { actorId: input.actorId, action: "CREATE", entityType: "Reservation", entityId: booking.id, after: { reservationCode: booking.reservationCode, roomId: room.id, checkIn: input.checkIn, checkOut: input.checkOut }, reason: input.overrideReason } });
    return booking;
  });
}

export async function checkIn(reservationId: string, actorId: string) {
  return db.$transaction(async (tx) => {
    const booking = await tx.reservation.findUniqueOrThrow({ where: { id: reservationId }, include: { rooms: true, guests: { include: { guest: { include: { documents: { where: { deletedAt: null } } } } } } } });
    if (!new Set(["CONFIRMED", "TENTATIVE"]).has(booking.status)) throw new Error("Only a confirmed or tentative booking can be checked in.");
    if (!booking.rooms.length) throw new Error("Assign a room before check-in.");
    const updated = await tx.reservation.update({ where: { id: booking.id, version: booking.version }, data: { status: "CHECKED_IN", checkedInAt: new Date(), updatedBy: actorId, version: { increment: 1 } } });
    await tx.room.updateMany({ where: { id: { in: booking.rooms.map((room) => room.roomId) } }, data: { status: "OCCUPIED", version: { increment: 1 } } });
    await tx.auditLog.create({ data: { actorId, action: "CHECK_IN", entityType: "Reservation", entityId: booking.id, before: { status: booking.status }, after: { status: "CHECKED_IN" } } });
    return { booking: updated, missingDocument: booking.guests.some(({ guest }) => guest.documents.length === 0) };
  });
}

export async function checkOut(reservationId: string, actorId: string) {
  return db.$transaction(async (tx) => {
    const booking = await tx.reservation.findUniqueOrThrow({ where: { id: reservationId }, include: { rooms: true } });
    if (booking.status !== "CHECKED_IN") throw new Error("Only an in-house guest can be checked out.");
    const payments = await tx.payment.aggregate({ where: { reservationId }, _sum: { amountMinor: true } });
    const outstanding = Math.max(0, booking.totalMinor - (payments._sum.amountMinor ?? 0));
    const updated = await tx.reservation.update({ where: { id: booking.id, version: booking.version }, data: { status: "CHECKED_OUT", checkedOutAt: new Date(), paymentStatus: outstanding ? "PARTIALLY_PAID" : "PAID", updatedBy: actorId, version: { increment: 1 } } });
    for (const room of booking.rooms) {
      await tx.room.update({ where: { id: room.roomId }, data: { status: "CLEANING_REQUIRED", version: { increment: 1 } } });
      await tx.housekeepingTask.create({ data: { roomId: room.roomId, status: "CLEANING_REQUIRED", priority: "HIGH", notes: `Turnaround after ${booking.reservationCode}` } });
    }
    await tx.auditLog.create({ data: { actorId, action: "CHECK_OUT", entityType: "Reservation", entityId: booking.id, before: { status: booking.status }, after: { status: "CHECKED_OUT", outstanding } } });
    return { booking: updated, outstanding };
  });
}
