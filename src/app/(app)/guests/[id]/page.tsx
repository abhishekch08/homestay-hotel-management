import { notFound } from "next/navigation";
import { FileText, ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/business";
import { propertyDateLabel } from "@/lib/property-date";
import { DocumentUpload } from "./document-upload";
import { DocumentViewButton } from "./document-view-button";

export default async function GuestPage({ params }: { params: Promise<{ id: string }> }) {
  const guest = await db.guest.findUnique({
    where: { id: (await params).id },
    include: {
      documents: { where: { deletedAt: null }, orderBy: { createdAt: "desc" } },
      reservationGuests: {
        include: { reservation: { include: { rooms: { include: { room: true } } } } },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!guest) notFound();
  const stays = guest.reservationGuests.map((item) => item.reservation);
  return <div className="content">
    <div className="page-head"><div><p className="eyebrow">Guest profile</p><h1 className="page-title">{guest.legalName}</h1><p className="page-subtitle">{guest.phone} · {guest.email ?? "No email"} · {guest.nationality}</p></div></div>
    <section className="grid grid-4"><Info label="Category" value={guest.category.replace("_", " ")} /><Info label="Previous stays" value={String(stays.filter((stay) => stay.status === "CHECKED_OUT").length)} /><Info label="Total nights" value={String(stays.filter((stay) => stay.status !== "CANCELLED").reduce((nights, stay) => nights + Math.max(1, Math.round((stay.checkOut.getTime() - stay.checkIn.getTime()) / 86400000)), 0))} /><Info label="Lifetime value" value={formatMoney(stays.filter((stay) => stay.status !== "CANCELLED").reduce((value, stay) => value + stay.totalMinor, 0))} /></section>
    <section className="grid grid-2" style={{ marginTop: 16, alignItems: "start" }}>
      <div className="card"><div className="card-head"><div><h2>Stay history</h2><p>Rates, rooms and status</p></div></div><table className="table"><tbody>{stays.map((stay) => <tr key={stay.id}><td className="primary-cell">{stay.reservationCode}<span className="secondary-cell">Room {stay.rooms[0]?.room.number ?? "—"}</span></td><td>{propertyDateLabel(stay.checkIn, { year: undefined })}</td><td>{formatMoney(stay.totalMinor)}</td></tr>)}</tbody></table></div>
      <div className="card"><div className="card-head"><div><h2>Identity documents</h2><p>Encrypted private storage</p></div></div><ul className="list">{guest.documents.map((document) => <li className="list-item" key={document.id}><span className="list-icon"><FileText /></span><span className="list-copy"><strong>{document.type.replaceAll("_", " ")}</strong><span>{document.mimeType} · {(document.sizeBytes / 1024).toFixed(0)} KB · Scan {document.scanStatus.toLowerCase()}</span></span><DocumentViewButton documentId={document.id} /></li>)}{!guest.documents.length && <li className="empty"><ShieldCheck /><strong>No documents yet</strong>Upload from a phone camera or file.</li>}</ul><div className="card-pad"><DocumentUpload guestId={guest.id} reservationId={stays.find((stay) => ["CONFIRMED", "CHECKED_IN"].includes(stay.status))?.id} /></div></div>
    </section>
  </div>;
}

function Info({ label, value }: { label: string; value: string }) { return <div className="card metric"><span className="metric-label">{label}</span><div className="metric-value">{value}</div></div>; }
