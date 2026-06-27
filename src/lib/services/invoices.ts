import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/lib/db";
import { calculateInvoice, nightsBetween } from "@/lib/business";

const pdfMoney = (amountMinor: number) => `INR ${(amountMinor / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export async function createDraftInvoice(reservationId: string, actorId: string, addOns: Array<{ description: string; amountMinor: number; taxable: boolean }> = []) {
  const booking = await db.reservation.findUniqueOrThrow({ where: { id: reservationId }, include: { property: true, guests: { where: { isPrimary: true }, include: { guest: true } }, rooms: { include: { room: true } }, payments: true } });
  const existing = await db.invoice.findFirst({ where: { reservationId, status: "DRAFT" } });
  if (existing) return existing;
  const nights = nightsBetween(booking.checkIn, booking.checkOut);
  const lines = [
    { description: `${booking.rooms[0]?.room.name ?? "Room"} accommodation — ${nights} night${nights === 1 ? "" : "s"}`, quantityMilli: nights * 1000, unitPriceMinor: Math.round(booking.roomChargeMinor / nights), taxable: true, taxRateBps: 1200 },
    ...addOns.map((item) => ({ ...item, quantityMilli: 1000, unitPriceMinor: item.amountMinor, taxRateBps: item.taxable ? 1200 : 0 })),
  ];
  const totals = calculateInvoice({ lines });
  const amountPaidMinor = booking.payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  const invoice = await db.invoice.create({
    data: {
      propertyId: booking.propertyId,
      reservationId: booking.id,
      guestId: booking.guests[0].guestId,
      subtotalMinor: totals.subtotalMinor,
      discountMinor: totals.discountMinor,
      taxableMinor: totals.taxableMinor,
      cgstMinor: Math.round(totals.taxMinor / 2),
      sgstMinor: totals.taxMinor - Math.round(totals.taxMinor / 2),
      grandTotalMinor: totals.grandTotalMinor,
      amountPaidMinor,
      taxSnapshot: { rateBps: 1200, type: "CGST_SGST", configurable: true },
      lines: { create: lines.map((line, index) => ({ description: line.description, quantityMilli: line.quantityMilli, unitPriceMinor: line.unitPriceMinor, unit: index === 0 ? "night" : "item", taxable: line.taxable, taxRateBps: line.taxRateBps, taxMinor: totals.lines[index].taxMinor, totalMinor: totals.lines[index].totalMinor, sortOrder: index })) },
    },
  });
  await db.auditLog.create({ data: { actorId, action: "CREATE", entityType: "Invoice", entityId: invoice.id, after: { status: "DRAFT", grandTotalMinor: invoice.grandTotalMinor } } });
  return invoice;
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
  const invoice = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { property: true, guest: true, reservation: { include: { rooms: { include: { room: true } } } }, lines: { orderBy: { sortOrder: "asc" } } } });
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
  page.drawText(`Booking: ${invoice.reservation.reservationCode}  •  Room ${invoice.reservation.rooms[0]?.room.number ?? "—"}`, { x: 40, y: 679, size: 9, font: regular, color: ink });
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
