import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { ApiButton } from "@/components/api-button";
import { StatusPill } from "@/components/status-pill";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/business";
import { InvoiceEditor } from "./invoice-editor";

export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const invoice = await db.invoice.findUnique({ where: { id: (await params).id }, include: { guest: true, room: true, reservation: { include: { channel: true, rooms: { include: { room: true } } } }, lines: { orderBy: { sortOrder: "asc" } } } });
  if (!invoice) notFound();
  const catalog = await (db.chargeCatalogItem?.findMany({ where: { active: true }, orderBy: [{ category: "asc" }, { name: "asc" }] }) ?? Promise.resolve([]));
  return <div className="content">
    <div className="page-head"><div><Link href="/invoices" className="button button-quiet" style={{ padding: 0 }}><ArrowLeft />Invoices</Link><p className="eyebrow" style={{ marginTop: 18 }}>Room/customer billing workspace</p><h1 className="page-title">{invoice.invoiceNumber ?? `Draft for ${invoice.guest.legalName}`}</h1><p className="page-subtitle">Room {invoice.room?.number ?? invoice.reservation.rooms[0]?.room.number ?? "—"} · {invoice.guest.legalName} · {invoice.reservation.channel.name} · {invoice.reservation.reservationCode}</p></div><div className="actions"><StatusPill value={invoice.status} /><Link className="button button-secondary" target="_blank" href={`/api/invoices/${invoice.id}/pdf`}><FileText />PDF preview</Link>{invoice.status === "DRAFT" && <ApiButton url={`/api/invoices/${invoice.id}/finalize`} body={{}} confirm="Finalize and lock this invoice? Save your latest edits first." className="button button-secondary">Finalize & lock</ApiButton>}</div></div>
    {invoice.status === "DRAFT" ? <InvoiceEditor invoiceId={invoice.id} initialLines={invoice.lines} initialDiscountType={invoice.discountType} initialDiscountValue={invoice.discountValue} initialNotes={invoice.notes ?? ""} catalog={catalog} /> : <div className="card card-pad"><h2 className="serif">Locked invoice</h2><p>This invoice is finalized and cannot be edited. Current total: <strong>{formatMoney(invoice.grandTotalMinor)}</strong>.</p></div>}
  </div>;
}
