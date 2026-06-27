import Link from "next/link";
import { FileText, Pencil } from "lucide-react";
import { StatusPill } from "@/components/status-pill";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/business";
import { propertyDateLabel } from "@/lib/property-date";
import { CatalogManager } from "./catalog-manager";
import { InvoiceCreateForm } from "./invoice-create-form";

export const metadata = { title: "Invoices" };

export default async function InvoicesPage() {
  const [invoices, bookings, catalogItems] = await Promise.all([
    db.invoice.findMany({ include: { guest: true, room: true, reservation: { include: { rooms: { include: { room: true } } } } }, orderBy: { invoiceDate: "desc" }, take: 100 }),
    db.reservation.findMany({
      where: { status: { in: ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] } },
      include: {
        channel: true,
        guests: { include: { guest: true }, orderBy: { isPrimary: "desc" } },
        rooms: { include: { room: true }, orderBy: { room: { displayOrder: "asc" } } },
        invoices: { select: { roomId: true, guestId: true } },
      },
      orderBy: { checkOut: "desc" },
    }),
    db.chargeCatalogItem?.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }) ?? Promise.resolve([]),
  ]);

  const billableStays = bookings.flatMap((booking) => booking.rooms.flatMap((assignment, roomIndex) => {
    const customers = booking.guests
      .filter((entry) => !booking.invoices.some((invoice) => invoice.guestId === entry.guestId && (invoice.roomId === assignment.roomId || (!invoice.roomId && roomIndex === 0))))
      .map((entry) => ({ id: entry.guestId, name: entry.guest.legalName, primary: entry.isPrimary }));
    return customers.length ? [{
      key: `${booking.id}:${assignment.roomId}`,
      reservationId: booking.id,
      bookingCode: booking.reservationCode,
      channel: booking.channel.name,
      roomId: assignment.roomId,
      roomNumber: assignment.room.number,
      roomName: assignment.room.name,
      customers,
    }] : [];
  }));

  return <div className="content">
    <div className="page-head"><div><p className="eyebrow">Billing</p><h1 className="page-title">Invoices</h1><p className="page-subtitle">Create a separate bill for each room and customer, then add food, scooty rent, GST, discounts and one-off charges before locking it.</p></div></div>
    {billableStays.length > 0 ? <div className="card card-pad" style={{ marginBottom: 20 }}><InvoiceCreateForm stays={billableStays} /></div> : <div className="notice" style={{ marginBottom: 20 }}>All confirmed, checked-in and checked-out room/customer combinations already have bills.</div>}
    <div className="notice" style={{ marginBottom: 20 }}>The room line uses the nightly price recorded for the selected room. Add or edit other charges inside the draft before finalizing it.</div>
    <div className="card table-wrap"><table className="table"><thead><tr><th>Invoice</th><th>Room</th><th>Customer</th><th>Booking</th><th>Date</th><th>Status</th><th>Total</th><th>Balance</th><th>Actions</th></tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id}><td className="primary-cell">{invoice.invoiceNumber ?? "Draft"}</td><td className="primary-cell">Room {invoice.room?.number ?? invoice.reservation.rooms[0]?.room.number ?? "—"}</td><td>{invoice.guest.legalName}</td><td><Link href={`/bookings/${invoice.reservationId}`}>{invoice.reservation.reservationCode}</Link></td><td>{propertyDateLabel(invoice.invoiceDate)}</td><td><StatusPill value={invoice.status} /></td><td className="primary-cell">{formatMoney(invoice.grandTotalMinor)}</td><td>{formatMoney(Math.max(0, invoice.grandTotalMinor - invoice.amountPaidMinor))}</td><td><span className="actions">{invoice.status === "DRAFT" && <Link className="button button-secondary" href={`/invoices/${invoice.id}`}><Pencil />Edit bill</Link>}<Link className="button button-quiet" target="_blank" href={`/api/invoices/${invoice.id}/pdf`}><FileText />PDF</Link></span></td></tr>)}</tbody></table>{!invoices.length && <div className="empty"><strong>No invoices yet</strong>Create the first room/customer draft after check-in.</div>}</div>
    <div className="card" style={{ marginTop: 24 }}><CatalogManager items={catalogItems} /></div>
  </div>;
}
