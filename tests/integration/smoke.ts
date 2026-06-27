import assert from "node:assert/strict";
import { addDays, startOfDay } from "date-fns";
import { db } from "../../src/lib/db";
import { availableRooms } from "../../src/lib/services/bookings";
import { buildInvoicePdf } from "../../src/lib/services/invoices";
import { reportForRange } from "../../src/lib/services/reporting";

async function main() {
const property = await db.property.findFirstOrThrow();
const rooms = await db.room.findMany({ where: { propertyId: property.id } });
assert.equal(rooms.length, 6, "seed should contain six configurable rooms");
assert.equal(rooms.filter((room) => room.active).length, 3, "seed should start with three active rooms");

const futureStart = addDays(startOfDay(new Date()), 120);
const available = await availableRooms(property.id, futureStart, addDays(futureStart, 2));
assert.equal(available.length, 3, "all active, unblocked future rooms should be available");

const report = await reportForRange(property.id, addDays(startOfDay(new Date()), -7), addDays(startOfDay(new Date()), 14));
assert.ok(report.availableRoomNights > 0, "report should calculate available room nights");
assert.ok(report.occupancyBps >= 0 && report.occupancyBps <= 10_000, "occupancy should be bounded");

const invoice = await db.invoice.findFirstOrThrow({ where: { invoiceNumber: { not: null } } });
const pdf = await buildInvoicePdf(invoice.id);
assert.ok(pdf.byteLength > 1_000, "invoice PDF should contain a real rendered document");

console.log(`Integration smoke passed: ${rooms.length} rooms, ${available.length} future rooms, ${pdf.byteLength} byte PDF.`);
await db.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await db.$disconnect();
  process.exitCode = 1;
});
