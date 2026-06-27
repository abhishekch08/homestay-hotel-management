import { hash } from "bcryptjs";
import { addDays, startOfDay } from "date-fns";
import { PrismaClient } from "../src/generated/prisma/client";
import { PERMISSIONS, ROLE_PERMISSION_KEYS } from "../src/lib/permissions";
import { PrismaNodeSqliteAdapter } from "../src/lib/node-sqlite-adapter";

const configuredUrl = process.env.DATABASE_URL ?? "file:./dev.db";
const adapter = new PrismaNodeSqliteAdapter(configuredUrl === "file:./dev.db" ? "file:./prisma/dev.db" : configuredUrl);
const db = new PrismaClient({ adapter });
const authorizedOwners = ["Anjali Gupta", "Shruti Gupta", "Ishita Gupta", "Akhilesh Gupta"];
const mapsUrl = "https://maps.app.goo.gl/cL5jtG6WR5tf9pGGA";

async function refreshExistingProperty() {
  const property = await db.property.findFirstOrThrow();
  await db.property.update({
    where: { id: property.id },
    data: {
      address: "Plot 292, Sagar Road, Amer, Jaipur, Rajasthan 302028",
      phone: "+91 73404 85403",
      gstNumber: null,
    },
  });
  await db.propertySetting.upsert({
    where: { propertyId_key: { propertyId: property.id, key: "authorizedOwners" } },
    update: { value: authorizedOwners },
    create: { propertyId: property.id, key: "authorizedOwners", value: authorizedOwners },
  });
  await db.propertySetting.upsert({
    where: { propertyId_key: { propertyId: property.id, key: "googleMapsUrl" } },
    update: { value: mapsUrl },
    create: { propertyId: property.id, key: "googleMapsUrl", value: mapsUrl },
  });

  await db.user.updateMany({ where: { email: "admin@anjalishomestay.in" }, data: { name: "Anjali Gupta", active: true } });
  await db.user.updateMany({ where: { email: { in: ["manager@anjalishomestay.in", "staff@anjalishomestay.in"] } }, data: { active: false } });

  if (await db.room.findFirst({ where: { propertyId: property.id, number: "102" } })) {
    const legacyRoomNumbers = [["102", "__001__"], ["202", "__301__"], ["301", "__302__"], ["302", "__303__"]] as const;
    for (const [from, to] of legacyRoomNumbers) await db.room.updateMany({ where: { propertyId: property.id, number: from }, data: { number: to } });
    const finalRoomNumbers = [["__001__", "001"], ["__301__", "301"], ["__302__", "302"], ["__303__", "303"]] as const;
    for (const [from, to] of finalRoomNumbers) await db.room.updateMany({ where: { propertyId: property.id, number: from }, data: { number: to } });
  }
  const roomConfiguration = [
    ["001", "Ground floor", true, 1], ["101", "First floor", true, 2], ["201", "Second floor", true, 3],
    ["301", "Third floor A", false, 4], ["302", "Third floor B", false, 5], ["303", "Third floor C", false, 6],
  ] as const;
  for (const [number, name, active, displayOrder] of roomConfiguration) {
    await db.room.updateMany({ where: { propertyId: property.id, number }, data: { name, active, displayOrder, ...(active ? {} : { status: "TEMPORARILY_INACTIVE" }) } });
  }
  const tasks = await db.internalTask.findMany({ where: { roomId: { not: null } } });
  for (const task of tasks) {
    const room = task.roomId ? await db.room.findUnique({ where: { id: task.roomId } }) : null;
    if (room && /Room \d+/.test(task.title)) await db.internalTask.update({ where: { id: task.id }, data: { title: task.title.replace(/Room \d+/, `Room ${room.number}`) } });
  }
  const arrivalNotices = await db.notification.findMany({ where: { entityType: "Reservation", entityId: { not: null }, message: { contains: "Room " } } });
  for (const notice of arrivalNotices) {
    const reservation = notice.entityId ? await db.reservation.findUnique({ where: { id: notice.entityId }, include: { rooms: { include: { room: true } } } }) : null;
    const number = reservation?.rooms[0]?.room.number;
    if (number) await db.notification.update({ where: { id: notice.id }, data: { message: notice.message.replace(/Room \d+/, `Room ${number}`) } });
  }
  await db.invoiceLineItem.updateMany({ where: { unit: "night" }, data: { category: "ACCOMMODATION" } });

  const channelModes = { manual: "LIVE", ical: "ICAL_ONLY", airbnb: "ICAL_ONLY", "booking-com": "NOT_CONFIGURED", agoda: "NOT_CONFIGURED", makemytrip: "NOT_CONFIGURED" } as const;
  for (const [slug, integrationMode] of Object.entries(channelModes)) {
    const channel = await db.channel.findFirst({ where: { propertyId: property.id, slug } });
    if (!channel) continue;
    await db.channel.update({ where: { id: channel.id }, data: { integrationMode } });
    await db.channelConnection.updateMany({ where: { channelId: channel.id, configEncrypted: null }, data: { status: integrationMode === "LIVE" ? "CONNECTED" : "NOT_CONFIGURED", lastError: null } });
  }
  await db.syncLog.deleteMany({ where: { message: { contains: "Mock" } } });
  await db.notification.deleteMany({ where: { message: { contains: "Mock" } } });
  await db.vendor.updateMany({ where: { name: "Rishikesh Hospitality Supplies" }, data: { name: "Jaipur Hospitality Supplies" } });
  await db.taxRule.updateMany({ where: { propertyId: property.id, name: { contains: "Demo accommodation" } }, data: { name: "Accommodation GST" } });
}

