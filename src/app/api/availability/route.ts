import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { propertyDate } from "@/lib/property-date";
import { availableRooms } from "@/lib/services/bookings";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.bookingView);
    const url = new URL(request.url);
    const propertyId = url.searchParams.get("propertyId");
    const checkIn = url.searchParams.get("checkIn");
    const checkOut = url.searchParams.get("checkOut");
    if (!propertyId || !checkIn || !checkOut) throw new Error("Choose check-in and check-out dates.");
    const rooms = await availableRooms(propertyId, propertyDate(checkIn), propertyDate(checkOut, true));
    return NextResponse.json({ rooms: rooms.map((room) => ({ id: room.id, number: room.number, name: room.name, type: room.roomType.name, rateMinor: room.roomType.baseRateMinor })) });
  } catch (error) {
    return apiError(error);
  }
}
