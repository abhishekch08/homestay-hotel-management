import { BedDouble, History } from "lucide-react";
import { ApiButton } from "@/components/api-button";
import { StatusPill } from "@/components/status-pill";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/business";

export const metadata = { title: "Rooms" };

export default async function RoomsPage() {
  const property = await db.property.findFirstOrThrow();
  const rooms = await db.room.findMany({ where: { propertyId: property.id, deletedAt: null }, include: { roomType: true, _count: { select: { reservationRooms: true } } }, orderBy: { displayOrder: "asc" } });
  return <div className="content">
    <div className="page-head"><div><p className="eyebrow">Inventory configuration</p><h1 className="page-title">Rooms</h1><p className="page-subtitle">Current rooms are 001, 101 and 201. Rooms 301, 302 and 303 are reserved for the future expansion.</p></div></div>
    <div className="room-grid">{rooms.map((room) => <div className="card card-pad" key={room.id} style={!room.active ? { opacity: .7 } : undefined}>
      <div className="room-top"><div><div className="room-number">{room.number}</div><div className="room-name">{room.name} · {room.roomType.name}</div></div><StatusPill value={room.active ? room.status : "TEMPORARILY_INACTIVE"} /></div>
      <div style={{ marginTop: 20 }}><p className="primary-cell">{formatMoney(room.roomType.baseRateMinor)} base</p><p className="secondary-cell">Up to {room.roomType.maxAdults} adults</p><p className="secondary-cell"><History size={12} style={{ display: "inline", marginRight: 5 }} />{room._count.reservationRooms} historical allocations</p></div>
      <div className="actions" style={{ marginTop: 18 }}><ApiButton url={`/api/rooms/${room.id}`} method="PATCH" body={{ active: !room.active, status: room.active ? room.status : "READY" }} confirm={room.active ? "Deactivate this room? History will remain intact." : undefined} className={room.active ? "button button-secondary" : "button button-primary"}><BedDouble />{room.active ? "Deactivate" : "Activate"}</ApiButton></div>
    </div>)}</div>
    <div className="notice" style={{ marginTop: 20 }}>Room numbers and activation status are stored in the database, so future rooms can be activated without changing historical bookings.</div>
  </div>;
}
