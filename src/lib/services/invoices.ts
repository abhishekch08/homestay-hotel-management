import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/lib/db";
import { calculateInvoice, nightsBetween } from "@/lib/business";

type DraftLineInput = {
  category: "ACCOMMODATION" | "FOOD" | "SCOOTY_RENT" | "OTHER";
  description: string;
  quantityMilli: number;
  unit: string;
  unitPriceMinor: number;
  taxRateBps: number;
};

const pdfMoney = (amountMinor: number) => `INR ${(amountMinor / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export async function createDraftInvoice(reservationId: string, actorId: string, selection: { roomId: string; guestId: string; addOns?: Array<{ description: string; amountMinor: number; taxable: boolean }> }) {
  const booking = await db.reservation.findUniqueOrThrow({
    where: { id: reservationId },
    include: {
      property: { include: { taxRules: { where: { active: true }, orderBy: { validFrom: "desc" }, take: 1 } } },
      channel: true,
      guests: { include: { guest: true } },
      rooms: { include: { room: true } },
      payments: true,
      invoices: { select: { id: true, guestId: true, roomId: true, amountPaidMinor: true } },
    },
  });
  if (!(["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] as string[]).includes(booking.status)) throw new Error("Bills can be created for confirmed or active stays.");
  const roomAssignment = booking.rooms.find((entry) => entry.roomId === selection.roomId);
  if (!roomAssignment) throw new Error("The selected room does not belong to this booking.");
  const selectedGuest = booking.guests.find((entry) => entry.guestId === selection.guestId);
  if (!selectedGuest) throw new Error("The selected customer does not belong to this booking.");
  const existing = booking.invoices.find((invoice) => invoice.guestId === selection.guestId && (invoice.roomId === selection.roomId || (!invoice.roomId && booking.rooms.length === 1)));
  if (existing) return existing;
  const nights = nightsBetween(roomAssignment.checkIn, roomAssignment.checkOut);
  const defaultTaxRateBps = booking.property.taxRules[0]?.rateBps ?? 0;
  const addOns = selection.addOns ?? [];
  const lines = [
    {
      category: "ACCOMMODATION" as const,
      description: `Room ${roomAssignment.room.number} accommodation · ${booking.channel.name} source · ${nights} night${nights === 1 ? "" : "s"}`,
      quantityMilli: nights * 1000,
      unit: "night",
      unitPriceMinor: roomAssignment.rateMinor,
      taxable: defaultTaxRateBps > 0,
      taxRateBps: defaultTaxRateBps,
    },
    ...addOns.map((item) => ({ category: "OTHER" as const, description: item.description, quantityMilli: 1000, unit: "item", unitPriceMinor: item.amountMinor, taxable: item.taxable, taxRateBps: item.taxable ? defaultTaxRateBps : 0 })),
  ];
  const totals = calculateInvoice({ lines });
  const reservationPaymentsMinor = booking.payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  const alreadyAllocatedMinor = booking.invoices.reduce((sum, invoice) => sum + invoice.amountPaidMinor, 0);
  const amountPaidMinor = Math.min(totals.grandTotalMinor, Math.max(0, reservationPaymentsMinor - alreadyAllocatedMinor));
  const invoice = await db.invoice.create({
    data: {
      propertyId: booking.propertyId,
      reservationId: booking.id,
      guestId: selectedGuest.guestId,
      roomId: roomAssignment.roomId,
      subtotalMinor: totals.subtotalMinor,
      discountMinor: totals.discountMinor,
      taxableMinor: totals.taxableMinor,
      cgstMinor: Math.round(totals.taxMinor / 2),
      sgstMinor: totals.taxMinor - Math.round(totals.taxMinor / 2),
      grandTotalMinor: totals.grandTotalMinor,
      amountPaidMinor,
      taxSnapshot: { ratesBps: [...new Set(lines.map((line) => line.taxRateBps))], type: "CGST_SGST", configurable: true },
      lines: {
        create: lines.map((line, index) => ({
          category: line.category,
          description: line.description,
          quantityMilli: line.quantityMilli,
          unitPriceMinor: line.unitPriceMinor,
          unit: line.unit,
          taxable: line.taxable,
          taxRateBps: line.taxRateBps,
          taxMinor: totals.lines[index].taxMinor,
          totalMinor: totals.lines[index].totalMinor,
          sortOrder: index,
        })),
      },
    },
  });
  await db.auditLog.create({ data: { actorId, action: "CREATE", entityType: "Invoice", entityId: invoice.id, after: { status: "DRAFT", grandTotalMinor: invoice.grandTotalMinor, roomId: roomAssignment.roomId, guestId: selectedGuest.guestId } } });
  return invoice;
}

export async function updateDraftInvoice(invoiceId: string, actorId: string, input: { discountType: "FIXED" | "PERCENT"; discountValue: number; notes?: string; lines: DraftLineInput[] }) {
  return db.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    if (invoice.status !== "DRAFT") throw new Error("Only a draft invoice can be edited.");
    const lines = input.lines.map((line) => ({ ...line, taxable: line.taxRateBps > 0 }));
    const totals = calculateInvoice({ lines, discountType: input.discountType, discountValue: input.discountValue });
    const cgstMinor = Math.round(totals.taxMinor / 2);
    await tx.invoiceLineItem.deleteMany({ where: { invoiceId } });
    const updated = await tx.invoice.update({
      where: { id: invoice.id, version: invoice.version },
      data: {
        discountType: input.discountType,
        discountValue: input.discountValue,
        notes: input.notes || null,
        subtotalMinor: totals.subtotalMinor,
        discountMinor: totals.discountMinor,
        taxableMinor: totals.taxableMinor,
        cgstMinor,
        sgstMinor: totals.taxMinor - cgstMinor,
        igstMinor: 0,
        otherTaxMinor: 0,
        roundingMinor: totals.roundingMinor,
        grandTotalMinor: totals.grandTotalMinor,
        taxSnapshot: { ratesBps: [...new Set(lines.map((line) => line.taxRateBps))], type: "CGST_SGST", configurable: true },
        version: { increment: 1 },
        lines: {
          create: lines.map((line, index) => ({
            ...line,
            taxMinor: totals.lines[index].taxMinor,
            discountMinor: totals.lines[index].discountMinor,
            totalMinor: totals.lines[index].totalMinor,
            sortOrder: index,
          })),
        },
      },
    });
    await tx.auditLog.create({ data: { actorId, action: "UPDATE", entityType: "Invoice", entityId: invoice.id, before: { grandTotalMinor: invoice.grandTotalMinor }, after: { grandTotalMinor: updated.grandTotalMinor, lineCount: lines.length } } });
    return updated;
  });
}

export async function finalizeInvoice(invoiceId: string, actorId: string) {
  return db.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { property: true, lines: true } });
    if (invoice.status !== "DRAFT") throw new Error("Only a draft invoice can be finalized.");
    const sequence = invoice.property.nextInvoiceNo;
    const invoiceNumber = `${invoice.property.invoicePrefix}-${new Date().getFullYear()}-${String(sequence).padStart(5, "0")}`;
    const snapshot = { invoiceNumber, invoiceDate: invoice.invoiceDate, subtotalMinor: invoice.subtotalMinor, discountMinor: invoice.discountMinor, taxableMinor: invoice.taxableMinor, cgstMinor: invoice.cgstMinor, sgstMinor: invoice.sgstMinor, igstMinor: invoice.igstMinor, grandTotalMinor: invoice.grandTotalMinor, taxSnapshot: invoice.taxSnapshot, lines: invoice.lines };
    const updated = await tx.invoice.update({ where: { id: invoice.id, version: invoice.version }, data: { invoiceNumber, status: invoice.amountPaidMinor >= invoice.grandTotalMinor ? "PAID" : invoice.amountPaidMinor ? "PARTIALLY_PAID" : "FINALIZED", finalizedAt: new Date(), finalizedSnapshot: snapshot, version: { increment: 1 } } });
    await tx.property.update({ where: { id: invoice.propertyId }, data: { nextInvoiceNo: { increment: 1 } } });
    await tx.auditLog.create({ data: { actorId, action: "FINALIZE", entityType: "Invoice", entityId: invoice.id, before: { status: "DRAFT" }, after: { status: updated.status, invoiceNumber } } });
    return updated;
  });
}

export async function buildInvoicePdf(invoiceId: string) {
  const invoice = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { property: true, guest: true, room: true, reservation: { include: { rooms: { include: { room: true } } } }, lines: { orderBy: { sortOrder: "asc" } } } });
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.12, 0.16, 0.15);
  const green = rgb(0.13, 0.35, 0.26);
  page.drawRectangle({ x: 0, y: 760, width: 595.28, height: 82, color: green });
  page.drawText(invoice.property.name, { x: 40, y: 802, size: 21, font: bold, color: rgb(1, 1, 1) });
  page.drawText("TAX INVOICE", { x: 426, y: 803, size: 13, font: bold, color: rgb(1, 1, 1) });
  page.drawText(invoice.property.address, { x: 40, y: 780, size: 9, font: regular, color: rgb(0.9, 0.95, 0.92) });
  const number = invoice.invoiceNumber ?? `DRAFT-${invoice.id.slice(0, 8)}`;
  page.drawText(`Invoice: ${number}`, { x: 40, y: 726, size: 10, font: bold, color: ink });
  page.drawText(`Date: ${invoice.invoiceDate.toLocaleDateString("en-IN")}`, { x: 390, y: 726, size: 10, font: regular, color: ink });
  page.drawText(`Bill to: ${invoice.guest.legalName}`, { x: 40, y: 698, size: 12, font: bold, color: ink });
  page.drawText(`Booking: ${invoice.reservation.reservationCode} - Room ${invoice.room?.number ?? invoice.reservation.rooms[0]?.room.number ?? "-"}`, { x: 40, y: 679, size: 9, font: regular, color: ink });
  page.drawRectangle({ x: 40, y: 630, width: 515, height: 28, color: rgb(0.94, 0.96, 0.95) });
  page.drawText("Description", { x: 50, y: 640, size: 9, font: bold, color: ink });
  page.drawText("Qty", { x: 355, y: 640, size: 9, font: bold, color: ink });
  page.drawText("Rate", { x: 408, y: 640, size: 9, font: bold, color: ink });
  page.drawText("Amount", { x: 492, y: 640, size: 9, font: bold, color: ink });
  let y = 608;
  for (const line of invoice.lines) {
    page.drawText(line.description.slice(0, 48), { x: 50, y, size: 9, font: regular, color: ink });
    page.drawText((line.quantityMilli / 1000).toString(), { x: 355, y, size: 9, font: regular, color: ink });
    page.drawText(pdfMoney(line.unitPriceMinor), { x: 408, y, size: 9, font: regular, color: ink });
    page.drawText(pdfMoney(line.totalMinor), { x: 492, y, size: 9, font: regular, color: ink });
    y -= 26;
  }
  y = Math.min(y - 20, 510);
  const totals: Array<[string, number]> = [["Subtotal", invoice.subtotalMinor], ["Discount", -invoice.discountMinor], ["CGST", invoice.cgstMinor], ["SGST", invoice.sgstMinor], ["IGST", invoice.igstMinor], ["Grand total", invoice.grandTotalMinor], ["Paid", invoice.amountPaidMinor], ["Balance due", Math.max(0, invoice.grandTotalMinor - invoice.amountPaidMinor)]];
  for (const [label, value] of totals) {
    const strong = label === "Grand total" || label === "Balance due";
    page.drawText(label, { x: 390, y, size: strong ? 10 : 9, font: strong ? bold : regular, color: ink });
    page.drawText(pdfMoney(value), { x: 492, y, size: strong ? 10 : 9, font: strong ? bold : regular, color: ink });
    y -= 21;
  }
  page.drawLine({ start: { x: 40, y: 120 }, end: { x: 555, y: 120 }, thickness: 0.5, color: rgb(0.75, 0.78, 0.76) });
  page.drawText(invoice.property.invoiceFooter ?? "Thank you for staying with us.", { x: 40, y: 98, size: 9, font: regular, color: ink });
  page.drawText("This invoice is generated from an auditable locked snapshot.", { x: 40, y: 78, size: 8, font: regular, color: rgb(0.38, 0.42, 0.4) });
  return pdf.save();
}
