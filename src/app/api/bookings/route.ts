import { NextResponse } from "next/server";
import { assertSameOrigin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { propertyDate } from "@/lib/property-date";
import { createBooking } from "@/lib/services/bookings";
import { bookingSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    await assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.bookingCreate);
    const raw = await request.json();
    const parsed = bookingSchema.parse({ ...raw, checkIn: propertyDate(raw.checkIn), checkOut: propertyDate(raw.checkOut, true) });
    const property = await db.property.findFirstOrThrow();
    const booking = await createBooking({ ...parsed, propertyId: property.id, email: parsed.email || undefined, notes: parsed.notes, actorId: session.userId, overrideReason: raw.overrideReason, canOverride: hasPermission(session.user.role.name, PERMISSIONS.bookingOverride) });
    return NextResponse.json({ ok: true, id: booking.id, reservationCode: booking.reservationCode }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