async function main() {
  const existing = await db.property.findFirst();
  if (existing) {
    await refreshExistingProperty();
    console.log("Existing data refreshed with the owner, property, room and connector configuration.");
    return;
  }

  const permissionIds = new Map<string, string>();
  for (const key of Object.values(PERMISSIONS)) {
    const permission = await db.permission.upsert({ where: { key }, update: {}, create: { key, description: key.replaceAll(".", " ") } });
    permissionIds.set(key, permission.id);
  }

  const roles = new Map<string, string>();
  for (const [name, keys] of Object.entries(ROLE_PERMISSION_KEYS)) {
    const role = await db.role.upsert({
      where: { name },
      update: {},
      create: {
        name,
        description: name === "OWNER" ? "Full property access" : name === "MANAGER" ? "Operations and finance" : "Front desk operations",
      },
    });
    for (const key of keys) {
      const permissionId = permissionIds.get(key)!;
      await db.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      });
    }
    roles.set(name, role.id);
  }

  const passwordHash = await hash("Anjali@2026", 12);
  const owner = await db.user.create({
    data: { email: "admin@anjalishomestay.in", name: "Anjali Gupta", passwordHash, roleId: roles.get("OWNER")! },
  });
  const property = await db.property.create({
    data: {
      name: "Anjali’s Homestay",
      address: "Plot 292, Sagar Road, Amer, Jaipur, Rajasthan 302028",
      phone: "+91 73404 85403",
      email: "stay@anjalishomestay.in",
      invoicePrefix: "AHS",
      invoiceFooter: "Thank you for choosing Anjali’s Homestay. We hope to welcome you again.",
      gstNumber: null,
      nextInvoiceNo: 3,
      settings: {
        create: [
          { key: "cancellationPolicy", value: { freeCancellationHours: 72, lateFeePercent: 50 } },
          { key: "reporting", value: { excludeMaintenanceBlocks: true, accountingBasis: "stay-date" } },
          { key: "documentRetentionDays", value: 365 },
          { key: "paymentMethods", value: ["CASH", "UPI", "BANK_TRANSFER", "OTA_COLLECTED"] },
          { key: "authorizedOwners", value: authorizedOwners },
          { key: "googleMapsUrl", value: mapsUrl },
        ],
      },
    },
  });

  const deluxe = await db.roomType.create({
    data: {
      propertyId: property.id,
      name: "Heritage Double",
      description: "Comfortable double room near Amer Fort",
      maxAdults: 2,
      maxChildren: 1,
      baseRateMinor: 320_000,
      weekendRateMinor: 380_000,
      extraPersonMinor: 80_000,
      amenities: { create: ["King bed", "Wi-Fi", "Air conditioning", "Balcony"].map((name) => ({ name })) },
    },
  });
  const family = await db.roomType.create({
    data: {
      propertyId: property.id,
      name: "Family Room",
      description: "Spacious room for families and longer stays",
      maxAdults: 4,
      maxChildren: 2,
      baseRateMinor: 480_000,
      weekendRateMinor: 560_000,
      extraPersonMinor: 100_000,
      amenities: { create: ["Two queen beds", "Wi-Fi", "Kitchenette", "River view"].map((name) => ({ name })) },
    },
  });

  const roomSpecs = [
    ["001", "Ground floor", deluxe.id, true, "OCCUPIED"],
    ["101", "First floor", deluxe.id, true, "READY"],
    ["201", "Second floor", family.id, true, "CLEANING_REQUIRED"],
    ["301", "Third floor A", family.id, false, "TEMPORARILY_INACTIVE"],
    ["302", "Third floor B", deluxe.id, false, "TEMPORARILY_INACTIVE"],
    ["303", "Third floor C", deluxe.id, false, "TEMPORARILY_INACTIVE"],
  ] as const;
  const rooms: Array<{ id: string }> = [];
  for (const [number, name, roomTypeId, active, status] of roomSpecs) {
    rooms.push(
      await db.room.create({
        data: { propertyId: property.id, roomTypeId, number, name, active, status, displayOrder: rooms.length + 1 },
      }),
    );
  }

  await db.ratePlan.createMany({
    data: [
      { propertyId: property.id, roomTypeId: deluxe.id, name: "Flexible", baseRateMinor: 320_000, refundable: true },
      { propertyId: property.id, roomTypeId: family.id, name: "Flexible", baseRateMinor: 480_000, refundable: true },
    ],
  });
  await db.taxRule.create({
    data: { propertyId: property.id, name: "Accommodation GST", taxType: "CGST_SGST", rateBps: 1_200, validFrom: new Date("2025-01-01") },
  });

  const channelData = [
    ["Manual / Offline", "manual", "LIVE", 0],
    ["iCal Feed", "ical", "ICAL_ONLY", 0],
    ["Airbnb", "airbnb", "ICAL_ONLY", 1_500],
    ["Booking.com", "booking-com", "NOT_CONFIGURED", 1_800],
    ["Agoda", "agoda", "NOT_CONFIGURED", 1_700],
    ["MakeMyTrip", "makemytrip", "NOT_CONFIGURED", 1_600],
  ] as const;
  const channels = new Map<string, { id: string }>();
  for (const [name, slug, integrationMode, commissionBps] of channelData) {
    const channel = await db.channel.create({
      data: {
        propertyId: property.id,
        name,
        slug,
        integrationMode,
        commissionBps,
        connections: {
          create: { status: integrationMode === "LIVE" ? "CONNECTED" : "NOT_CONFIGURED" },
        },
      },
    });
    channels.set(slug, channel);
  }

  const guests: Array<{ id: string }> = [];
  const guestData = [
    ["Aarav Mehta", "+91 99887 66554", "aarav@example.com", "India", "Indian", "INDIAN"],
    ["Sophie Laurent", "+33 612345678", "sophie@example.fr", "France", "French", "FOREIGN"],
    ["Kabir Rao", "+91 98710 22334", "kabir@example.com", "India", "Indian", "INDIAN"],
    ["Maya Chen", "+65 9123 7788", "maya@example.sg", "Singapore", "Singaporean", "FOREIGN"],
    ["Vikram Nair", "+91 98111 77221", "vikram@example.com", "India", "Indian", "INDIAN"],
  ] as const;
  for (const [legalName, phone, email, country, nationality, category] of guestData) {
    guests.push(
      await db.guest.create({
        data: { propertyId: property.id, legalName, phone, email, country, nationality, category, consentAt: new Date(), preferences: legalName === "Aarav Mehta" ? "Quiet room; masala chai without sugar" : undefined },
      }),
    );
  }

  const today = startOfDay(new Date());
  async function makeReservation(input: {
    code: string;
    guestIndex: number;
    roomIndex: number;
    channelSlug: string;
    checkIn: Date;
    checkOut: Date;
    status: string;
    rateMinor: number;
    totalMinor: number;
    depositMinor?: number;
    paymentStatus?: string;
    externalId?: string;
    checkedInAt?: Date;
    checkedOutAt?: Date;
  }) {
    return db.reservation.create({
      data: {
        propertyId: property.id,
        reservationCode: input.code,
        channelId: channels.get(input.channelSlug)!.id,
        externalId: input.externalId,
        source: input.channelSlug,
        status: input.status,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        adults: input.roomIndex === 2 ? 3 : 2,
        roomChargeMinor: input.totalMinor,
        totalMinor: input.totalMinor,
        depositMinor: input.depositMinor ?? 0,
        paymentStatus: input.paymentStatus ?? "UNPAID",
        checkedInAt: input.checkedInAt,
        checkedOutAt: input.checkedOutAt,
        createdBy: owner.id,
        updatedBy: owner.id,
        rooms: { create: { roomId: rooms[input.roomIndex].id, checkIn: input.checkIn, checkOut: input.checkOut, rateMinor: input.rateMinor, status: input.status === "CANCELLED" ? "CANCELLED" : "ACTIVE" } },
        guests: { create: { guestId: guests[input.guestIndex].id, isPrimary: true } },
      },
    });
  }

  const checkedOut = await makeReservation({ code: "AH-2026-00001", guestIndex: 2, roomIndex: 2, channelSlug: "makemytrip", checkIn: addDays(today, -4), checkOut: addDays(today, -1), status: "CHECKED_OUT", rateMinor: 480_000, totalMinor: 1_612_800, depositMinor: 1_612_800, paymentStatus: "PAID", externalId: "MMT-DEMO-2048", checkedInAt: addDays(today, -4), checkedOutAt: addDays(today, -1) });
  const inHouse = await makeReservation({ code: "AH-2026-00002", guestIndex: 0, roomIndex: 0, channelSlug: "airbnb", checkIn: addDays(today, -1), checkOut: addDays(today, 2), status: "CHECKED_IN", rateMinor: 350_000, totalMinor: 1_176_000, depositMinor: 500_000, paymentStatus: "PARTIALLY_PAID", externalId: "AIR-DEMO-8712", checkedInAt: addDays(today, -1) });
  const arrival = await makeReservation({ code: "AH-2026-00003", guestIndex: 1, roomIndex: 1, channelSlug: "booking-com", checkIn: today, checkOut: addDays(today, 3), status: "CONFIRMED", rateMinor: 330_000, totalMinor: 1_108_800, depositMinor: 300_000, paymentStatus: "PARTIALLY_PAID", externalId: "BDC-DEMO-1149" });
  await makeReservation({ code: "AH-2026-00004", guestIndex: 3, roomIndex: 2, channelSlug: "agoda", checkIn: addDays(today, 5), checkOut: addDays(today, 8), status: "TENTATIVE", rateMinor: 500_000, totalMinor: 1_680_000, externalId: "AGO-DEMO-4511" });
  await makeReservation({ code: "AH-2026-00005", guestIndex: 4, roomIndex: 1, channelSlug: "manual", checkIn: addDays(today, 10), checkOut: addDays(today, 12), status: "CANCELLED", rateMinor: 320_000, totalMinor: 716_800 });

  await db.payment.createMany({
    data: [
      { reservationId: checkedOut.id, amountMinor: 1_612_800, method: "UPI", reference: "UPI-DEMO-1001", collectedBy: owner.id, reconciliation: "RECONCILED", idempotencyKey: "seed-payment-0001" },
      { reservationId: inHouse.id, amountMinor: 500_000, method: "OTA_COLLECTED", reference: "AIR-DEPOSIT", collectedBy: owner.id, idempotencyKey: "seed-payment-0002" },
      { reservationId: arrival.id, amountMinor: 300_000, method: "CREDIT_CARD", reference: "BDC-VCC-DEMO", collectedBy: owner.id, idempotencyKey: "seed-payment-0003" },
    ],
  });

  const paidInvoice = await db.invoice.create({
    data: {
      propertyId: property.id,
      reservationId: checkedOut.id,
      guestId: guests[2].id,
      roomId: rooms[2].id,
      invoiceNumber: "AHS-2026-00001",
      status: "PAID",
      subtotalMinor: 1_440_000,
      taxableMinor: 1_440_000,
      cgstMinor: 86_400,
      sgstMinor: 86_400,
      grandTotalMinor: 1_612_800,
      amountPaidMinor: 1_612_800,
      taxSnapshot: { name: "Demo accommodation GST", rateBps: 1200, split: "CGST_SGST" },
      finalizedSnapshot: { locked: true, invoiceNumber: "AHS-2026-00001" },
      finalizedAt: addDays(today, -1),
      lines: { create: { category: "ACCOMMODATION", description: "Family Room — 3 nights", quantityMilli: 3000, unit: "night", unitPriceMinor: 480_000, taxRateBps: 1200, taxMinor: 172_800, totalMinor: 1_612_800 } },
    },
  });
  await db.payment.updateMany({ where: { reservationId: checkedOut.id }, data: { invoiceId: paidInvoice.id } });
  await db.invoice.create({
    data: {
      propertyId: property.id,
      reservationId: inHouse.id,
      guestId: guests[0].id,
      roomId: rooms[0].id,
      status: "DRAFT",
      subtotalMinor: 1_050_000,
      taxableMinor: 1_050_000,
      cgstMinor: 63_000,
      sgstMinor: 63_000,
      grandTotalMinor: 1_176_000,
      amountPaidMinor: 500_000,
      taxSnapshot: { name: "Demo accommodation GST", rateBps: 1200, split: "CGST_SGST" },
      lines: { create: { category: "ACCOMMODATION", description: "Room 001 — Airbnb source — 3 nights", quantityMilli: 3000, unit: "night", unitPriceMinor: 350_000, taxRateBps: 1200, taxMinor: 126_000, totalMinor: 1_176_000 } },
    },
  });

  const categories = new Map<string, { id: string }>();
  for (const [name, type] of [["Housekeeping supplies", "OPERATING"], ["Food and kitchen", "OPERATING"], ["Repairs and maintenance", "OPERATING"], ["Capital expenditure", "CAPITAL"]] as const) {
    categories.set(name, await db.expenseCategory.create({ data: { name, type } }));
  }
  const vendor = await db.vendor.create({ data: { name: "Jaipur Hospitality Supplies", phone: "+91 90123 45678" } });
  await db.expense.createMany({
    data: [
      { propertyId: property.id, vendorId: vendor.id, categoryId: categories.get("Housekeeping supplies")!.id, date: today, description: "Linen and toiletries", amountBeforeTaxMinor: 18_000, taxMinor: 3_240, totalMinor: 21_240, paymentMethod: "UPI", createdBy: owner.id, approvedBy: owner.id, idempotencyKey: "seed-expense-0001" },
      { propertyId: property.id, categoryId: categories.get("Food and kitchen")!.id, date: addDays(today, -2), description: "Breakfast ingredients", amountBeforeTaxMinor: 12_500, taxMinor: 0, totalMinor: 12_500, paymentMethod: "CASH", createdBy: owner.id, idempotencyKey: "seed-expense-0002" },
    ],
  });

  await db.housekeepingTask.create({ data: { roomId: rooms[2].id, status: "CLEANING_REQUIRED", priority: "HIGH", assignedTo: "Shruti Gupta", notes: "Departure clean; inspect balcony latch" } });
  await db.maintenanceTicket.create({ data: { roomId: rooms[3].id, issue: "Water heater service before room activation", priority: "NORMAL", status: "OPEN", reportedBy: owner.id, estimatedMinor: 250_000 } });
  await db.roomBlock.create({ data: { roomId: rooms[3].id, type: "MAINTENANCE", startsAt: today, endsAt: addDays(today, 30), reason: "Planned refurbishment", createdBy: owner.id } });
  await db.internalTask.createMany({ data: [
    { title: "Prepare Room 101 before 1:00 PM", dueAt: today, priority: "URGENT", assignee: "Shruti Gupta", status: "OPEN", reservationId: arrival.id, roomId: rooms[1].id },
    { title: "Collect remaining payment from Room 001", dueAt: addDays(today, 1), priority: "HIGH", assignee: "Ishita Gupta", status: "OPEN", reservationId: inHouse.id, roomId: rooms[0].id },
  ] });
  await db.notification.createMany({ data: [
    { type: "ARRIVAL", title: "Arrival today", message: "Sophie Laurent arrives for Room 101", severity: "INFO", entityType: "Reservation", entityId: arrival.id },
    { type: "PAYMENT", title: "Outstanding balance", message: "AH-2026-00002 has ₹6,760 due", severity: "WARNING", entityType: "Reservation", entityId: inHouse.id },
  ] });
  await db.priceRecommendation.create({ data: { propertyId: property.id, roomTypeId: deluxe.id, stayDate: addDays(today, 2), currentRateMinor: 320_000, recommendedMinor: 368_000, confidenceBps: 6500, reasoning: { factors: ["Weekend demand", "Two of three rooms occupied"] } } });
  await db.forecastSnapshot.createMany({ data: [
    { propertyId: property.id, horizonDays: 7, occupancyBps: 6190, revenueMinor: 3_860_000, lowerRevenueMinor: 3_100_000, upperRevenueMinor: 4_620_000, confidenceBps: 6200, methodology: "Booked rooms plus conservative pickup" },
    { propertyId: property.id, horizonDays: 30, occupancyBps: 4400, revenueMinor: 12_800_000, lowerRevenueMinor: 9_200_000, upperRevenueMinor: 16_400_000, confidenceBps: 4100, methodology: "Limited-history booking pace" },
  ] });

  console.log("Seeded Anjali’s Homestay demo.");
  console.log("Login: admin@anjalishomestay.in / Anjali@2026");
}

main().finally(() => db.$disconnect());
